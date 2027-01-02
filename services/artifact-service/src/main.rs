use axum::{
    Json, Router,
    body::Bytes,
    extract::{Path as AxumPath, State},
    http::{HeaderMap, StatusCode},
    routing::{get, post},
};
use sentinelx_contracts::ProblemDetails;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    io,
    net::SocketAddr,
    path::{Path, PathBuf},
};
use tokio::io::AsyncWriteExt;

const MAX_ARTIFACT_BYTES: usize = 1_000_000;
const MAX_CHANGED_PATHS: usize = 256;

#[derive(Clone)]
struct AppState {
    store_root: PathBuf,
}

#[derive(Clone, Serialize)]
struct Extraction {
    id: String,
    status: String,
    logical_path: String,
    content_hash: String,
    storage_key: String,
    byte_size: usize,
    diagnostics: Vec<String>,
    facts: Vec<ExtractedFact>,
}

#[derive(Clone, Serialize)]
struct RevisionProposal {
    proposal_id: String,
    status: String,
    approval_status: String,
    parse_status: String,
    build_status: String,
    logical_path: String,
    base_content_hash: String,
    revision_content_hash: String,
    storage_key: String,
    manifest_storage_key: String,
    byte_size: usize,
    changed_paths: Vec<String>,
    changed_paths_truncated: bool,
    proposed_facts: Vec<ExtractedFact>,
}

#[derive(Clone, Serialize, serde::Deserialize)]
struct RevisionManifest {
    proposal_id: String,
    project_id: String,
    logical_path: String,
    base_content_hash: String,
    revision_content_hash: String,
    changed_paths: Vec<String>,
    changed_paths_truncated: bool,
    parse_status: String,
    build_status: String,
    approval_status: String,
}

#[derive(Clone, Serialize, serde::Deserialize)]
struct RevisionStatus {
    proposal_id: String,
    project_id: String,
    base_content_hash: String,
    revision_content_hash: String,
    approval_status: String,
    parse_status: String,
    build_status: String,
    reviewer_identity: String,
}

type ApiError = ProblemDetails;

#[derive(Clone, Serialize, serde::Deserialize)]
struct ExtractedFact {
    predicate: String,
    subject: String,
    object: Option<String>,
    locator: String,
    evidence_level: String,
    assertion_kind: String,
    declared_value: Option<String>,
    truth_state: Option<String>,
}

async fn extract(
    State(state): State<AppState>,
    headers: HeaderMap,
    body: Bytes,
) -> Result<Json<Extraction>, (StatusCode, Json<ApiError>)> {
    if body.len() > MAX_ARTIFACT_BYTES {
        return Err(api_error(
            StatusCode::PAYLOAD_TOO_LARGE,
            "PAYLOAD_TOO_LARGE",
            "Artifact exceeds the 1,000,000-byte limit",
        ));
    }

    let project_id = required_header(&headers, "x-project-id")?;
    if !valid_project_id(project_id) {
        return Err(api_error(
            StatusCode::BAD_REQUEST,
            "INVALID_PROJECT_ID",
            "Project ID must contain only ASCII letters, digits, or hyphens",
        ));
    }

    let logical_path = required_header(&headers, "x-logical-path")?;
    if !valid_logical_path(logical_path) {
        return Err(api_error(
            StatusCode::BAD_REQUEST,
            "INVALID_LOGICAL_PATH",
            "Logical path must be a single safe filename no longer than 255 bytes",
        ));
    }

    let kind = required_header(&headers, "x-artifact-kind")?;
    if !is_supported_artifact_kind(kind) {
        return Err(api_error(
            StatusCode::UNSUPPORTED_MEDIA_TYPE,
            "UNSUPPORTED_MEDIA_TYPE",
            "Supported kinds are application/json, application/yaml, text/markdown, text/x-c, text/x-c++, and application/vnd.autosar.arxml",
        ));
    }

    let content = std::str::from_utf8(&body).ok();
    let diagnostics = if let Some(content) = content {
        extract_diagnostics(kind, content)
    } else {
        vec!["INVALID_UTF8".to_string()]
    };
    let facts = if diagnostics.is_empty() {
        extract_json_facts(kind, content.unwrap_or_default())
    } else {
        Vec::new()
    };

    let content_hash = sha256_hex(&body);
    let storage_key = persist_original(&state.store_root, project_id, &content_hash, &body)
        .await
        .map_err(|error| {
            tracing::error!(%error, "Failed to persist uploaded artifact");
            api_error(
                StatusCode::INTERNAL_SERVER_ERROR,
                "ARTIFACT_STORE_FAILED",
                "The artifact could not be stored",
            )
        })?;

    Ok(Json(Extraction {
        id: uuid::Uuid::new_v4().to_string(),
        status: if diagnostics.is_empty() {
            "completed".to_string()
        } else {
            "failed".to_string()
        },
        logical_path: logical_path.to_string(),
        content_hash,
        storage_key,
        byte_size: body.len(),
        diagnostics,
        facts,
    }))
}

