use axum::{routing::{get, post}, Json, Router};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::net::SocketAddr;

#[derive(Clone, Deserialize)]
struct RegisterRequest {
    logical_path: String,
    kind: String,
    content: String,
}

#[derive(Clone, Serialize)]
struct Extraction {
    id: String,
    status: String,
    logical_path: String,
    content_hash: String,
    diagnostics: Vec<String>,
}

async fn extract(Json(req): Json<RegisterRequest>) -> Json<Extraction> {
    let hash = sha256_hex(req.content.as_bytes());
    let diagnostics = extract_diagnostics(&req.kind, &req.content);
    Json(Extraction {
        id: uuid::Uuid::new_v4().to_string(),
        status: if diagnostics.is_empty() { "completed".to_string() } else { "failed".to_string() },
        logical_path: req.logical_path,
        content_hash: hash,
        diagnostics,
    })
}

fn sha256_hex(bytes: &[u8]) -> String {
    let mut digest = Sha256::new();
    digest.update(bytes);
    hex::encode(digest.finalize())
}

fn extract_diagnostics(kind: &str, content: &str) -> Vec<String> {
    if content.len() > 1_000_000 {
        return vec!["PAYLOAD_TOO_LARGE".to_string()];
    }
    if kind == "application/json" && serde_json::from_str::<serde_json::Value>(content).is_err() {
        return vec!["INVALID_JSON".to_string()];
    }
    Vec::new()
}

async fn health() -> Json<serde_json::Value> {
    Json(serde_json::json!({"status":"live"}))
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt().init();
    let app = Router::new()
        .route("/api/v1/extractions", post(extract))
        .route("/health/live", get(health));
    let addr = SocketAddr::from(([0, 0, 0, 0], 8083));
    axum::serve(tokio::net::TcpListener::bind(addr).await.unwrap(), app).await.unwrap();
}

#[cfg(test)]
mod tests {
    use super::{extract_diagnostics, sha256_hex};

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
        let content = "x".repeat(1_000_001);
        assert_eq!(
            vec!["PAYLOAD_TOO_LARGE".to_string()],
            extract_diagnostics("application/json", &content)
        );
    }
}
