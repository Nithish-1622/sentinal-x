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
    let mut digest = Sha256::new();
    digest.update(req.content.as_bytes());
    let hash = hex::encode(digest.finalize());
    let diagnostics = if req.content.len() > 1_000_000 {
        vec!["PAYLOAD_TOO_LARGE".to_string()]
    } else {
        Vec::new()
    };
    Json(Extraction {
        id: uuid::Uuid::new_v4().to_string(),
        status: if diagnostics.is_empty() { "completed".to_string() } else { "failed".to_string() },
        logical_path: req.logical_path,
        content_hash: hash,
        diagnostics,
    })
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
