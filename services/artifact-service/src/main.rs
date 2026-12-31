use axum::{
    Json, Router,
    body::Bytes,
    extract::State,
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
    if kind != "application/json" {
        return Err(api_error(
            StatusCode::UNSUPPORTED_MEDIA_TYPE,
            "UNSUPPORTED_MEDIA_TYPE",
            "Only application/json artifacts are supported",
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
    if kind != "application/json" {
        return vec!["UNSUPPORTED_MEDIA_TYPE".to_string()];
    }
    if serde_json::from_str::<serde_json::Value>(content).is_err() {
        return vec!["INVALID_JSON".to_string()];
    }
    Vec::new()
}

fn extract_json_facts(kind: &str, content: &str) -> Vec<ExtractedFact> {
    if kind != "application/json" {
        return Vec::new();
    }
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

async fn health() -> Json<serde_json::Value> {
    Json(serde_json::json!({"status":"live"}))
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt().init();
    let store_root = std::env::var_os("ARTIFACT_STORE_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("./data/artifacts"));
    let app = Router::new()
        .route("/api/v1/extractions", post(extract))
        .route("/health/live", get(health))
        .with_state(AppState { store_root });
    let addr = SocketAddr::from(([0, 0, 0, 0], 8083));
    axum::serve(tokio::net::TcpListener::bind(addr).await.unwrap(), app)
        .await
        .unwrap();
}

#[cfg(test)]
mod tests {
    use super::{
        AppState, MAX_ARTIFACT_BYTES, extract, extract_diagnostics, extract_json_facts,
        persist_original, sha256_hex, valid_logical_path, valid_project_id,
    };
    use axum::{body::Bytes, extract::State, http::HeaderMap};
    use std::{fs, path::PathBuf};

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
