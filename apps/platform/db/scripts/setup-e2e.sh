#!/usr/bin/env bash
set -euo pipefail

# Rebuilds the e2e suite's databases: a template migrated and seeded from this
# checkout, and one copy of it per worker slot.
# usage: setup-e2e.sh <template database> <slot database>...

source "$(dirname -- "$0")/common.sh"

SUITE_DATABASE_PATTERN='^[a-z0-9_]+_e2e_(template|[0-9]+)$'

fail() {
  local step="$1"
  local database="$2"

  echo "setup-e2e: ${step} failed for ${database}." >&2
  exit 1
}

run_step() {
  local step="$1"
  local database="$2"
  shift 2

  "$@" >/dev/null || fail "${step}" "${database}"
}

run_admin_sql() {
  docker exec -e PGPASSWORD="${POSTGRES_PASSWORD}" "${LOCAL_POSTGRES_CONTAINER_NAME}" \
    psql \
      --host 127.0.0.1 \
      --username "${POSTGRES_USER}" \
      --dbname "${POSTGRES_DB}" \
      --set ON_ERROR_STOP=1 \
      --quiet \
      --command "$1"
}

require_suite_database_name() {
  local database="$1"

  if [[ ! "${database}" =~ ${SUITE_DATABASE_PATTERN} || "${database}" == "${POSTGRES_DB}" ]]; then
    echo "setup-e2e: refusing ${database}: not an e2e suite database name." >&2
    exit 1
  fi
}

require_running_local_postgres() {
  local running=""

  running="$(docker inspect --format '{{.State.Running}}' "${LOCAL_POSTGRES_CONTAINER_NAME}" 2>/dev/null || true)"

  if [[ "${running}" != "true" ]]; then
    echo "setup-e2e: Postgres is not reachable: the container ${LOCAL_POSTGRES_CONTAINER_NAME} is not running. Start it with pnpm docker:local:up." >&2
    exit 1
  fi
}

apply_bootstrap_to() {
  docker exec -e POSTGRES_DB="$1" "${LOCAL_POSTGRES_CONTAINER_NAME}" /docker-entrypoint-initdb.d/01-bootstrap.sh
}

migrate_and_seed() {
  DATABASE_MIGRATION_URL="$(printf 'postgresql://%s:%s@127.0.0.1:%s/%s' \
    "${APP_DB_MIGRATION_USER}" \
    "${APP_DB_MIGRATION_PASSWORD}" \
    "${LOCAL_POSTGRES_PORT}" \
    "$1")" pnpm --dir "${ROOT_DIR}" db:migrate
}

if (( $# < 2 )); then
  echo "usage: setup-e2e.sh <template database> <slot database>..." >&2
  exit 1
fi

template="$1"
shift
slots=("$@")

load_local_postgres_environment

for database in "${template}" "${slots[@]}"; do
  require_suite_database_name "${database}"
done

require_running_local_postgres
wait_for_local_postgres

for database in "${slots[@]}" "${template}"; do
  run_step "dropping the database" "${database}" \
    run_admin_sql "DROP DATABASE IF EXISTS \"${database}\" WITH (FORCE)"
done

run_step "creating the database" "${template}" \
  run_admin_sql "CREATE DATABASE \"${template}\""
run_step "applying the bootstrap" "${template}" apply_bootstrap_to "${template}"
run_step "migrating and seeding" "${template}" migrate_and_seed "${template}"

for database in "${slots[@]}"; do
  run_step "copying the template" "${database}" \
    run_admin_sql "CREATE DATABASE \"${database}\" TEMPLATE \"${template}\""
done
