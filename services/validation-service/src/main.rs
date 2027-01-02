mod ledger;

use axum::{
    Json, Router,
    extract::{Path, State},
    http::StatusCode,
    routing::{get, post},
};
use ledger::{LedgerError, RunLedger};
use sentinelx_contracts::ProblemDetails;
use sentinelx_simulator::{FixtureVariant, SimulationTraceStep, simulate};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{net::SocketAddr, path::PathBuf};

#[derive(Clone)]
struct AppState {
    ledger: RunLedger,
}

#[derive(Clone, Deserialize)]
struct RunRequest {
    plan_digest: String,
    approval_digest: String,
    snapshot_digest: String,
    environment_digest: String,
    fixture_variant: String,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
struct RunResult {
    run_id: String,
    project_id: String,
    status: String,
    plan_digest: String,
    approval_digest: String,
    approval_verification: String,
    snapshot_digest: String,
    environment_digest: String,
    adversarial_oracle: String,
    benign_oracle: String,
    overall: String,
    environment_profile: String,
    execution_kind: String,
    trace: Vec<SimulationTraceStep>,
}

async fn run(
    State(state): State<AppState>,
    Path(project_id): Path<String>,
    Json(request): Json<RunRequest>,
) -> Result<Json<RunResult>, (StatusCode, Json<ProblemDetails>)> {
    let approval_verification = match verify_approval(&project_id, &request).await {
        Ok(status) => status,
        Err(error) => return Err(error),
    };
    let result = build_run_result_with_approval(&project_id, request, approval_verification)?;
    let persisted = state
        .ledger
        .record(result)
        .await
        .map_err(ledger_error_response)?;
    Ok(Json(persisted))
}

async fn verify_approval(
    project_id: &str,
    request: &RunRequest,
) -> Result<String, (StatusCode, Json<ProblemDetails>)> {
    let Some(workspace_url) = std::env::var("WORKSPACE_SERVICE_URL")
        .ok()
        .filter(|value| !value.trim().is_empty())
    else {
        return Ok("not_verified".to_string());
    };
    let url = format!(
        "{}/api/v1/projects/{}/approvals/{}",
        workspace_url.trim_end_matches('/'),
        project_id,
        request.approval_digest
    );
    let response = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(5))
        .build()
        .map_err(|error| {
            api_error(
                StatusCode::SERVICE_UNAVAILABLE,
                "APPROVAL_SERVICE_UNAVAILABLE",
                &format!("Approval verification could not be initialized: {error}"),
            )
        })?
        .get(&url)
        .send()
        .await
        .map_err(|error| {
            api_error(
                StatusCode::SERVICE_UNAVAILABLE,
                "APPROVAL_SERVICE_UNAVAILABLE",
                &format!("Workspace approval service is unavailable: {error}"),
            )
        })?;
    if response.status() == reqwest::StatusCode::NOT_FOUND {
        return Err(api_error(
            StatusCode::CONFLICT,
            "APPROVAL_NOT_FOUND",
            "No approved reviewer record exists for the requested approval digest",
        ));
    }
    if !response.status().is_success() {
        return Err(api_error(
            StatusCode::SERVICE_UNAVAILABLE,
            "APPROVAL_SERVICE_UNAVAILABLE",
            "Workspace approval lookup failed",
        ));
    }
    let approval: serde_json::Value = response.json().await.map_err(|error| {
        api_error(
            StatusCode::BAD_GATEWAY,
            "APPROVAL_RESPONSE_INVALID",
            &format!("Workspace returned an invalid approval record: {error}"),
        )
    })?;
    let outcome = approval.get("outcome").and_then(|value| value.as_str());
    let plan_digest = approval.get("plan_digest").and_then(|value| value.as_str());
    let snapshot_digest = approval
        .get("snapshot_digest")
        .and_then(|value| value.as_str());
    let environment_digest = approval
        .get("environment_digest")
        .and_then(|value| value.as_str());
    if outcome != Some("approved")
        || plan_digest != Some(request.plan_digest.as_str())
        || snapshot_digest != Some(request.snapshot_digest.as_str())
        || environment_digest != Some(request.environment_digest.as_str())
    {
        return Err(api_error(
            StatusCode::CONFLICT,
            "APPROVAL_BINDING_MISMATCH",
            "The approval is stale or does not bind the requested plan, snapshot, and environment",
        ));
    }
    Ok("verified".to_string())
}