async fn propose_revision(
    State(state): State<AppState>,
    headers: HeaderMap,
    body: Bytes,
) -> Result<Json<RevisionProposal>, (StatusCode, Json<ApiError>)> {
    if body.len() > MAX_ARTIFACT_BYTES {
        return Err(api_error(
            StatusCode::PAYLOAD_TOO_LARGE,
            "PAYLOAD_TOO_LARGE",
            "Artifact exceeds the 1,000,000-byte limit",
        ));
    }

    let project_id = required_header(&headers, "x-project-id")?;
    if !valid_project_id(project_id) {
        return Err(api_error(
            StatusCode::BAD_REQUEST,
            "INVALID_PROJECT_ID",
            "Project ID must contain only ASCII letters, digits, or hyphens",
        ));
    }

    let logical_path = required_header(&headers, "x-logical-path")?;
    if !valid_logical_path(logical_path) {
        return Err(api_error(
            StatusCode::BAD_REQUEST,
            "INVALID_LOGICAL_PATH",
            "Logical path must be a single safe filename no longer than 255 bytes",
        ));
    }

    let kind = required_header(&headers, "x-artifact-kind")?;
    if kind != "application/json" {
        return Err(api_error(
            StatusCode::UNSUPPORTED_MEDIA_TYPE,
            "UNSUPPORTED_MEDIA_TYPE",
            "Only application/json revisions are supported",
        ));
    }

    let base_hash = required_header(&headers, "x-base-content-hash")?;
    if !valid_sha256(base_hash) {
        return Err(api_error(
            StatusCode::BAD_REQUEST,
            "INVALID_BASE_HASH",
            "Base content hash must be a lowercase SHA-256 digest",
        ));
    }

    let base_path = state
        .store_root
        .join("projects")
        .join(project_id)
        .join(base_hash);
    let original = match tokio::fs::read(&base_path).await {
        Ok(bytes) => bytes,
        Err(error) if error.kind() == io::ErrorKind::NotFound => {
            return Err(api_error(
                StatusCode::NOT_FOUND,
                "BASE_ARTIFACT_NOT_FOUND",
                "The requested base artifact does not exist in this project",
            ));
        }
        Err(error) => {
            tracing::error!(%error, "Failed to read base artifact for revision proposal");
            return Err(api_error(
                StatusCode::INTERNAL_SERVER_ERROR,
                "BASE_ARTIFACT_READ_FAILED",
                "The base artifact could not be read",
            ));
        }
    };
    if sha256_hex(&original) != base_hash {
        return Err(api_error(
            StatusCode::CONFLICT,
            "BASE_ARTIFACT_HASH_MISMATCH",
            "Stored base artifact does not match the requested digest",
        ));
    }

    let original_document =
        serde_json::from_slice::<serde_json::Value>(&original).map_err(|_| {
            api_error(
                StatusCode::UNPROCESSABLE_ENTITY,
                "BASE_ARTIFACT_INVALID",
                "The base artifact is not valid JSON",
            )
        })?;
    let revised_content = std::str::from_utf8(&body).map_err(|_| {
        api_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "INVALID_UTF8",
            "The revised artifact must be valid UTF-8 JSON",
        )
    })?;
    let revised_document =
        serde_json::from_str::<serde_json::Value>(revised_content).map_err(|_| {
            api_error(
                StatusCode::UNPROCESSABLE_ENTITY,
                "INVALID_JSON",
                "The revised artifact is not valid JSON",
            )
        })?;

    let mut changed_paths = Vec::new();
    let mut changed_paths_truncated = false;
    collect_changed_paths(
        &original_document,
        &revised_document,
        "",
        &mut changed_paths,
        &mut changed_paths_truncated,
    );
    changed_paths.sort();

    let revision_hash = sha256_hex(&body);
    let proposal_id =
        sha256_hex(format!("{project_id}:{base_hash}:{revision_hash}:{logical_path}").as_bytes());
    let manifest = RevisionManifest {
        proposal_id: proposal_id.clone(),
        project_id: project_id.to_string(),
        logical_path: logical_path.to_string(),
        base_content_hash: base_hash.to_string(),
        revision_content_hash: revision_hash.clone(),
        changed_paths: changed_paths.clone(),
        changed_paths_truncated,
        parse_status: "passed".to_string(),
        build_status: "not_run".to_string(),
        approval_status: "pending_review".to_string(),
    };
    let manifest_bytes = serde_json::to_vec(&manifest).map_err(|error| {
        tracing::error!(%error, "Failed to encode revision proposal manifest");
        api_error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "REVISION_MANIFEST_FAILED",
            "The revision proposal manifest could not be encoded",
        )
    })?;
    let (storage_key, manifest_storage_key) = persist_proposal(
        &state.store_root,
        project_id,
        base_hash,
        &revision_hash,
        &proposal_id,
        &body,
        &manifest_bytes,
    )
    .await
    .map_err(|error| {
        tracing::error!(%error, "Failed to persist revision proposal");
        api_error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "REVISION_STORE_FAILED",
            "The revision proposal could not be stored",
        )
    })?;

    Ok(Json(RevisionProposal {
        proposal_id,
        status: "draft".to_string(),
        approval_status: "pending_review".to_string(),
        parse_status: "passed".to_string(),
        build_status: "not_run".to_string(),
        logical_path: logical_path.to_string(),
        base_content_hash: base_hash.to_string(),
        revision_content_hash: revision_hash,
        storage_key,
        manifest_storage_key,
        byte_size: body.len(),
        changed_paths,
        changed_paths_truncated,
        proposed_facts: extract_json_facts(kind, revised_content),
    }))
}

