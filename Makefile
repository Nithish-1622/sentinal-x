.PHONY: doctor bootstrap build up migrate seed test test-e2e demo benchmark verify backup restore backup-restore-check down

ifeq ($(OS),Windows_NT)
POWERSHELL ?= powershell
else
POWERSHELL ?= pwsh
endif

doctor:
	@$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/doctor.ps1

bootstrap:
	@$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/bootstrap.ps1

build:
	@$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/build.ps1

up:
	docker compose up -d postgres
	docker compose exec -T postgres sh /docker-entrypoint-initdb.d/10-provision-service-databases.sh
	docker compose up --build -d

migrate:
	docker compose run --rm workspace-service java -jar /app/app.jar --spring.flyway.enabled=true

seed:
	docker compose run --rm workspace-service java -jar /app/app.jar --sentinel.seed=true

test:
	@$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/test.ps1

test-e2e:
	cd frontend && npm run test:e2e

demo:
	@$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/demo.ps1

benchmark:
	@$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/benchmark.ps1

verify:
	@$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/verify.ps1

backup:
	@$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/backup.ps1

restore:
ifeq ($(strip $(BACKUP_DIRECTORY)),)
	@echo "Set BACKUP_DIRECTORY to an existing backup folder."
	@exit 2
else
	@$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/restore.ps1 -BackupDirectory "$(BACKUP_DIRECTORY)"
endif

backup-restore-check:
	@$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/backup-restore-check.ps1

down:
	docker compose down
