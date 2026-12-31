from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI(title="Sentinel-X AI Fixture Service")


class ProposalRequest(BaseModel):
    kind: str = Field(pattern="^(fact|threat|test|mitigation|explanation)$")
    project_id: str
    snapshot_id: str
    context: dict = Field(default_factory=dict)


class ProposalResponse(BaseModel):
    id: str
    provider_mode: str
    kind: str
    proposal: dict
    authoritative: bool = False


@app.get("/api/v1/ai/capabilities")
def capabilities():
    return {
        "provider_mode": "fixture",
        "live_provider": False,
        "egress": "disabled",
        "label": "OFFLINE FIXTURE - NOT A REAL MODEL RESULT",
    }


@app.get("/health/live")
def live():
    return {"status": "live"}


@app.post("/api/v1/projects/{project_id}/ai/proposals", response_model=ProposalResponse)
def proposal(project_id: str, request: ProposalRequest):
    proposals = {
        "threat": {
            "title": "Potential unauthorized diagnostic access",
            "target": "DiagnosticECU",
            "missing_evidence": ["authorization_enforced implementation evidence"],
        },
        "test": {
            "test_id": "TEST-UDS-001",
            "adversarial_oracle": "Unauthorized protected operation is rejected",
            "benign_oracle": "Authorized protected operation succeeds",
        },
        "mitigation": {
            "option": "Enforce authorization for protected diagnostic operations",
            "functional_check": "Authorized diagnostic session must remain successful",
        },
        "fact": {"predicate": "authorization_enforced", "truth_state": "unknown"},
        "explanation": {"summary": "Route is satisfied; enforcement evidence is unknown."},
    }
    return ProposalResponse(
        id=f"proposal-{project_id}-{request.kind}",
        provider_mode="fixture",
        kind=request.kind,
        proposal=proposals[request.kind],
        authoritative=False,
    )