async fn approve_revision(
    State(state): State<AppState>,
    AxumPath(proposal_id): AxumPath<String>,
    headers: HeaderMap,
    Json(body): Json<serde_json::Value>,
) -> Result<Json<RevisionStatus>, (StatusCode, Json<ApiError>)> {
    if proposal_id.len() != 64
        || !proposal_id
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
    {
        return Err(api_error(
            StatusCode::BAD_REQUEST,
            "INVALID_PROPOSAL_ID",
            "Revision proposal ID must be a lowercase SHA-256 digest",
        ));
    }
    let project_id = required_header(&headers, "x-project-id")?;
    if !valid_project_id(project_id) {
        return Err(api_error(
            StatusCode::BAD_REQUEST,
            "INVALID_PROJECT_ID",
            "Project ID must contain only ASCII letters, digits, or hyphens",
        ));
    }
    let reviewer = required_header(&headers, "x-reviewer-identity")?;
    if reviewer.len() > 255 {
        return Err(api_error(
            StatusCode::BAD_REQUEST,
            "INVALID_REVIEWER_IDENTITY",
            "Reviewer identity exceeds the 255-byte bound",
        ));
    }
    let approved = body.get("outcome").and_then(|value| value.as_str()) == Some("approved");
    let build_status = body
        .get("build_status")
        .and_then(|value| value.as_str())
        .unwrap_or("");
    if !approved || build_status != "passed" {
        return Err(api_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "REVISION_APPROVAL_REJECTED",
            "Revision approval requires approved outcome and passed build status",
        ));
    }

    let manifest_key = find_revision_manifest(&state.store_root, project_id, &proposal_id)
        .await
        .ok_or_else(|| {
            api_error(
                StatusCode::NOT_FOUND,
                "REVISION_NOT_FOUND",
                "Revision proposal was not found in the project",
            )
        })?;
    let manifest_bytes = tokio::fs::read(&manifest_key).await.map_err(|_| {
        api_error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "REVISION_MANIFEST_READ_FAILED",
            "Revision proposal manifest could not be read",
        )
    })?;
    let manifest: RevisionManifest = serde_json::from_slice(&manifest_bytes).map_err(|_| {
        api_error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "REVISION_MANIFEST_INVALID",
            "Revision proposal manifest is invalid",
        )
    })?;
    if manifest.project_id != project_id {
        return Err(api_error(
            StatusCode::CONFLICT,
            "REVISION_PROJECT_MISMATCH",
            "Revision proposal belongs to a different project",
        ));
    }

    let revision_status = RevisionStatus {
        proposal_id: proposal_id.to_string(),
        project_id: project_id.to_string(),
        base_content_hash: manifest.base_content_hash.clone(),
        revision_content_hash: manifest.revision_content_hash.clone(),
        approval_status: "approved".to_string(),
        parse_status: "passed".to_string(),
        build_status: "passed".to_string(),
        reviewer_identity: reviewer.to_string(),
    };
    let status_path = manifest_key.with_file_name("status.json");
    let status_bytes = serde_json::to_vec(&revision_status).map_err(|_| {
        api_error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "REVISION_STATUS_SERIALIZATION_FAILED",
            "Revision approval status could not be serialized",
        )
    })?;
    persist_immutable(&status_path, &status_bytes)
        .await
        .map_err(|_| {
            api_error(
                StatusCode::CONFLICT,
                "REVISION_ALREADY_APPROVED",
                "Revision proposal approval status is already persisted",
            )
        })?;
    Ok(Json(revision_status))
}

async fn publish_revision(
    State(state): State<AppState>,
    AxumPath(proposal_id): AxumPath<String>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<ApiError>)> {
    let project_id = required_header(&headers, "x-project-id")?;
    if !valid_project_id(project_id) {
        return Err(api_error(
            StatusCode::BAD_REQUEST,
            "INVALID_PROJECT_ID",
            "Project ID must contain only ASCII letters, digits, or hyphens",
        ));
    }
    let manifest_key = find_revision_manifest(&state.store_root, project_id, &proposal_id)
        .await
        .ok_or_else(|| {
            api_error(
                StatusCode::NOT_FOUND,
                "REVISION_NOT_FOUND",
                "Revision proposal was not found",
            )
        })?;
    let manifest: RevisionManifest =
        serde_json::from_slice(&tokio::fs::read(&manifest_key).await.map_err(|_| {
            api_error(
                StatusCode::INTERNAL_SERVER_ERROR,
                "REVISION_MANIFEST_READ_FAILED",
                "Revision proposal manifest could not be read",
            )
        })?)
        .map_err(|_| {
            api_error(
                StatusCode::INTERNAL_SERVER_ERROR,
                "REVISION_MANIFEST_INVALID",
                "Revision proposal manifest is invalid",
            )
        })?;
    let status_path = manifest_key.with_file_name("status.json");
    let status: RevisionStatus =
        serde_json::from_slice(&tokio::fs::read(&status_path).await.map_err(|_| {
            api_error(
                StatusCode::CONFLICT,
                "REVISION_NOT_APPROVED",
                "Revision proposal has not been approved",
            )
        })?)
        .map_err(|_| {
            api_error(
                StatusCode::INTERNAL_SERVER_ERROR,
                "REVISION_STATUS_INVALID",
                "Revision approval status is invalid",
            )
        })?;
    if status.approval_status != "approved" || status.build_status != "passed" {
        return Err(api_error(
            StatusCode::CONFLICT,
            "REVISION_NOT_PUBLISHABLE",
            "Revision is not approved with passed build validation",
        ));
    }

    let revision_path = manifest_key.with_file_name(&manifest.revision_content_hash);
    let revision_bytes = tokio::fs::read(&revision_path).await.map_err(|_| {
        api_error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "REVISION_READ_FAILED",
            "Approved revision bytes could not be read",
        )
    })?;
    if sha256_hex(&revision_bytes) != manifest.revision_content_hash {
        return Err(api_error(
            StatusCode::CONFLICT,
            "REVISION_DIGEST_MISMATCH",
            "Stored revision bytes do not match the approved digest",
        ));
    }
    let published_path = state
        .store_root
        .join("published")
        .join(project_id)
        .join(&manifest.revision_content_hash);
    if let Some(parent) = published_path.parent() {
        tokio::fs::create_dir_all(parent).await.map_err(|_| {
            api_error(
                StatusCode::INTERNAL_SERVER_ERROR,
                "REVISION_PUBLISH_PATH_FAILED",
                "Revision publication directory could not be created",
            )
        })?;
    }
    persist_immutable(&published_path, &revision_bytes)
        .await
        .map_err(|_| {
            api_error(
                StatusCode::CONFLICT,
                "REVISION_ALREADY_PUBLISHED",
                "Revision bytes are already published at the immutable key",
            )
        })?;
    Ok(Json(serde_json::json!({
        "proposal_id": proposal_id,
        "status": "published",
        "project_id": project_id,
        "revision_content_hash": manifest.revision_content_hash,
        "storage_key": format!("published/{project_id}/{}", manifest.revision_content_hash),
        "approval_status": "approved",
        "build_status": "passed"
    })))
}