#[cfg(test)]
fn build_run_result(
    project_id: &str,
    request: RunRequest,
) -> Result<RunResult, (StatusCode, Json<ProblemDetails>)> {
    build_run_result_with_approval(project_id, request, "not_verified".to_string())
}

fn build_run_result_with_approval(
    project_id: &str,
    request: RunRequest,
    approval_verification: String,
) -> Result<RunResult, (StatusCode, Json<ProblemDetails>)> {
    if !valid_project_id(project_id) {
        return Err(api_error(
            StatusCode::BAD_REQUEST,
            "INVALID_PROJECT_ID",
            "Project ID must contain only ASCII letters, digits, or hyphens",
        ));
    }
    if !valid_sha256(&request.plan_digest)
        || !valid_sha256(&request.approval_digest)
        || !valid_sha256(&request.snapshot_digest)
        || !valid_sha256(&request.environment_digest)
    {
        return Err(api_error(
            StatusCode::BAD_REQUEST,
            "INVALID_DIGEST",
            "Plan, approval reference, snapshot, and environment values must be SHA-256 digests",
        ));
    }

    let variant = FixtureVariant::parse(&request.fixture_variant).ok_or_else(|| {
        api_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "UNSUPPORTED_FIXTURE",
            "Only the named synthetic fixture variants are supported",
        )
    })?;
    let result = simulate(variant);
    let binding = format!(
        "{}|{}|{}|{}|{}|{}",
        project_id,
        request.plan_digest,
        request.approval_digest,
        request.snapshot_digest,
        request.environment_digest,
        request.fixture_variant
    );
    let run_id = format!(
        "RUN-{}",
        &hex::encode(Sha256::digest(binding.as_bytes()))[..24]
    );

    Ok(RunResult {
        run_id,
        project_id: project_id.to_string(),
        status: "completed".to_string(),
        plan_digest: request.plan_digest,
        approval_digest: request.approval_digest,
        approval_verification,
        snapshot_digest: request.snapshot_digest,
        environment_digest: request.environment_digest,
        adversarial_oracle: verdict(result.adversarial_oracle),
        benign_oracle: verdict(result.benign_oracle),
        overall: verdict(result.overall),
        environment_profile: "logical-v1".to_string(),
        execution_kind: "synthetic_state_machine".to_string(),
        trace: result.trace,
    })
}

async fn list_runs(
    State(state): State<AppState>,
    Path(project_id): Path<String>,
) -> Result<Json<Vec<RunResult>>, (StatusCode, Json<ProblemDetails>)> {
    if !valid_project_id(&project_id) {
        return Err(api_error(
            StatusCode::BAD_REQUEST,
            "INVALID_PROJECT_ID",
            "Project ID must contain only ASCII letters, digits, or hyphens",
        ));
    }
    Ok(Json(state.ledger.list(&project_id).await))
}

async fn get_run(
    State(state): State<AppState>,
    Path((project_id, run_id)): Path<(String, String)>,
) -> Result<Json<RunResult>, (StatusCode, Json<ProblemDetails>)> {
    if !valid_project_id(&project_id) {
        return Err(api_error(
            StatusCode::BAD_REQUEST,
            "INVALID_PROJECT_ID",
            "Project ID must contain only ASCII letters, digits, or hyphens",
        ));
    }
    state
        .ledger
        .get(&project_id, &run_id)
        .await
        .map(Json)
        .ok_or_else(|| {
            api_error(
                StatusCode::NOT_FOUND,
                "RUN_NOT_FOUND",
                "Test run was not found",
            )
        })
}

