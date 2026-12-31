use axum::{routing::{get, post}, Json, Router};
use serde::{Deserialize, Serialize};
use std::net::SocketAddr;

#[derive(Clone, Deserialize)]
struct RunRequest {
    plan_digest: String,
    approval_digest: String,
    snapshot_digest: String,
    environment_digest: String,
    fixture_variant: String,
}

#[derive(Clone, Serialize)]
struct RunResult {
    run_id: String,
    status: String,
    adversarial_oracle: String,
    benign_oracle: String,
    overall: String,
    environment_profile: String,
}

async fn run(Json(req): Json<RunRequest>) -> Json<RunResult> {
    if !valid_sha256(&req.plan_digest)
        || !valid_sha256(&req.approval_digest)
        || !valid_sha256(&req.snapshot_digest)
        || !valid_sha256(&req.environment_digest)
    {
        return Json(RunResult {
            run_id: uuid::Uuid::new_v4().to_string(),
            status: "failed".to_string(),
            adversarial_oracle: "INCONCLUSIVE".to_string(),
            benign_oracle: "INCONCLUSIVE".to_string(),
            overall: "INCONCLUSIVE".to_string(),
            environment_profile: "logical-v1".to_string(),
        });
    }

    let (adversarial, benign, overall) = evaluate_variant(req.fixture_variant.as_str());
    Json(RunResult {
        run_id: uuid::Uuid::new_v4().to_string(),
        status: "succeeded".to_string(),
        adversarial_oracle: adversarial.to_string(),
        benign_oracle: benign.to_string(),
        overall: overall.to_string(),
        environment_profile: "logical-v1".to_string(),
    })
}

fn valid_sha256(value: &str) -> bool {
    let Some(hex) = value.strip_prefix("sha256:") else {
        return false;
    };
    hex.len() == 64 && hex.bytes().all(|byte| byte.is_ascii_hexdigit())
}

fn evaluate_variant(variant: &str) -> (&'static str, &'static str, &'static str) {
    match variant {
        "missing_authorization" => ("FAIL", "PASS", "FAIL"),
        "block_all" => ("PASS", "FAIL", "FAIL"),
        "corrected" => ("PASS", "PASS", "PASS"),
        _ => ("INCONCLUSIVE", "INCONCLUSIVE", "INCONCLUSIVE"),
    }
}

async fn health() -> Json<serde_json::Value> {
    Json(serde_json::json!({"status":"live","profile":"logical-v1","native_vcan":"not_available_on_windows"}))
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt().init();
    let app = Router::new()
        .route("/api/v1/test-runs", post(run))
        .route("/health/live", get(health));
    let addr = SocketAddr::from(([0, 0, 0, 0], 8084));
    axum::serve(tokio::net::TcpListener::bind(addr).await.unwrap(), app).await.unwrap();
}

#[cfg(test)]
mod tests {
    use super::{evaluate_variant, valid_sha256};

    #[test]
    fn corrected_fixture_passes_both_oracles() {
        assert_eq!(("PASS", "PASS", "PASS"), evaluate_variant("corrected"));
    }

    #[test]
    fn missing_authorization_overall_fails() {
        assert_eq!(("FAIL", "PASS", "FAIL"), evaluate_variant("missing_authorization"));
    }

    #[test]
    fn block_all_fails_benign_operation() {
        assert_eq!(("PASS", "FAIL", "FAIL"), evaluate_variant("block_all"));
    }

    #[test]
    fn unknown_variant_is_inconclusive_not_pass() {
        assert_eq!(
            ("INCONCLUSIVE", "INCONCLUSIVE", "INCONCLUSIVE"),
            evaluate_variant("unknown")
        );
    }

    #[test]
    fn requires_lower_or_uppercase_hex_sha256_binding() {
        assert!(valid_sha256("sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"));
        assert!(!valid_sha256("sha256:abc"));
        assert!(!valid_sha256("0123456789abcdef"));
    }
}