async fn find_revision_manifest(
    store_root: &Path,
    project_id: &str,
    proposal_id: &str,
) -> Option<PathBuf> {
    let mut found = None;
    let proposals_root = store_root.join("proposals").join(project_id);
    let mut base_dirs = match tokio::fs::read_dir(&proposals_root).await {
        Ok(directory) => directory,
        Err(_) => return None,
    };
    while let Ok(Some(base_entry)) = base_dirs.next_entry().await {
        let candidate = base_entry.path().join(proposal_id).join("manifest.json");
        if tokio::fs::try_exists(&candidate).await.unwrap_or(false) {
            found = Some(candidate);
            break;
        }
    }
    found
}

fn required_header<'a>(
    headers: &'a HeaderMap,
    name: &'static str,
) -> Result<&'a str, (StatusCode, Json<ApiError>)> {
    headers
        .get(name)
        .and_then(|value| value.to_str().ok())
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            api_error(
                StatusCode::BAD_REQUEST,
                "MISSING_HEADER",
                "Required artifact metadata header is missing or invalid",
            )
        })
}

fn valid_project_id(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 64
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
}

fn valid_sha256(value: &str) -> bool {
    value.len() == 64
        && value
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
}

fn valid_logical_path(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 255
        && value != "."
        && value != ".."
        && !value.contains('/')
        && !value.contains('\\')
        && !value.chars().any(char::is_control)
}

fn api_error(status: StatusCode, code: &str, detail: &str) -> (StatusCode, Json<ApiError>) {
    (
        status,
        Json(ApiError {
            code: code.to_string(),
            status: status.as_u16(),
            detail: detail.to_string(),
            correlation_id: uuid::Uuid::new_v4().to_string(),
        }),
    )
}

async fn persist_original(
    store_root: &Path,
    project_id: &str,
    content_hash: &str,
    bytes: &[u8],
) -> io::Result<String> {
    let directory = store_root.join("projects").join(project_id);
    tokio::fs::create_dir_all(&directory).await?;
    let destination = directory.join(content_hash);

    match tokio::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&destination)
        .await
    {
        Ok(mut file) => {
            if let Err(error) = file.write_all(bytes).await {
                drop(file);
                cleanup_partial(&destination).await;
                return Err(error);
            }
            if let Err(error) = file.sync_all().await {
                drop(file);
                cleanup_partial(&destination).await;
                return Err(error);
            }
        }
        Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {
            let existing = tokio::fs::read(&destination).await?;
            if existing != bytes {
                return Err(io::Error::new(
                    io::ErrorKind::InvalidData,
                    "Stored artifact does not match its content digest",
                ));
            }
        }
        Err(error) => return Err(error),
    }

    Ok(format!("projects/{project_id}/{content_hash}"))
}

async fn persist_proposal(
    store_root: &Path,
    project_id: &str,
    base_hash: &str,
    revision_hash: &str,
    proposal_id: &str,
    content: &[u8],
    manifest: &[u8],
) -> io::Result<(String, String)> {
    let directory = store_root
        .join("proposals")
        .join(project_id)
        .join(base_hash)
        .join(proposal_id);
    tokio::fs::create_dir_all(&directory).await?;
    let content_path = directory.join(revision_hash);
    let manifest_path = directory.join("manifest.json");
    persist_immutable(&content_path, content).await?;
    persist_immutable(&manifest_path, manifest).await?;

    Ok((
        format!("proposals/{project_id}/{base_hash}/{proposal_id}/{revision_hash}"),
        format!("proposals/{project_id}/{base_hash}/{proposal_id}/manifest.json"),
    ))
}

async fn persist_immutable(path: &Path, bytes: &[u8]) -> io::Result<()> {
    match tokio::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
        .await
    {
        Ok(mut file) => {
            if let Err(error) = file.write_all(bytes).await {
                drop(file);
                cleanup_partial(path).await;
                return Err(error);
            }
            if let Err(error) = file.sync_all().await {
                drop(file);
                cleanup_partial(path).await;
                return Err(error);
            }
        }
        Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {
            if tokio::fs::read(path).await? != bytes {
                return Err(io::Error::new(
                    io::ErrorKind::InvalidData,
                    "Stored revision data does not match its content digest",
                ));
            }
        }
        Err(error) => return Err(error),
    }
    Ok(())
}

fn collect_changed_paths(
    before: &serde_json::Value,
    after: &serde_json::Value,
    path: &str,
    changed_paths: &mut Vec<String>,
    truncated: &mut bool,
) {
    if before == after || *truncated {
        return;
    }

    match (before, after) {
        (serde_json::Value::Object(before), serde_json::Value::Object(after)) => {
            let mut keys = std::collections::BTreeSet::new();
            keys.extend(before.keys());
            keys.extend(after.keys());
            for key in keys {
                let child_path = format!("{path}/{}", key.replace('~', "~0").replace('/', "~1"));
                match (before.get(key), after.get(key)) {
                    (Some(before), Some(after)) => {
                        collect_changed_paths(before, after, &child_path, changed_paths, truncated)
                    }
                    _ => push_changed_path(&child_path, changed_paths, truncated),
                }
                if *truncated {
                    return;
                }
            }
        }
        (serde_json::Value::Array(before), serde_json::Value::Array(after))
            if before.len() == after.len() =>
        {
            for (index, (before, after)) in before.iter().zip(after).enumerate() {
                collect_changed_paths(
                    before,
                    after,
                    &format!("{path}/{index}"),
                    changed_paths,
                    truncated,
                );
                if *truncated {
                    return;
                }
            }
        }
        _ => push_changed_path(path, changed_paths, truncated),
    }
}

fn push_changed_path(path: &str, changed_paths: &mut Vec<String>, truncated: &mut bool) {
    if changed_paths.len() == MAX_CHANGED_PATHS {
        *truncated = true;
    } else {
        changed_paths.push(path.to_string());
    }
}

async fn cleanup_partial(path: &Path) {
    if let Err(error) = tokio::fs::remove_file(path).await {
        tracing::error!(path = %path.display(), %error, "Failed to clean up partial artifact");
    }
}