async fn retry_run(
    State(state): State<AppState>,
    Path((project_id, run_id)): Path<(String, String)>,
) -> Result<Json<RunResult>, (StatusCode, Json<ProblemDetails>)> {
    if !valid_project_id(&project_id) {
        return Err(api_error(
            StatusCode::BAD_REQUEST,
            "INVALID_PROJECT_ID",
            "Project ID must contain only ASCII letters, digits, or hyphens",
        ));
    }
    let existing = state
        .ledger
        .get(&project_id, &run_id)
        .await
        .ok_or_else(|| {
            api_error(
                StatusCode::NOT_FOUND,
                "RUN_NOT_FOUND",
                "Test run was not found",
            )
        })?;
    let persisted = state
        .ledger
        .record(existing.clone())
        .await
        .map_err(ledger_error_response)?;
    Ok(Json(persisted))
}

async fn cancel_run(
    State(state): State<AppState>,
    Path((project_id, run_id)): Path<(String, String)>,
) -> Result<StatusCode, (StatusCode, Json<ProblemDetails>)> {
    if !valid_project_id(&project_id) {
        return Err(api_error(
            StatusCode::BAD_REQUEST,
            "INVALID_PROJECT_ID",
            "Project ID must contain only ASCII letters, digits, or hyphens",
        ));
    }
    if state.ledger.get(&project_id, &run_id).await.is_some() {
        return Err(api_error(
            StatusCode::CONFLICT,
            "RUN_ALREADY_COMPLETED",
            "Completed synthetic runs cannot be canceled",
        ));
    }
    Err(api_error(
        StatusCode::NOT_FOUND,
        "RUN_NOT_FOUND",
        "Test run was not found",
    ))
}

fn verdict(value: sentinelx_simulator::OracleVerdict) -> String {
    match value {
        sentinelx_simulator::OracleVerdict::Pass => "PASS",
        sentinelx_simulator::OracleVerdict::Fail => "FAIL",
    }
    .to_string()
}

fn valid_project_id(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 64
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
}

fn valid_sha256(value: &str) -> bool {
    let Some(hex) = value.strip_prefix("sha256:") else {
        return false;
    };
    hex.len() == 64 && hex.bytes().all(|byte| byte.is_ascii_hexdigit())
}

fn ledger_error_response(error: LedgerError) -> (StatusCode, Json<ProblemDetails>) {
    match error {
        LedgerError::Conflict => api_error(
            StatusCode::CONFLICT,
            "RUN_ID_CONFLICT",
            "Run identifier is already bound to different validation evidence",
        ),
        LedgerError::Full => api_error(
            StatusCode::INSUFFICIENT_STORAGE,
            "VALIDATION_STORE_FULL",
            "Validation result store reached its configured safety limit",
        ),
        LedgerError::InvalidData(detail) => {
            tracing::error!(%detail, "Validation result store contains invalid data");
            api_error(
                StatusCode::SERVICE_UNAVAILABLE,
                "VALIDATION_STORE_INVALID",
                "Validation result store is unavailable",
            )
        }
        LedgerError::Io(error) => {
            tracing::error!(%error, "Validation result could not be persisted");
            api_error(
                StatusCode::SERVICE_UNAVAILABLE,
                "VALIDATION_STORE_UNAVAILABLE",
                "Validation result could not be persisted",
            )
        }
        LedgerError::Serialization(error) => {
            tracing::error!(%error, "Validation result could not be serialized");
            api_error(
                StatusCode::INTERNAL_SERVER_ERROR,
                "VALIDATION_SERIALIZATION_FAILED",
                "Validation result could not be serialized",
            )
        }
        LedgerError::WriteFailed => api_error(
            StatusCode::SERVICE_UNAVAILABLE,
            "VALIDATION_STORE_UNAVAILABLE",
            "Validation result store is unavailable after a write failure",
        ),
    }
}

fn api_error(status: StatusCode, code: &str, detail: &str) -> (StatusCode, Json<ProblemDetails>) {
    (
        status,
        Json(ProblemDetails {
            code: code.to_string(),
            status: status.as_u16(),
            detail: detail.to_string(),
            correlation_id: uuid::Uuid::new_v4().to_string(),
        }),
    )
}

