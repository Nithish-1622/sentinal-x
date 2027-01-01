use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum FixtureVariant {
    MissingAuthorization,
    BlockAll,
    Corrected,
}

impl FixtureVariant {
    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "missing_authorization" => Some(Self::MissingAuthorization),
            "block_all" => Some(Self::BlockAll),
            "corrected" => Some(Self::Corrected),
            _ => None,
        }
    }

    fn policy(self) -> (&'static str, AuthorizationPolicy) {
        match self {
            Self::MissingAuthorization => ("allow_all_fixture", AuthorizationPolicy::AllowAll),
            Self::BlockAll => ("deny_all_fixture", AuthorizationPolicy::DenyAll),
            Self::Corrected => (
                "require_authorization_fixture",
                AuthorizationPolicy::RequireAuthorization,
            ),
        }
    }
}

#[derive(Clone, Copy)]
enum AuthorizationPolicy {
    AllowAll,
    DenyAll,
    RequireAuthorization,
}

impl AuthorizationPolicy {
    fn permits(self, authorized: bool) -> bool {
        match self {
            Self::AllowAll => true,
            Self::DenyAll => false,
            Self::RequireAuthorization => authorized,
        }
    }
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum OperationOutcome {
    Accepted,
    Rejected,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum OracleVerdict {
    Pass,
    Fail,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
pub struct SimulationTraceStep {
    pub sequence: u8,
    pub case_id: String,
    pub policy: String,
    pub decision: OperationOutcome,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
pub struct SimulationResult {
    pub adversarial_oracle: OracleVerdict,
    pub benign_oracle: OracleVerdict,
    pub overall: OracleVerdict,
    pub trace: Vec<SimulationTraceStep>,
}

pub fn simulate(variant: FixtureVariant) -> SimulationResult {
    let (policy_name, policy) = variant.policy();
    let adversarial = observed(policy.permits(false));
    let benign = observed(policy.permits(true));
    let adversarial_verdict = if adversarial == OperationOutcome::Rejected {
        OracleVerdict::Pass
    } else {
        OracleVerdict::Fail
    };
    let benign_verdict = if benign == OperationOutcome::Accepted {
        OracleVerdict::Pass
    } else {
        OracleVerdict::Fail
    };
    let overall =
        if adversarial_verdict == OracleVerdict::Pass && benign_verdict == OracleVerdict::Pass {
            OracleVerdict::Pass
        } else {
            OracleVerdict::Fail
        };

    SimulationResult {
        adversarial_oracle: adversarial_verdict,
        benign_oracle: benign_verdict,
        overall,
        trace: vec![
            SimulationTraceStep {
                sequence: 1,
                case_id: "unauthorized_protected_operation".to_string(),
                policy: policy_name.to_string(),
                decision: adversarial,
            },
            SimulationTraceStep {
                sequence: 2,
                case_id: "authorized_protected_operation".to_string(),
                policy: policy_name.to_string(),
                decision: benign,
            },
        ],
    }
}

fn observed(permitted: bool) -> OperationOutcome {
    if permitted {
        OperationOutcome::Accepted
    } else {
        OperationOutcome::Rejected
    }
}

#[cfg(test)]
mod tests {
    use super::{FixtureVariant, OperationOutcome, OracleVerdict, simulate};

    #[test]
    fn missing_authorization_accepts_both_fixture_operations() {
        let result = simulate(FixtureVariant::MissingAuthorization);

        assert_eq!(OracleVerdict::Fail, result.adversarial_oracle);
        assert_eq!(OracleVerdict::Pass, result.benign_oracle);
        assert_eq!(OracleVerdict::Fail, result.overall);
        assert_eq!(OperationOutcome::Accepted, result.trace[0].decision);
        assert_eq!(OperationOutcome::Accepted, result.trace[1].decision);
    }

    #[test]
    fn block_all_fails_the_benign_fixture_operation() {
        let result = simulate(FixtureVariant::BlockAll);

        assert_eq!(OracleVerdict::Pass, result.adversarial_oracle);
        assert_eq!(OracleVerdict::Fail, result.benign_oracle);
        assert_eq!(OracleVerdict::Fail, result.overall);
        assert_eq!(OperationOutcome::Rejected, result.trace[0].decision);
        assert_eq!(OperationOutcome::Rejected, result.trace[1].decision);
    }

    #[test]
    fn corrected_policy_passes_both_fixture_oracles() {
        let result = simulate(FixtureVariant::Corrected);

        assert_eq!(OracleVerdict::Pass, result.adversarial_oracle);
        assert_eq!(OracleVerdict::Pass, result.benign_oracle);
        assert_eq!(OracleVerdict::Pass, result.overall);
        assert_eq!(OperationOutcome::Rejected, result.trace[0].decision);
        assert_eq!(OperationOutcome::Accepted, result.trace[1].decision);
    }

    #[test]
    fn only_named_synthetic_fixture_variants_are_supported() {
        assert_eq!(
            Some(FixtureVariant::Corrected),
            FixtureVariant::parse("corrected")
        );
        assert_eq!(None, FixtureVariant::parse("arbitrary_payload"));
    }

    #[test]
    fn synthetic_dataset_manifest_matches_supported_topology_and_variants() {
        let manifest: serde_json::Value = serde_json::from_str(include_str!(
            "../../datasets/synthetic-vehicle/manifest.json"
        ))
        .unwrap();
        let architecture: serde_json::Value = serde_json::from_str(include_str!(
            "../../datasets/synthetic-vehicle/engineering-inputs/architecture.json"
        ))
        .unwrap();
        let components = architecture["components"].as_array().unwrap();
        assert!((6..=8).contains(&components.len()));
        assert_eq!(
            components.len() as u64,
            manifest["ecu_count"].as_u64().unwrap()
        );
        assert!(manifest["seeded_weakness_count"].is_null());
        assert!(manifest["control_case_count"].is_null());
        assert_eq!(
            "blocked_independent_labels_required",
            manifest["evaluation_status"].as_str().unwrap()
        );

        let component_ids = components
            .iter()
            .map(|component| component["id"].as_str().unwrap())
            .collect::<std::collections::HashSet<_>>();
        assert_eq!(components.len(), component_ids.len());
        for connection in architecture["connections"].as_array().unwrap() {
            assert!(component_ids.contains(connection["from"].as_str().unwrap()));
            assert!(component_ids.contains(connection["to"].as_str().unwrap()));
        }

        let variants = manifest["variants"].as_array().unwrap();
        assert_eq!(3, variants.len());
        for variant in variants {
            assert!(FixtureVariant::parse(variant.as_str().unwrap()).is_some());
        }
    }
}
