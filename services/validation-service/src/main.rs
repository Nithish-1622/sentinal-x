use axum::{
    Json, Router,
    http::StatusCode,
    routing::{get, post},
};
use sentinelx_contracts::ProblemDetails;
use sentinelx_simulator::{FixtureVariant, SimulationTraceStep, simulate};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::net::SocketAddr;

#[derive(Clone, Deserialize)]
struct RunRequest {
    plan_digest: String,
    approval_digest: String,
    snapshot_digest: String,
    environment_digest: String,
    fixture_variant: String,
}

#[derive(Clone, Debug, Serialize)]
struct RunResult {
    run_id: String,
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
    Json(req): Json<RunRequest>,
) -> Result<Json<RunResult>, (StatusCode, Json<ProblemDetails>)> {
    if !valid_sha256(&req.plan_digest)
        || !valid_sha256(&req.approval_digest)
        || !valid_sha256(&req.snapshot_digest)
        || !valid_sha256(&req.environment_digest)
    {
        return Err(api_error(
            StatusCode::BAD_REQUEST,
            "INVALID_DIGEST",
            "Plan, approval reference, snapshot, and environment values must be SHA-256 digests",
        ));
    }

    let variant = FixtureVariant::parse(&req.fixture_variant).ok_or_else(|| {
        api_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "UNSUPPORTED_FIXTURE",
            "Only the named synthetic fixture variants are supported",
        )
    })?;
    let result = simulate(variant);
    let binding = format!(
        "{}|{}|{}|{}|{}",
        req.plan_digest,
        req.approval_digest,
        req.snapshot_digest,
        req.environment_digest,
        req.fixture_variant
    );
    let run_id = format!(
        "RUN-{}",
        &hex::encode(Sha256::digest(binding.as_bytes()))[..24]
    );

    Ok(Json(RunResult {
        run_id,
        status: "completed".to_string(),
        plan_digest: req.plan_digest,
        approval_digest: req.approval_digest,
        approval_verification: "not_verified".to_string(),
        snapshot_digest: req.snapshot_digest,
        environment_digest: req.environment_digest,
        adversarial_oracle: verdict(result.adversarial_oracle),
        benign_oracle: verdict(result.benign_oracle),
        overall: verdict(result.overall),
        environment_profile: "logical-v1".to_string(),
        execution_kind: "synthetic_state_machine".to_string(),
        trace: result.trace,
    }))
}

fn verdict(value: sentinelx_simulator::OracleVerdict) -> String {
    match value {
        sentinelx_simulator::OracleVerdict::Pass => "PASS",
        sentinelx_simulator::OracleVerdict::Fail => "FAIL",
    }
    .to_string()
}

fn valid_sha256(value: &str) -> bool {
    let Some(hex) = value.strip_prefix("sha256:") else {
        return false;
    };
    hex.len() == 64 && hex.bytes().all(|byte| byte.is_ascii_hexdigit())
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
        "native_vcan": "not_available_on_windows"
    }))
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt().init();
    let app = Router::new()
        .route("/api/v1/test-runs", post(run))
        .route("/health/live", get(health));
    let addr = SocketAddr::from(([0, 0, 0, 0], 8084));
    axum::serve(tokio::net::TcpListener::bind(addr).await.unwrap(), app)
        .await
        .unwrap();
}

#[cfg(test)]
mod tests {
    use super::{RunRequest, run, valid_sha256};
    use axum::{Json, http::StatusCode};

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

    #[tokio::test]
    async fn rejects_invalid_digests_with_a_problem_response() {
        let mut req = request("corrected");
        req.approval_digest = "not-a-digest".to_string();

        let error = run(Json(req)).await.unwrap_err();

        assert_eq!(StatusCode::BAD_REQUEST, error.0);
        assert_eq!("INVALID_DIGEST", error.1.0.code);
    }

    #[tokio::test]
    async fn rejects_variants_outside_the_synthetic_allowlist() {
        let error = run(Json(request("arbitrary_payload"))).await.unwrap_err();

        assert_eq!(StatusCode::UNPROCESSABLE_ENTITY, error.0);
        assert_eq!("UNSUPPORTED_FIXTURE", error.1.0.code);
    }

    #[tokio::test]
    async fn run_is_reproducible_and_discloses_unverified_approval_reference() {
        let first = run(Json(request("corrected"))).await.unwrap().0;
        let second = run(Json(request("corrected"))).await.unwrap().0;

        assert_eq!(first.run_id, second.run_id);
        assert_eq!("PASS", first.overall);
        assert_eq!("not_verified", first.approval_verification);
        assert_eq!("synthetic_state_machine", first.execution_kind);
        assert_eq!(2, first.trace.len());
        assert_eq!("unauthorized_protected_operation", first.trace[0].case_id);
    }
}
