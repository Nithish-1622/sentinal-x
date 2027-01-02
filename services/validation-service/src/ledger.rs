use crate::RunResult;
use std::{collections::HashMap, fmt, io, path::PathBuf, sync::Arc};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    sync::Mutex,
};

const MAX_LEDGER_BYTES: u64 = 16 * 1024 * 1024;
const MAX_RUNS: usize = 10_000;

#[derive(Clone)]
pub struct RunLedger {
    state: Arc<Mutex<LedgerState>>,
}

struct LedgerState {
    path: PathBuf,
    runs: Vec<RunResult>,
    index: HashMap<(String, String), usize>,
    write_failed: bool,
}

#[derive(Debug)]
pub enum LedgerError {
    Conflict,
    Full,
    Io(io::Error),
    InvalidData(String),
    Serialization(serde_json::Error),
    WriteFailed,
}

impl fmt::Display for LedgerError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Conflict => formatter.write_str("Run identifier conflicts with stored evidence"),
            Self::Full => formatter.write_str("Validation ledger reached its configured bound"),
            Self::Io(error) => write!(formatter, "Validation ledger I/O failed: {error}"),
            Self::InvalidData(detail) => {
                write!(formatter, "Validation ledger is invalid: {detail}")
            }
            Self::Serialization(error) => {
                write!(formatter, "Validation result serialization failed: {error}")
            }
            Self::WriteFailed => {
                formatter.write_str("Validation ledger is unavailable after a write failure")
            }
        }
    }
}

impl std::error::Error for LedgerError {}

impl RunLedger {
    pub async fn open(path: impl Into<PathBuf>) -> Result<Self, LedgerError> {
        let path = path.into();
        if let Some(parent) = path
            .parent()
            .filter(|parent| !parent.as_os_str().is_empty())
        {
            tokio::fs::create_dir_all(parent)
                .await
                .map_err(LedgerError::Io)?;
        }

        let mut file = tokio::fs::OpenOptions::new()
            .create(true)
            .truncate(false)
            .read(true)
            .write(true)
            .open(&path)
            .await
            .map_err(LedgerError::Io)?;
        let metadata = file.metadata().await.map_err(LedgerError::Io)?;
        if metadata.len() > MAX_LEDGER_BYTES {
            return Err(LedgerError::InvalidData(
                "Validation ledger exceeds its configured size bound".to_string(),
            ));
        }

        let mut bytes = Vec::with_capacity(metadata.len() as usize);
        file.read_to_end(&mut bytes)
            .await
            .map_err(LedgerError::Io)?;
        let recovered_tail = !bytes.is_empty() && bytes.last() != Some(&b'\n');
        if recovered_tail {
            let complete_length = bytes
                .iter()
                .rposition(|byte| *byte == b'\n')
                .map_or(0, |index| index + 1);
            file.set_len(complete_length as u64)
                .await
                .map_err(LedgerError::Io)?;
            file.sync_all().await.map_err(LedgerError::Io)?;
            bytes.truncate(complete_length);
        }

        let runs = parse_ledger(&bytes)?;
        let index = build_index(&runs)?;
        if recovered_tail {
            tracing::warn!("Recovered an incomplete trailing validation ledger record");
        }
        Ok(Self {
            state: Arc::new(Mutex::new(LedgerState {
                path,
                runs,
                index,
                write_failed: false,
            })),
        })
    }

    pub async fn record(&self, result: RunResult) -> Result<RunResult, LedgerError> {
        let mut state = self.state.lock().await;
        if state.write_failed {
            return Err(LedgerError::WriteFailed);
        }
        let key = (result.project_id.clone(), result.run_id.clone());
        if let Some(index) = state.index.get(&key) {
            let existing = state.runs[*index].clone();
            return if existing == result {
                Ok(existing)
            } else {
                Err(LedgerError::Conflict)
            };
        }
        if state.runs.len() >= MAX_RUNS {
            return Err(LedgerError::Full);
        }

        let mut encoded = serde_json::to_vec(&result).map_err(LedgerError::Serialization)?;
        encoded.push(b'\n');
        let file = match tokio::fs::OpenOptions::new()
            .append(true)
            .open(&state.path)
            .await
        {
            Ok(file) => file,
            Err(error) => {
                state.write_failed = true;
                return Err(LedgerError::Io(error));
            }
        };
        let current_size = match file.metadata().await {
            Ok(metadata) => metadata.len(),
            Err(error) => {
                state.write_failed = true;
                return Err(LedgerError::Io(error));
            }
        };
        if current_size.saturating_add(encoded.len() as u64) > MAX_LEDGER_BYTES {
            return Err(LedgerError::Full);
        }
        let mut file = file;
        if let Err(error) = file.write_all(&encoded).await {
            state.write_failed = true;
            return Err(LedgerError::Io(error));
        }
        if let Err(error) = file.sync_data().await {
            state.write_failed = true;
            return Err(LedgerError::Io(error));
        }
        let index = state.runs.len();
        state.runs.push(result.clone());
        state.index.insert(key, index);
        Ok(result)
    }

    pub async fn list(&self, project_id: &str) -> Vec<RunResult> {
        self.state
            .lock()
            .await
            .runs
            .iter()
            .filter(|run| run.project_id == project_id)
            .cloned()
            .collect()
    }

    pub async fn ready(&self) -> bool {
        let state = self.state.lock().await;
        if state.write_failed || state.runs.len() >= MAX_RUNS {
            return false;
        }
        let Ok(file) = tokio::fs::OpenOptions::new()
            .append(true)
            .open(&state.path)
            .await
        else {
            return false;
        };
        file.metadata()
            .await
            .is_ok_and(|metadata| metadata.len() < MAX_LEDGER_BYTES)
    }

