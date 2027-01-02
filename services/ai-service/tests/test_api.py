import asyncio
import json
import os
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr, ValidationError

from sentinelx_ai.main import (
    AISettings,
    InvalidProviderOutputError,
    OpenAIProvider,
    ProposalRequest,
    ThreatProposal,
    app,
    create_app,
    validate_provider_output,
)


class StubOpenAIProvider:
    mode = "openai"
    model = "test-model"
    prompt_version = "test-prompt-v1"

    def __init__(self):
        self.calls = 0

    async def propose(self, request: ProposalRequest) -> ThreatProposal:
        self.calls += 1
        return ThreatProposal(
            title="Potential unauthorized diagnostic access",
            target="DiagnosticECU",
            missing_evidence=["authorization implementation evidence"],
        )

    async def aclose(self) -> None:
        return None


def live_settings() -> AISettings:
    return AISettings(
        ai_provider="openai",
        external_egress_enabled=True,
        openai_api_key=SecretStr("test-key"),
        openai_model="test-model",
    )


def test_fixture_capability_is_explicit_and_has_no_egress():
    with TestClient(app) as client:
        response = client.get("/api/v1/ai/capabilities")

    assert response.status_code == 200
    assert response.json() == {
        "provider_mode": "fixture",
        "live_provider": False,
        "external_egress_enabled": False,
        "external_consent_required": False,
        "model": "offline-fixture-v1",
        "label": "Fixture mode",
    }


def test_fixture_threat_is_never_authoritative():
    with TestClient(app) as client:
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
    assert body["review_required"] is True
    assert body["proposal"]["title"] == "Potential unauthorized diagnostic access"


def test_fixture_fact_proposal_keeps_control_state_unknown():
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/projects/demo-project/ai/proposals",
            json={
                "kind": "fact",
                "project_id": "demo-project",
                "snapshot_id": "SNAP-DEMO",
                "context": {},
            },
        )

    assert response.status_code == 200
    assert response.json()["proposal"] == {
        "predicate": "authorization_enforced",
        "truth_state": "unknown",
    }


def test_proposal_rejects_mismatched_project_ids():
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/projects/path-project/ai/proposals",
            json={
                "kind": "threat",
                "project_id": "body-project",
                "snapshot_id": "SNAP-DEMO",
                "context": {},
            },
        )

    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "PROJECT_ID_MISMATCH"


def test_openai_requires_explicit_egress_key_and_model():
    with pytest.raises(ValidationError, match="external egress"):
        AISettings(
            ai_provider="openai",
            openai_api_key=SecretStr("test-key"),
            openai_model="test-model",
        )

    with pytest.raises(ValidationError, match="API key"):
        AISettings(
            ai_provider="openai",
            external_egress_enabled=True,
            openai_model="test-model",
        )


def test_openai_proposal_requires_per_request_consent():
    provider = StubOpenAIProvider()
    application = create_app(settings=live_settings(), provider=provider)

    with TestClient(application) as client:
        response = client.post(
            "/api/v1/projects/demo-project/ai/proposals",
            json={
                "kind": "threat",
                "project_id": "demo-project",
                "snapshot_id": "SNAP-DEMO",
                "context": {"finding": {"title": "Synthetic example"}},
            },
        )

    assert response.status_code == 403
    assert response.json()["detail"]["code"] == "EXTERNAL_PROCESSING_CONSENT_REQUIRED"
    assert provider.calls == 0


@pytest.mark.parametrize(
    "sensitive_key",
    ["api_key", "access-token", "privateKey", "clientSecret", "aws_access_key_id", "authorizationHeader"],
)
def test_openai_proposal_rejects_nested_sensitive_context(sensitive_key: str):
    provider = StubOpenAIProvider()
    application = create_app(settings=live_settings(), provider=provider)

    with TestClient(application) as client:
        response = client.post(
            "/api/v1/projects/demo-project/ai/proposals",
            json={
                "kind": "threat",
                "project_id": "demo-project",
                "snapshot_id": "SNAP-DEMO",
                "context": {"items": [{"metadata": {sensitive_key: "synthetic-secret-value"}}]},
                "allow_external_processing": True,
            },
        )

    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "SENSITIVE_CONTEXT_REJECTED"
    assert "synthetic-secret-value" not in response.text
    assert provider.calls == 0


