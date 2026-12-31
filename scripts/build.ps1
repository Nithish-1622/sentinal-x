$ErrorActionPreference = "Stop"
Set-Location "K:\sentinal-x"
& mvn -f services/java/pom.xml package -DskipTests
& cargo build --workspace --locked
Push-Location frontend
npm ci
npm run build
Pop-Location
Push-Location services/ai-service
uv sync --locked
Pop-Location