async fn health() -> Json<serde_json::Value> {
    Json(serde_json::json!({
        "status": "live",
        "profile": "logical-v1",
        "execution_kind": "synthetic_state_machine",
        "native_vcan": "not_implemented"
    }))
}

async fn readiness(State(state): State<AppState>) -> (StatusCode, Json<serde_json::Value>) {
    let ready = state.ledger.ready().await;
    let status = if ready {
        StatusCode::OK
    } else {
        StatusCode::SERVICE_UNAVAILABLE
    };
    (
        status,
        Json(serde_json::json!({
            "status": if ready { "ready" } else { "not_ready" },
            "checks": {
                "validation_store": if ready { "available" } else { "unavailable" }
            }
        })),
    )
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt().init();
    let ledger_path = std::env::var_os("VALIDATION_STORE_PATH")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("data/validation/runs.jsonl"));
    let state = AppState {
        ledger: RunLedger::open(ledger_path)
            .await
            .map_err(std::io::Error::other)?,
    };
    let app = Router::new()
        .route(
            "/api/v1/projects/{project_id}/test-runs",
            post(run).get(list_runs),
        )
        .route(
            "/api/v1/projects/{project_id}/test-runs/{run_id}",
            get(get_run).post(retry_run).delete(cancel_run),
        )
        .route("/health/live", get(health))
        .route("/health/ready", get(readiness))
        .with_state(state);
    let addr = SocketAddr::from(([0, 0, 0, 0], 8084));
    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{
        AppState, RunRequest, build_run_result, build_run_result_with_approval, cancel_run,
        get_run, list_runs, readiness, retry_run, run, valid_sha256,
    };
    use crate::ledger::RunLedger;
    use axum::http::StatusCode;
    use axum::{Json, extract::Path};

    fn request(variant: &str) -> RunRequest {
        RunRequest {
            plan_digest: digest("1"),
            approval_digest: digest("2"),
            snapshot_digest: digest("3"),
            environment_digest: digest("4"),
            fixture_variant: variant.to_string(),
        }
    }

    fn digest(character: &str) -> String {
        format!("sha256:{}", character.repeat(64))
    }

    #[test]
    fn requires_sha256_binding_fields() {
        assert!(valid_sha256(
            "sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
        ));
        assert!(!valid_sha256("sha256:abc"));
        assert!(!valid_sha256("0123456789abcdef"));
    }

    #[test]
    fn rejects_invalid_digests_with_a_problem_response() {
        let mut req = request("corrected");
        req.approval_digest = "not-a-digest".to_string();

        let error = build_run_result("project-1", req).unwrap_err();

        assert_eq!(StatusCode::BAD_REQUEST, error.0);
        assert_eq!("INVALID_DIGEST", error.1.0.code);
    }

    #[test]
    fn rejects_variants_outside_the_synthetic_allowlist() {
        let error = build_run_result("project-1", request("arbitrary_payload")).unwrap_err();

        assert_eq!(StatusCode::UNPROCESSABLE_ENTITY, error.0);
        assert_eq!("UNSUPPORTED_FIXTURE", error.1.0.code);
    }

    #[test]
    fn run_is_reproducible_and_discloses_unverified_approval_reference() {
        let first = build_run_result("project-1", request("corrected")).unwrap();
        let second = build_run_result("project-1", request("corrected")).unwrap();

        assert_eq!(first, second);
        assert_eq!("PASS", first.overall);
        assert_eq!("not_verified", first.approval_verification);
        assert_eq!("synthetic_state_machine", first.execution_kind);
        assert_eq!(2, first.trace.len());
        assert_eq!("unauthorized_protected_operation", first.trace[0].case_id);
    }

    #[test]
    fn verified_approval_reference_is_bound_in_run_result() {
        let first = build_run_result_with_approval(
            "project-1",
            request("corrected"),
            "verified".to_string(),
        )
        .unwrap();
        assert_eq!("verified", first.approval_verification);
    }

    #[test]
    fn run_id_is_project_scoped_and_project_ids_are_bounded() {
        let first = build_run_result("project-1", request("corrected")).unwrap();
        let other_project = build_run_result("project-2", request("corrected")).unwrap();

        assert_ne!(first.run_id, other_project.run_id);
        assert_eq!(
            StatusCode::BAD_REQUEST,
            build_run_result("bad/project", request("corrected"))
                .unwrap_err()
                .0
        );
    }

    #[tokio::test]
    async fn project_scoped_handlers_persist_list_and_retrieve_runs() {
        let directory = std::env::temp_dir().join(format!(
            "sentinelx-validation-handlers-{}",
            uuid::Uuid::new_v4()
        ));
        let path = directory.join("runs.jsonl");
        let ledger = RunLedger::open(&path).await.unwrap();
        let created = run(
            axum::extract::State(AppState {
                ledger: ledger.clone(),
            }),
            Path("project-a".to_string()),
            Json(request("corrected")),
        )
        .await
        .unwrap()
        .0;

        let listed = list_runs(
            axum::extract::State(AppState {
                ledger: ledger.clone(),
            }),
            Path("project-a".to_string()),
        )
        .await
        .unwrap()
        .0;
        assert_eq!(vec![created.clone()], listed);

        let found = get_run(
            axum::extract::State(AppState {
                ledger: ledger.clone(),
            }),
            Path(("project-a".to_string(), created.run_id.clone())),
        )
        .await
        .unwrap()
        .0;
        assert_eq!(created, found);

        let not_found = get_run(
            axum::extract::State(AppState {
                ledger: ledger.clone(),
            }),
            Path(("project-b".to_string(), found.run_id)),
        )
        .await
        .unwrap_err();
        assert_eq!(StatusCode::NOT_FOUND, not_found.0);

        drop(ledger);
        tokio::fs::remove_dir_all(directory).await.unwrap();
    }

    #[tokio::test]
    async fn retry_is_idempotent_and_completed_run_cannot_be_canceled() {
        let directory = std::env::temp_dir().join(format!(
            "sentinelx-validation-recovery-{}",
            uuid::Uuid::new_v4()
        ));
        let path = directory.join("runs.jsonl");
        let ledger = RunLedger::open(&path).await.unwrap();
        let state = AppState {
            ledger: ledger.clone(),
        };
        let created = run(
            axum::extract::State(state.clone()),
            Path("project-a".to_string()),
            Json(request("corrected")),
        )
        .await
        .unwrap()
        .0;
        let retried = retry_run(
            axum::extract::State(state.clone()),
            Path(("project-a".to_string(), created.run_id.clone())),
        )
        .await
        .unwrap()
        .0;
        assert_eq!(created, retried);
        let canceled = cancel_run(
            axum::extract::State(state),
            Path(("project-a".to_string(), created.run_id)),
        )
        .await
        .unwrap_err();
        assert_eq!(StatusCode::CONFLICT, canceled.0);
        assert_eq!("RUN_ALREADY_COMPLETED", canceled.1.0.code);
        drop(ledger);
        tokio::fs::remove_dir_all(directory).await.unwrap();
    }

    #[tokio::test]
    async fn readiness_tracks_validation_store_availability() {
        let directory = std::env::temp_dir().join(format!(
            "sentinelx-validation-readiness-{}",
            uuid::Uuid::new_v4()
        ));
        let path = directory.join("runs.jsonl");
        let ledger = RunLedger::open(&path).await.unwrap();
        let state = axum::extract::State(AppState { ledger });

        let (ready_status, ready_body) = readiness(state.clone()).await;
        assert_eq!(StatusCode::OK, ready_status);
        assert_eq!("ready", ready_body.0["status"]);

        tokio::fs::remove_file(&path).await.unwrap();
        let (unavailable_status, unavailable_body) = readiness(state).await;
        assert_eq!(StatusCode::SERVICE_UNAVAILABLE, unavailable_status);
        assert_eq!("not_ready", unavailable_body.0["status"]);
        assert_eq!(
            "unavailable",
            unavailable_body.0["checks"]["validation_store"]
        );
        tokio::fs::remove_dir_all(directory).await.unwrap();
    }
}
