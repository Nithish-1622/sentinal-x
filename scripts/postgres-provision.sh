#!/bin/sh
set -eu

: "${WORKSPACE_DB:?WORKSPACE_DB must be set}"
: "${WORKSPACE_DB_USER:?WORKSPACE_DB_USER must be set}"
: "${WORKSPACE_DB_PASSWORD:?WORKSPACE_DB_PASSWORD must be set}"
: "${REASONING_DB:?REASONING_DB must be set}"
: "${REASONING_DB_USER:?REASONING_DB_USER must be set}"
: "${REASONING_DB_PASSWORD:?REASONING_DB_PASSWORD must be set}"

psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --set ON_ERROR_STOP=1 \
  --set workspace_db="$WORKSPACE_DB" \
  --set workspace_user="$WORKSPACE_DB_USER" \
  --set workspace_password="$WORKSPACE_DB_PASSWORD" \
  --set reasoning_db="$REASONING_DB" \
  --set reasoning_user="$REASONING_DB_USER" \
  --set reasoning_password="$REASONING_DB_PASSWORD" <<'SQL'
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'workspace_user', :'workspace_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'workspace_user') \gexec
SELECT format('ALTER ROLE %I WITH LOGIN PASSWORD %L', :'workspace_user', :'workspace_password') \gexec
SELECT format('CREATE DATABASE %I OWNER %I', :'workspace_db', :'workspace_user')
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'workspace_db') \gexec
SELECT format('ALTER DATABASE %I OWNER TO %I', :'workspace_db', :'workspace_user') \gexec

SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'reasoning_user', :'reasoning_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'reasoning_user') \gexec
SELECT format('ALTER ROLE %I WITH LOGIN PASSWORD %L', :'reasoning_user', :'reasoning_password') \gexec
SELECT format('CREATE DATABASE %I OWNER %I', :'reasoning_db', :'reasoning_user')
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'reasoning_db') \gexec
SELECT format('ALTER DATABASE %I OWNER TO %I', :'reasoning_db', :'reasoning_user') \gexec
SQL