fn sha256_hex(bytes: &[u8]) -> String {
    let mut digest = Sha256::new();
    digest.update(bytes);
    hex::encode(digest.finalize())
}

fn extract_diagnostics(kind: &str, content: &str) -> Vec<String> {
    if content.len() > MAX_ARTIFACT_BYTES {
        return vec!["PAYLOAD_TOO_LARGE".to_string()];
    }
    match kind {
        "application/json" => {
            if serde_json::from_str::<serde_json::Value>(content).is_err() {
                return vec!["INVALID_JSON".to_string()];
            }
        }
        "application/yaml" => {
            if serde_yaml::from_str::<serde_json::Value>(content).is_err() {
                return vec!["INVALID_YAML".to_string()];
            }
        }
        "text/markdown" => {
            if content.trim().is_empty() {
                return vec!["EMPTY_MARKDOWN".to_string()];
            }
        }
        "text/x-c" | "text/x-c++" => {
            if content.trim().is_empty() {
                return vec!["EMPTY_SOURCE".to_string()];
            }
        }
        "application/vnd.autosar.arxml" => {
            if !content.trim_start().starts_with("<?xml")
                && !content.trim_start().starts_with("<AUTOSAR")
            {
                return vec!["INVALID_ARXML_DOCUMENT".to_string()];
            }
            if !content.contains("</AUTOSAR>") {
                return vec!["UNSUPPORTED_ARXML_SUBSET".to_string()];
            }
        }
        _ => return vec!["UNSUPPORTED_MEDIA_TYPE".to_string()],
    }
    Vec::new()
}

fn extract_json_facts(kind: &str, content: &str) -> Vec<ExtractedFact> {
    match kind {
        "application/json" => extract_json_document_facts(content),
        "application/yaml" => extract_yaml_facts(content),
        "text/markdown" => extract_markdown_facts(content),
        "text/x-c" | "text/x-c++" => extract_c_facts(content),
        "application/vnd.autosar.arxml" => extract_arxml_facts(content),
        _ => Vec::new(),
    }
}

fn extract_json_document_facts(content: &str) -> Vec<ExtractedFact> {
    let Ok(document) = serde_json::from_str::<serde_json::Value>(content) else {
        return Vec::new();
    };
    let mut facts = Vec::new();
    if let Some(components) = document.get("components").and_then(|v| v.as_array()) {
        for (index, component) in components.iter().enumerate() {
            if let Some(id) = component.get("id").and_then(|v| v.as_str()) {
                let kind = component
                    .get("type")
                    .and_then(|v| v.as_str())
                    .unwrap_or("unknown");
                facts.push(ExtractedFact {
                    predicate: "component_present".to_string(),
                    subject: id.to_string(),
                    object: Some(kind.to_string()),
                    locator: format!("$.components[{index}]"),
                    evidence_level: "E3".to_string(),
                    assertion_kind: "static".to_string(),
                    declared_value: None,
                    truth_state: None,
                });
                if let Some(zone) = component.get("trust_zone").and_then(|v| v.as_str()) {
                    facts.push(ExtractedFact {
                        predicate: "trust_zone".to_string(),
                        subject: id.to_string(),
                        object: Some(zone.to_string()),
                        locator: format!("$.components[{index}].trust_zone"),
                        evidence_level: "E3".to_string(),
                        assertion_kind: "static".to_string(),
                        declared_value: None,
                        truth_state: None,
                    });
                }
            }
        }
    }
    if let Some(connections) = document.get("connections").and_then(|v| v.as_array()) {
        for (index, connection) in connections.iter().enumerate() {
            let from = connection.get("from").and_then(|v| v.as_str());
            let to = connection.get("to").and_then(|v| v.as_str());
            if let (Some(from), Some(to)) = (from, to) {
                facts.push(ExtractedFact {
                    predicate: "communicates_with".to_string(),
                    subject: from.to_string(),
                    object: Some(to.to_string()),
                    locator: format!("$.connections[{index}]"),
                    evidence_level: "E3".to_string(),
                    assertion_kind: "static".to_string(),
                    declared_value: None,
                    truth_state: None,
                });
            }
        }
    }
    if let Some(constraints) = document.get("constraints").and_then(|v| v.as_array()) {
        for (index, constraint) in constraints.iter().enumerate() {
            let predicate = constraint.get("predicate").and_then(|v| v.as_str());
            let target = constraint.get("target").and_then(|v| v.as_str());
            if let (Some(predicate), Some(target)) = (predicate, target) {
                let truth_state = constraint
                    .get("truth_state")
                    .and_then(|v| v.as_str())
                    .unwrap_or("unknown")
                    .to_ascii_uppercase();
                let declared_value = constraint
                    .get("declared_value")
                    .and_then(|v| v.as_str())
                    .map(str::to_string);
                facts.push(ExtractedFact {
                    predicate: predicate.to_string(),
                    subject: target.to_string(),
                    object: declared_value.clone(),
                    locator: format!("$.constraints[{index}]"),
                    evidence_level: "E1".to_string(),
                    assertion_kind: "declared".to_string(),
                    declared_value,
                    truth_state: Some(truth_state),
                });
            }
        }
    }
    facts
}

fn is_supported_artifact_kind(kind: &str) -> bool {
    matches!(
        kind,
        "application/json"
            | "application/yaml"
            | "text/markdown"
            | "text/x-c"
            | "text/x-c++"
            | "application/vnd.autosar.arxml"
    )
}

fn extract_yaml_facts(content: &str) -> Vec<ExtractedFact> {
    let Ok(document) = serde_yaml::from_str::<serde_json::Value>(content) else {
        return Vec::new();
    };
    let json = serde_json::to_string(&document).unwrap_or_default();
    extract_json_document_facts(&json)
}

