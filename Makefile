.PHONY: doctor bootstrap build up migrate seed test test-e2e demo benchmark verify down

doctor:
	@pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/doctor.ps1

bootstrap:
	@pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/bootstrap.ps1

build:
	@pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/build.ps1

up:
	docker compose up --build -d

migrate:
	docker compose run --rm workspace-service java -jar /app/app.jar --spring.flyway.enabled=true

seed:
	docker compose run --rm workspace-service java -jar /app/app.jar --sentinel.seed=true

test:
	@pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/test.ps1

test-e2e:
	cd frontend && npm run test:e2e

demo:
	@pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/demo.ps1

benchmark:
	@pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/benchmark.ps1

verify:
	@pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/verify.ps1

down:
	docker compose down