    pub async fn get(&self, project_id: &str, run_id: &str) -> Option<RunResult> {
        let state = self.state.lock().await;
        state
            .index
            .get(&(project_id.to_string(), run_id.to_string()))
            .map(|index| state.runs[*index].clone())
    }
}

fn parse_ledger(bytes: &[u8]) -> Result<Vec<RunResult>, LedgerError> {
    let mut runs = Vec::new();
    let lines: Vec<_> = bytes.split(|byte| *byte == b'\n').collect();
    for (index, line) in lines.iter().enumerate() {
        if line.is_empty() {
            let empty_file = bytes.is_empty();
            let trailing_newline = bytes.last() == Some(&b'\n') && index + 1 == lines.len();
            if empty_file || trailing_newline {
                continue;
            }
            return Err(LedgerError::InvalidData(format!(
                "Empty validation ledger record at line {}",
                index + 1
            )));
        }
        if runs.len() == MAX_RUNS {
            return Err(LedgerError::InvalidData(
                "Validation ledger exceeds its configured run limit".to_string(),
            ));
        }
        let run = serde_json::from_slice(line).map_err(|_| {
            LedgerError::InvalidData(format!(
                "Invalid validation ledger record at line {}",
                index + 1
            ))
        })?;
        runs.push(run);
    }
    Ok(runs)
}

fn build_index(runs: &[RunResult]) -> Result<HashMap<(String, String), usize>, LedgerError> {
    let mut index = HashMap::with_capacity(runs.len());
    for (position, run) in runs.iter().enumerate() {
        let key = (run.project_id.clone(), run.run_id.clone());
        if index.insert(key, position).is_some() {
            return Err(LedgerError::InvalidData(
                "Validation ledger contains a duplicate project/run identifier".to_string(),
            ));
        }
    }
    Ok(index)
}

#[cfg(test)]
mod tests {
    use super::{LedgerError, RunLedger};
    use crate::RunResult;
    use sentinelx_simulator::SimulationTraceStep;

    fn result(project_id: &str, run_id: &str) -> RunResult {
        RunResult {
            run_id: run_id.to_string(),
            project_id: project_id.to_string(),
            status: "completed".to_string(),
            plan_digest: digest("1"),
            approval_digest: digest("2"),
            approval_verification: "not_verified".to_string(),
            snapshot_digest: digest("3"),
            environment_digest: digest("4"),
            adversarial_oracle: "PASS".to_string(),
            benign_oracle: "PASS".to_string(),
            overall: "PASS".to_string(),
            environment_profile: "logical-v1".to_string(),
            execution_kind: "synthetic_state_machine".to_string(),
            trace: vec![SimulationTraceStep {
                sequence: 1,
                case_id: "unauthorized_protected_operation".to_string(),
                policy: "require_authorization_fixture".to_string(),
                decision: sentinelx_simulator::OperationOutcome::Rejected,
            }],
        }
    }

    #[tokio::test]
    async fn retains_records_across_reopen_and_scopes_queries_by_project() {
        let directory = temp_directory();
        let path = directory.join("runs.jsonl");
        let ledger = RunLedger::open(&path).await.unwrap();
        let record = result("project-a", "run-1");
        ledger.record(record.clone()).await.unwrap();
        drop(ledger);

        let reopened = RunLedger::open(&path).await.unwrap();

        assert_eq!(vec![record.clone()], reopened.list("project-a").await);
        assert!(reopened.list("project-b").await.is_empty());
        assert_eq!(Some(record), reopened.get("project-a", "run-1").await);
        tokio::fs::remove_dir_all(&directory).await.unwrap();
    }

    #[tokio::test]
    async fn repeated_identical_run_is_idempotent() {
        let directory = temp_directory();
        let path = directory.join("runs.jsonl");
        let ledger = RunLedger::open(&path).await.unwrap();
        let record = result("project-a", "run-1");

        ledger.record(record.clone()).await.unwrap();
        assert_eq!(
            record,
            ledger.record(result("project-a", "run-1")).await.unwrap()
        );
        assert_eq!(vec![record], ledger.list("project-a").await);
        tokio::fs::remove_dir_all(&directory).await.unwrap();
    }

    #[tokio::test]
    async fn rejects_corrupt_complete_records_and_recovers_partial_tail() {
        let directory = temp_directory();
        let path = directory.join("runs.jsonl");
        tokio::fs::create_dir_all(&directory).await.unwrap();
        tokio::fs::write(&path, b"not-json\n").await.unwrap();
        assert!(matches!(
            RunLedger::open(&path).await,
            Err(LedgerError::InvalidData(_))
        ));

        tokio::fs::write(&path, b"{\"incomplete\":").await.unwrap();
        let ledger = RunLedger::open(&path).await.unwrap();
        assert!(ledger.list("project-a").await.is_empty());

        let mut blank_record = serde_json::to_vec(&result("project-a", "run-1")).unwrap();
        blank_record.extend_from_slice(b"\n\n");
        tokio::fs::write(&path, blank_record).await.unwrap();
        assert!(matches!(
            RunLedger::open(&path).await,
            Err(LedgerError::InvalidData(_))
        ));
        tokio::fs::remove_dir_all(&directory).await.unwrap();
    }

    fn digest(character: &str) -> String {
        format!("sha256:{}", character.repeat(64))
    }

    fn temp_directory() -> std::path::PathBuf {
        std::env::temp_dir().join(format!("sentinelx-ledger-{}", uuid::Uuid::new_v4()))
    }
}