fn extract_markdown_facts(content: &str) -> Vec<ExtractedFact> {
    let mut facts = Vec::new();
    for (line_index, line) in content.lines().enumerate() {
        let trimmed = line.trim();
        if let Some(title) = trimmed.strip_prefix("# ")
            && !title.trim().is_empty()
        {
            facts.push(ExtractedFact {
                predicate: "requirement_declared".to_string(),
                subject: title.trim().to_string(),
                object: None,
                locator: format!("L{}", line_index + 1),
                evidence_level: "E1".to_string(),
                assertion_kind: "declared".to_string(),
                declared_value: None,
                truth_state: Some("UNKNOWN".to_string()),
            });
        }
    }
    facts
}

fn extract_c_facts(content: &str) -> Vec<ExtractedFact> {
    let mut facts = Vec::new();
    for (line_index, line) in content.lines().enumerate() {
        let trimmed = line.trim();
        if trimmed.is_empty()
            || trimmed.starts_with("//")
            || trimmed.starts_with('#')
            || !trimmed.contains('(')
            || !trimmed.contains(')')
        {
            continue;
        }
        let before_params = trimmed.split('(').next().unwrap_or("").trim();
        let Some(name) = before_params.split_whitespace().last() else {
            continue;
        };
        let normalized = name.trim_matches('*');
        if normalized.is_empty()
            || normalized
                .chars()
                .all(|character| !character.is_ascii_alphabetic())
        {
            continue;
        }
        facts.push(ExtractedFact {
            predicate: "c_function_declared".to_string(),
            subject: normalized.to_string(),
            object: None,
            locator: format!("L{}", line_index + 1),
            evidence_level: "E3".to_string(),
            assertion_kind: "static".to_string(),
            declared_value: None,
            truth_state: None,
        });
    }
    facts
}

fn extract_arxml_facts(content: &str) -> Vec<ExtractedFact> {
    let mut facts = Vec::new();
    let mut rest = content;
    let mut index = 0;
    while let Some(start) = rest.find("<SHORT-NAME>") {
        rest = &rest[start + "<SHORT-NAME>".len()..];
        let Some(end) = rest.find("</SHORT-NAME>") else {
            break;
        };
        let name = rest[..end].trim();
        if !name.is_empty() {
            facts.push(ExtractedFact {
                predicate: "arxml_element_declared".to_string(),
                subject: name.to_string(),
                object: Some("AUTOSAR_SHORT_NAME".to_string()),
                locator: format!("$.AUTOSAR.SHORT-NAME[{index}]"),
                evidence_level: "E1".to_string(),
                assertion_kind: "declared".to_string(),
                declared_value: Some(name.to_string()),
                truth_state: Some("UNKNOWN".to_string()),
            });
            index += 1;
        }
        rest = &rest[end + "</SHORT-NAME>".len()..];
    }
    facts
}

async fn health() -> Json<serde_json::Value> {
    Json(serde_json::json!({"status":"live"}))
}

