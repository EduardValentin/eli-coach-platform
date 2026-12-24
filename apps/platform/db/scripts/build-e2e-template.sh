#!/usr/bin/env bash
set -euo pipefail

# Creates one e2e template database, bootstrapped, migrated and seeded from this
# checkout. The caller renames it once it is complete.
# usage: build-e2e-template.sh <database>

source "$(dirname -- "$0")/common.sh"

BUILDING_DATABASE_PATTERN='^[a-z0-9_]+_e2e_building_[a-z0-9]+$'

run_step() {
  local step="$1"
  shift

  if ! "$@" >/dev/null; then
    echo "build-e2e-template: ${step} failed for ${database}." >&2
    exit 1
  fi
}

run_admin_sql() {
  local commands=()
  local statement=""

  for statement in "$@"; do
    commands+=(--command "${statement}")
  done

  docker exec -e PGPASSWORD="${POSTGRES_PASSWORD}" "${LOCAL_POSTGRES_CONTAINER_NAME}" \
    psql \
      --host 127.0.0.1 \
      --username "${POSTGRES_USER}" \
      --dbname postgres \
      --set ON_ERROR_STOP=1 \
      --quiet \
      "${commands[@]}"
}

require_building_database_name() {
  if [[ ! "${database}" =~ ${BUILDING_DATABASE_PATTERN} || "${database}" == "${POSTGRES_DB}" ]]; then
    echo "build-e2e-template: refusing ${database}: not the name of an e2e template under construction." >&2
    exit 1
  fi
}

require_running_local_postgres() {
  local running=""

  running="$(docker inspect --format '{{.State.Running}}' "${LOCAL_POSTGRES_CONTAINER_NAME}" 2>/dev/null || true)"

  if [[ "${running}" != "true" ]]; then
    echo "build-e2e-template: Postgres is not reachable: the container ${LOCAL_POSTGRES_CONTAINER_NAME} is not running. Start it with pnpm docker:local:up." >&2
    exit 1
  fi
}

# Another run drops a building database that carries no recent timestamp, so the
# database gets one as soon as it exists.
create_stamped_database() {
  run_admin_sql \
    "CREATE DATABASE \"${database}\"" \
    "COMMENT ON DATABASE \"${database}\" IS '$(date -u +%Y-%m-%dT%H:%M:%SZ)'"
}

# The container mounts the bootstrap files of the checkout that created it,
# which may be another branch or a removed worktree.
copy_bootstrap_script() {
  docker cp -q "${ROOT_DIR}/apps/platform/db/scripts/docker-init-bootstrap.sh" \
    "${LOCAL_POSTGRES_CONTAINER_NAME}:/tmp/${database}-bootstrap.sh"
}

copy_bootstrap_sql() {
  docker cp -q "${ROOT_DIR}/apps/platform/db/sql/bootstrap.sql" \
    "${LOCAL_POSTGRES_CONTAINER_NAME}:/tmp/${database}-bootstrap.sql"
}

apply_bootstrap() {
  docker exec \
    -e POSTGRES_DB="${database}" \
    -e BOOTSTRAP_SQL_PATH="/tmp/${database}-bootstrap.sql" \
    "${LOCAL_POSTGRES_CONTAINER_NAME}" \
    bash "/tmp/${database}-bootstrap.sh"
}

migrate_and_seed() {
  DATABASE_MIGRATION_URL="$(printf 'postgresql://%s:%s@127.0.0.1:%s/%s' \
    "${APP_DB_MIGRATION_USER}" \
    "${APP_DB_MIGRATION_PASSWORD}" \
    "${LOCAL_POSTGRES_PORT}" \
    "${database}")" pnpm --dir "${ROOT_DIR}" db:migrate
}

if (( $# != 1 )); then
  echo "usage: build-e2e-template.sh <database>" >&2
  exit 1
fi

database="$1"

load_local_postgres_environment
require_building_database_name
require_running_local_postgres
wait_for_local_postgres

run_step "dropping the database" \
  run_admin_sql "DROP DATABASE IF EXISTS \"${database}\" WITH (FORCE)"
run_step "creating the database" create_stamped_database
run_step "copying the bootstrap script" copy_bootstrap_script
run_step "copying the bootstrap SQL" copy_bootstrap_sql
run_step "applying the bootstrap" apply_bootstrap
run_step "migrating and seeding" migrate_and_seed
