from fastapi.testclient import TestClient
from sentinelx_ai.main import app

client = TestClient(app)


def test_fixture_capability_is_explicit():
    response = client.get("/api/v1/ai/capabilities")
    assert response.status_code == 200
    assert response.json()["provider_mode"] == "fixture"
    assert response.json()["live_provider"] is False


def test_fixture_threat_is_never_authoritative():
    response = client.post(
        "/api/v1/projects/demo-project/ai/proposals",
        json={
            "kind": "threat",
            "project_id": "demo-project",
            "snapshot_id": "SNAP-DEMO",
            "context": {},
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["provider_mode"] == "fixture"
    assert body["authoritative"] is False
