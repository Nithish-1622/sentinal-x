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
    facts: Vec<ExtractedFact>,
}

#[derive(Clone, Serialize, Deserialize)]
struct ExtractedFact {
    predicate: String,
    subject: String,
    object: Option<String>,
    locator: String,
    evidence_level: String,
}

async fn extract(Json(req): Json<RegisterRequest>) -> Json<Extraction> {
    let hash = sha256_hex(req.content.as_bytes());
    let diagnostics = extract_diagnostics(&req.kind, &req.content);
    let facts = extract_json_facts(&req.kind, &req.content);
    Json(Extraction {
        id: uuid::Uuid::new_v4().to_string(),
        status: if diagnostics.is_empty() { "completed".to_string() } else { "failed".to_string() },
        logical_path: req.logical_path,
        content_hash: hash,
        diagnostics,
        facts,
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
                let kind = component.get("type").and_then(|v| v.as_str()).unwrap_or("unknown");
                facts.push(ExtractedFact {
                    predicate: "component_present".to_string(),
                    subject: id.to_string(),
                    object: Some(kind.to_string()),
                    locator: format!("$.components[{index}]"),
                    evidence_level: "E3".to_string(),
                });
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
    let app = Router::new()
        .route("/api/v1/extractions", post(extract))
        .route("/health/live", get(health));
    let addr = SocketAddr::from(([0, 0, 0, 0], 8083));
    axum::serve(tokio::net::TcpListener::bind(addr).await.unwrap(), app).await.unwrap();
}

#[cfg(test)]
mod tests {
    use super::{extract_diagnostics, extract_json_facts, sha256_hex};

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

    #[test]
    fn extracts_component_and_connection_facts_with_json_pointers() {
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
    fn malformed_json_produces_no_facts() {
        assert!(extract_json_facts("application/json", "{broken").is_empty());
    }
}
