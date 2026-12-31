$ErrorActionPreference = "Stop"
Set-Location "K:\sentinal-x"
mvn -f services/java/pom.xml test
cargo test --workspace --locked
Push-Location frontend
npm test
Pop-Location
Push-Location services/ai-service
$env:PYTHONPATH="src"
uv run pytest -q
Pop-Location