def test_openai_proposal_is_a_validated_non_authoritative_draft():
    provider = StubOpenAIProvider()
    application = create_app(settings=live_settings(), provider=provider)

    with TestClient(application) as client:
        response = client.post(
            "/api/v1/projects/demo-project/ai/proposals",
            json={
                "kind": "threat",
                "project_id": "demo-project",
                "snapshot_id": "SNAP-DEMO",
                "context": {"finding": {"title": "Synthetic example"}},
                "allow_external_processing": True,
            },
        )

    assert response.status_code == 200
    body = response.json()
    assert body["provider_mode"] == "openai"
    assert body["model"] == "test-model"
    assert body["prompt_version"] == "test-prompt-v1"
    assert body["authoritative"] is False
    assert body["review_required"] is True
    assert provider.calls == 1


def test_context_size_is_bounded():
    with pytest.raises(ValidationError, match="context exceeds the 16384-byte limit"):
        ProposalRequest(
            kind="threat",
            project_id="demo-project",
            snapshot_id="SNAP-DEMO",
            context={"content": "x" * 16_385},
        )


def test_openai_provider_uses_bounded_json_mode_and_validates_result():
    async def exercise_provider():
        provider = OpenAIProvider(live_settings())
        create = AsyncMock(
            return_value=SimpleNamespace(
                choices=[
                    SimpleNamespace(
                        message=SimpleNamespace(
                            content=json.dumps(
                                {
                                    "title": "Potential unauthorized access",
                                    "target": "DiagnosticECU",
                                    "missing_evidence": ["authorization evidence"],
                                }
                            )
                        )
                    )
                ]
            )
        )
        provider._client.chat.completions.create = create
        request = ProposalRequest(
            kind="threat",
            project_id="demo-project",
            snapshot_id="SNAP-DEMO",
            context={"finding": {"title": "Synthetic example"}},
        )
        try:
            proposal = await provider.propose(request)
        finally:
            await provider.aclose()
        return proposal, create

    proposal, create = asyncio.run(exercise_provider())
    arguments = create.await_args.kwargs
    assert proposal.title == "Potential unauthorized access"
    assert arguments["model"] == "test-model"
    assert arguments["response_format"] == {"type": "json_object"}
    assert arguments["max_completion_tokens"] == 1024
    assert arguments["store"] is False
    assert "tools" not in arguments
    assert '"finding"' in arguments["messages"][1]["content"]


def test_provider_output_with_unknown_fields_is_rejected():
    with pytest.raises(InvalidProviderOutputError, match="proposal schema"):
        validate_provider_output(
            "threat",
            json.dumps(
                {
                    "title": "Potential unauthorized access",
                    "target": "DiagnosticECU",
                    "missing_evidence": [],
                    "execute": "not permitted",
                }
            ),
        )


@pytest.mark.parametrize("truth_state", ["satisfied", "unsatisfied"])
def test_provider_cannot_assert_control_state_without_evidence(truth_state: str):
    with pytest.raises(InvalidProviderOutputError, match="proposal schema"):
        validate_provider_output(
            "fact",
            json.dumps(
                {
                    "predicate": "authorization_enforced",
                    "truth_state": truth_state,
                }
            ),
        )


LIVE_PROVIDER_TEST_ENABLED = (
    os.getenv("SENTINELX_LIVE_AI_TESTS") == "1"
    and os.getenv("SENTINELX_AI_PROVIDER") == "openai"
    and os.getenv("SENTINELX_EXTERNAL_EGRESS_ENABLED", "").lower() == "true"
    and bool(os.getenv("SENTINELX_OPENAI_API_KEY"))
    and bool(os.getenv("SENTINELX_OPENAI_MODEL"))
)


@pytest.mark.skipif(
    not LIVE_PROVIDER_TEST_ENABLED,
    reason=(
        "Set SENTINELX_LIVE_AI_TESTS=1 and explicitly configure the OpenAI "
        "provider, external egress, model, and API key to run this live contract test."
    ),
)
def test_live_openai_proposal_contract():
    application = create_app()
    with TestClient(application) as client:
        response = client.post(
            "/api/v1/projects/live-contract-test/ai/proposals",
            json={
                "kind": "threat",
                "project_id": "live-contract-test",
                "snapshot_id": "synthetic-live-contract-snapshot",
                "context": {"finding": {"title": "Synthetic contract test"}},
                "allow_external_processing": True,
            },
        )

    assert response.status_code == 200
    body = response.json()
    assert body["provider_mode"] == "openai"
    assert body["authoritative"] is False
    assert body["review_required"] is True