fn build_app(state: AppState) -> Router {
    Router::new()
        .route("/api/v1/extractions", post(extract))
        .route("/api/v1/revisions", post(propose_revision))
        .route(
            "/api/v1/revisions/{proposal_id}/approve",
            post(approve_revision),
        )
        .route(
            "/api/v1/revisions/{proposal_id}/publish",
            post(publish_revision),
        )
        .route("/health/live", get(health))
        .with_state(state)
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt().init();
    let store_root = std::env::var_os("ARTIFACT_STORE_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("./data/artifacts"));
    let app = build_app(AppState { store_root });
    let addr = SocketAddr::from(([0, 0, 0, 0], 8083));
    axum::serve(tokio::net::TcpListener::bind(addr).await.unwrap(), app)
        .await
        .unwrap();
}

#[cfg(test)]
mod tests {
    use super::{
        AppState, MAX_ARTIFACT_BYTES, build_app, extract, extract_diagnostics, extract_json_facts,
        extract_markdown_facts, extract_yaml_facts, persist_original, propose_revision,
        publish_revision, sha256_hex, valid_logical_path, valid_project_id,
    };
    use axum::{
        body::{Body, Bytes, to_bytes},
        extract::{Path as AxumPath, State},
        http::{HeaderMap, Request, StatusCode},
    };
    use std::{fs, path::PathBuf};
    use tower::ServiceExt;

    #[test]
    fn hashes_exact_bytes() {
        assert_eq!(
            "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
            sha256_hex(b"hello")
        );
    }

    #[test]
    fn rejects_malformed_json_without_treating_it_as_extracted() {
        assert_eq!(
            vec!["INVALID_JSON".to_string()],
            extract_diagnostics("application/json", "{broken")
        );
    }

    #[test]
    fn extracts_supported_yaml_components() {
        let yaml = "components:\n  - id: TCU\n    type: ecu\n";
        assert!(extract_diagnostics("application/yaml", yaml).is_empty());
        let facts = extract_yaml_facts(yaml);
        assert!(
            facts
                .iter()
                .any(|fact| fact.subject == "TCU" && fact.predicate == "component_present")
        );
    }

    #[test]
    fn extracts_markdown_requirements_as_declared_evidence() {
        let facts = extract_markdown_facts("# Authorization requirement\n");
        assert_eq!(1, facts.len());
        assert_eq!("requirement_declared", facts[0].predicate);
        assert_eq!("E1", facts[0].evidence_level);
        assert_eq!("UNKNOWN", facts[0].truth_state.as_deref().unwrap());
    }

    #[test]
    fn rejects_payload_over_byte_bound() {
        let content = "x".repeat(MAX_ARTIFACT_BYTES + 1);
        assert_eq!(
            vec!["PAYLOAD_TOO_LARGE".to_string()],
            extract_diagnostics("application/json", &content)
        );
    }

    #[test]
    fn validates_project_scopes_and_single_filename_paths() {
        assert!(valid_project_id("demo-project"));
        assert!(!valid_project_id("../other"));
        assert!(super::valid_sha256(&"a".repeat(64)));
        assert!(!super::valid_sha256(&"A".repeat(64)));
        assert!(valid_logical_path("architecture.json"));
        assert!(!valid_logical_path("../architecture.json"));
        assert!(!valid_logical_path("folder\\architecture.json"));
    }

    #[test]
    fn extracts_component_and_connection_facts_with_json_paths() {
        let json = r#"{
          "components":[{"id":"TCU","type":"ecu"},{"id":"DiagnosticECU","type":"ecu"}],
          "connections":[{"from":"TCU","to":"DiagnosticECU","protocol":"CAN"}]
        }"#;
        let facts = extract_json_facts("application/json", json);
        assert_eq!(3, facts.len());
        assert_eq!("$.components[0]", facts[0].locator);
        assert_eq!("E3", facts[0].evidence_level);
        assert_eq!("communicates_with", facts[2].predicate);
        assert_eq!("$.connections[0]", facts[2].locator);
    }

    #[test]
    fn preserves_trust_zones_and_does_not_promote_declared_controls_to_static_facts() {
        let json = r#"{
          "components":[{"id":"TCU","type":"ecu","trust_zone":"external_connected"}],
          "constraints":[{
            "predicate":"authorization_enforced",
            "target":"DiagnosticECU",
            "declared_value":"SATISFIED",
            "truth_state":"unknown"
          }]
        }"#;
        let facts = extract_json_facts("application/json", json);
        assert_eq!(3, facts.len());
        assert_eq!("external_connected", facts[1].object.as_deref().unwrap());

        let declared_control = facts
            .iter()
            .find(|fact| fact.predicate == "authorization_enforced")
            .unwrap();
        assert_eq!("E1", declared_control.evidence_level);
        assert_eq!("declared", declared_control.assertion_kind);
        assert_eq!(
            "SATISFIED",
            declared_control.declared_value.as_deref().unwrap()
        );
        assert_eq!("UNKNOWN", declared_control.truth_state.as_deref().unwrap());
    }

    #[test]
    fn malformed_json_produces_no_facts() {
        assert!(extract_json_facts("application/json", "{broken").is_empty());
    }

    #[tokio::test]
    async fn stores_original_bytes_immutably_under_project_scope() {
        let store =
            std::env::temp_dir().join(format!("sentinelx-artifact-test-{}", uuid::Uuid::new_v4()));
        let bytes = b"{\r\n\"components\":[]\r\n}";
        let hash = sha256_hex(bytes);

        let key = persist_original(&store, "demo-project", &hash, bytes)
            .await
            .unwrap();
        let path: PathBuf = store.join(&key);
        assert_eq!(bytes, fs::read(&path).unwrap().as_slice());
        assert_eq!(
            key,
            persist_original(&store, "demo-project", &hash, bytes)
                .await
                .unwrap()
        );

        fs::remove_dir_all(store).unwrap();
    }

    #[tokio::test]
    async fn raw_upload_stores_exact_bytes_and_returns_extracted_facts() {
        let store =
            std::env::temp_dir().join(format!("sentinelx-upload-test-{}", uuid::Uuid::new_v4()));
        let body = br#"{ "components" : [{"id":"TCU","type":"ecu"}] }"#;
        let mut headers = HeaderMap::new();
        headers.insert("x-project-id", "demo-project".parse().unwrap());
        headers.insert("x-logical-path", "architecture.json".parse().unwrap());
        headers.insert("x-artifact-kind", "application/json".parse().unwrap());

        let response = extract(
            State(AppState {
                store_root: store.clone(),
            }),
            headers,
            Bytes::from_static(body),
        )
        .await
        .unwrap()
        .0;

        assert_eq!(sha256_hex(body), response.content_hash);
        assert_eq!(body.len(), response.byte_size);
        assert_eq!(
            "projects/demo-project/".to_string() + &response.content_hash,
            response.storage_key
        );
        assert_eq!(1, response.facts.len());
        assert_eq!(
            body,
            fs::read(store.join(&response.storage_key))
                .unwrap()
                .as_slice()
        );

        fs::remove_dir_all(store).unwrap();
    }

    #[tokio::test]
    async fn revision_proposal_preserves_original_and_persists_unapproved_json() {
        let store =
            std::env::temp_dir().join(format!("sentinelx-revision-test-{}", uuid::Uuid::new_v4()));
        let original = br#"{"components":[{"id":"ECU","type":"ecu"}]}"#;
        let revised = br#"{"components":[{"id":"ECU","type":"ecu","trust_zone":"internal"}]}"#;
        let base_hash = sha256_hex(original);
        persist_original(&store, "demo-project", &base_hash, original)
            .await
            .unwrap();

        let mut headers = HeaderMap::new();
        headers.insert("x-project-id", "demo-project".parse().unwrap());
        headers.insert("x-logical-path", "architecture.json".parse().unwrap());
        headers.insert("x-base-content-hash", base_hash.parse().unwrap());
        headers.insert("x-artifact-kind", "application/json".parse().unwrap());

        let proposal = propose_revision(
            State(AppState {
                store_root: store.clone(),
            }),
            headers,
            Bytes::from_static(revised),
        )
        .await
        .unwrap()
        .0;

        assert_eq!("pending_review", proposal.approval_status);
        assert_eq!("not_run", proposal.build_status);
        assert_eq!(base_hash, proposal.base_content_hash);
        assert_eq!(sha256_hex(revised), proposal.revision_content_hash);
        assert!(
            proposal
                .changed_paths
                .contains(&"/components/0/trust_zone".to_string())
        );
        assert_eq!(
            original,
            fs::read(store.join("projects").join("demo-project").join(&base_hash))
                .unwrap()
                .as_slice()
        );
        assert_eq!(
            revised,
            fs::read(store.join(&proposal.storage_key))
                .unwrap()
                .as_slice()
        );
        assert!(store.join(&proposal.manifest_storage_key).is_file());

        fs::remove_dir_all(store).unwrap();
    }

    #[tokio::test]
    async fn revision_proposal_rejects_stale_base_and_malformed_json() {
        let store =
            std::env::temp_dir().join(format!("sentinelx-stale-revision-{}", uuid::Uuid::new_v4()));
        let mut headers = HeaderMap::new();
        headers.insert("x-project-id", "demo-project".parse().unwrap());
        headers.insert("x-logical-path", "architecture.json".parse().unwrap());
        headers.insert("x-base-content-hash", "a".repeat(64).parse().unwrap());
        headers.insert("x-artifact-kind", "application/json".parse().unwrap());

        let stale = propose_revision(
            State(AppState {
                store_root: store.clone(),
            }),
            headers.clone(),
            Bytes::from_static(br#"{"components":[]}"#),
        )
        .await;
        assert!(stale.is_err());

        let original = br#"{"components":[]}"#;
        let base_hash = sha256_hex(original);
        persist_original(&store, "demo-project", &base_hash, original)
            .await
            .unwrap();
        headers.insert("x-base-content-hash", base_hash.parse().unwrap());
        let base_path = store.join("projects").join("demo-project").join(&base_hash);
        fs::write(&base_path, b"{tampered").unwrap();
        let tampered = propose_revision(
            State(AppState {
                store_root: store.clone(),
            }),
            headers.clone(),
            Bytes::from_static(br#"{"components":[]}"#),
        )
        .await;
        assert!(tampered.is_err());
        fs::write(&base_path, original).unwrap();

        let malformed = propose_revision(
            State(AppState {
                store_root: store.clone(),
            }),
            headers,
            Bytes::from_static(b"{broken"),
        )
        .await;
        assert!(malformed.is_err());
        assert!(!store.join("proposals").exists());

        fs::remove_dir_all(store).unwrap();
    }

    #[tokio::test]
    async fn revision_endpoint_returns_a_draft_http_response() {
        let store =
            std::env::temp_dir().join(format!("sentinelx-revision-http-{}", uuid::Uuid::new_v4()));
        let original = br#"{"components":[]}"#;
        let revised = br#"{"components":[{"id":"ECU","type":"ecu"}]}"#;
        let base_hash = sha256_hex(original);
        persist_original(&store, "demo-project", &base_hash, original)
            .await
            .unwrap();

        let request = Request::builder()
            .method("POST")
            .uri("/api/v1/revisions")
            .header("x-project-id", "demo-project")
            .header("x-logical-path", "architecture.json")
            .header("x-base-content-hash", base_hash)
            .header("x-artifact-kind", "application/json")
            .body(Body::from(Bytes::from_static(revised)))
            .unwrap();
        let response = build_app(AppState {
            store_root: store.clone(),
        })
        .oneshot(request)
        .await
        .unwrap();

        assert_eq!(StatusCode::OK, response.status());
        let response_body = to_bytes(response.into_body(), MAX_ARTIFACT_BYTES + 64_000)
            .await
            .unwrap();
        let response_json: serde_json::Value = serde_json::from_slice(&response_body).unwrap();
        assert_eq!("draft", response_json["status"]);
        assert_eq!("pending_review", response_json["approval_status"]);
        assert_eq!("passed", response_json["parse_status"]);

        fs::remove_dir_all(store).unwrap();
    }

    #[tokio::test]
    async fn revision_requires_passing_approval_before_publication() {
        let store =
            std::env::temp_dir().join(format!("sentinelx-revision-gate-{}", uuid::Uuid::new_v4()));
        let base = br#"{"components":[]}"#;
        let base_hash = sha256_hex(base);
        persist_original(&store, "demo-project", &base_hash, base)
            .await
            .unwrap();
        let mut headers = HeaderMap::new();
        headers.insert("x-project-id", "demo-project".parse().unwrap());
        headers.insert("x-logical-path", "architecture.json".parse().unwrap());
        headers.insert("x-base-content-hash", base_hash.parse().unwrap());
        headers.insert("x-artifact-kind", "application/json".parse().unwrap());
        let proposal = propose_revision(
            State(AppState {
                store_root: store.clone(),
            }),
            headers,
            Bytes::from_static(br#"{"components":[{"id":"TCU","type":"ecu"}]}"#),
        )
        .await
        .unwrap()
        .0;
        let mut publish_headers = HeaderMap::new();
        publish_headers.insert("x-project-id", "demo-project".parse().unwrap());
        let publish = publish_revision(
            State(AppState {
                store_root: store.clone(),
            }),
            AxumPath(proposal.proposal_id.clone()),
            publish_headers,
        )
        .await;
        assert!(publish.is_err());

        fs::remove_dir_all(store).unwrap();
    }

    #[test]
    fn revision_change_paths_are_escaped_and_bounded() {
        let before = serde_json::json!({"a/b": {"~name": 0}});
        let after = serde_json::json!({"a/b": {"~name": 1}});
        let mut paths = Vec::new();
        let mut truncated = false;
        super::collect_changed_paths(&before, &after, "", &mut paths, &mut truncated);
        assert_eq!(vec!["/a~1b/~0name"], paths);
        assert!(!truncated);

        let mut many_fields = serde_json::Map::new();
        for index in 0..=super::MAX_CHANGED_PATHS {
            many_fields.insert(index.to_string(), serde_json::Value::Bool(true));
        }
        let mut paths = Vec::new();
        let mut truncated = false;
        super::collect_changed_paths(
            &serde_json::json!({}),
            &serde_json::Value::Object(many_fields),
            "",
            &mut paths,
            &mut truncated,
        );
        assert_eq!(super::MAX_CHANGED_PATHS, paths.len());
        assert!(truncated);
    }

    #[tokio::test]
    async fn rejects_oversized_raw_upload_before_writing() {
        let store =
            std::env::temp_dir().join(format!("sentinelx-large-test-{}", uuid::Uuid::new_v4()));
        let result = extract(
            State(AppState {
                store_root: store.clone(),
            }),
            HeaderMap::new(),
            Bytes::from(vec![b'x'; MAX_ARTIFACT_BYTES + 1]),
        )
        .await;

        assert!(result.is_err());
        assert!(!store.exists());
    }
}
