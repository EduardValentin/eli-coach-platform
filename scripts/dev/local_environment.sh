#!/usr/bin/env bash
set -euo pipefail

# usage: local_environment.sh up|seed|down [name]
# Without a name this is the checkout's everyday environment on port 3000. A
# named environment has its own database, storage folders and port, so several
# run side by side.

source "$(dirname -- "${BASH_SOURCE[0]}")/../../apps/platform/db/scripts/common.sh"

COMMAND="${1:-}"
if [[ $# -gt 0 ]]; then shift; fi
ENVIRONMENT=default
if [[ "${1:-}" != -* && $# -gt 0 ]]; then
  ENVIRONMENT="$1"
  shift
fi
if [[ "$COMMAND" == seed && ( $# == 0 || "$*" == *--help* ) ]]; then
  cat <<'HELP'
Usage: pnpm dev:seed [name] --coach | --client <state> [--program draft|published]

Start with pnpm dev [name]. Each seed reuses the coach and saves a fresh
coach session. Each --client adds a client with a separate Playwright session.
Available client states:
onboarding, awaiting-review, in-review, needs-details, approved, active.
Use approved for a draft or published program. Active includes publication.
Sign in with a printed test email and code 424242.
pnpm dev:down [name] removes the test users, sessions and database.
HELP
  exit 0
fi
FIRST_NAMED_PORT=3001

if [[ ( "$COMMAND" != seed && $# -ne 0 ) || ! "$COMMAND" =~ ^(up|seed|down)$ || ! "$ENVIRONMENT" =~ ^[a-z][a-z0-9-]{0,23}$ ]]; then
  echo "usage: pnpm dev [name] | pnpm dev:seed [name] --help | pnpm dev:down [name]   (name: up to 24 lowercase letters, digits and dashes)" >&2
  exit 1
fi

env_value() {
  awk -v key="$1" '
    index($0, key "=") == 1 {
      value = substr($0, length(key) + 2)
      gsub(/^["\047]|["\047]$/, "", value)
    }
    END { print value }
  ' "$ROOT_DIR/.env"
}

run_admin_sql() {
  docker exec -e PGPASSWORD="$POSTGRES_PASSWORD" "$LOCAL_POSTGRES_CONTAINER_NAME" \
    psql --host 127.0.0.1 --username "$POSTGRES_USER" --dbname postgres \
      --set ON_ERROR_STOP=1 --quiet --tuples-only --no-align --command "$1"
}

# A recorded process id counts only while this script still runs under it.
is_running_environment() {
  [[ -n "$1" ]] && ps -o command= -p "$1" 2>/dev/null | grep -q "local_environment.sh up"
}

recorded() {
  cat "$1" 2>/dev/null || true
}

running_process_id() {
  local process_id=""

  process_id=$(recorded "$STATE_DIR/pid")

  if is_running_environment "$process_id"; then
    echo "$process_id"
  fi
}

port_is_taken() {
  local state=""

  if lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1; then
    return 0
  fi

  for state in "$STATE_ROOT"/*/; do
    if [[ "$(recorded "$state/port")" == "$1" ]] && is_running_environment "$(recorded "$state/pid")"; then
      return 0
    fi
  done

  return 1
}

claim_port() {
  local port="$FIRST_NAMED_PORT"

  if [[ "$ENVIRONMENT" == "default" ]]; then
    port=3000

    if port_is_taken "$port"; then
      echo "Port 3000 is in use. Stop what holds it, or start a named environment with 'pnpm dev <name>'." >&2
      exit 1
    fi
  else
    while port_is_taken "$port"; do
      port=$((port + 1))
    done
  fi

  echo "$port" >"$STATE_DIR/port"
  echo "$$" >"$STATE_DIR/pid"
}

# Environments of every checkout share one Postgres container and one range of
# ports, so they set up one at a time.
wait_for_setup_turn() {
  local owner=""

  until mkdir "$SETUP_LOCK" 2>/dev/null; do
    owner=$(recorded "$SETUP_LOCK/pid")

    if [[ -n "$owner" ]] && ! kill -0 "$owner" 2>/dev/null; then
      rm -rf "${SETUP_LOCK:?}"
    else
      sleep 0.5
    fi
  done

  echo "$$" >"$SETUP_LOCK/pid"
  trap 'rm -rf "${SETUP_LOCK:?}"' EXIT
}

end_setup_turn() {
  rm -rf "${SETUP_LOCK:?}"
  trap - EXIT
}

postgres_is_running() {
  [[ "$(docker inspect --format '{{.State.Running}}' "$LOCAL_POSTGRES_CONTAINER_NAME" 2>/dev/null || true)" == "true" ]]
}

start_postgres() {
  if ! postgres_is_running; then
    LOCAL_POSTGRES_PORT="$LOCAL_POSTGRES_PORT" pnpm --dir "$ROOT_DIR" docker:local:up >/dev/null
  fi

  wait_for_local_postgres
}

prepare_database() {
  if [[ -z "$(run_admin_sql "SELECT 1 FROM pg_database WHERE datname = '$DATABASE'")" ]]; then
    run_admin_sql "CREATE DATABASE \"$DATABASE\""
  fi

  # The container mounts the bootstrap files of the checkout that created it,
  # which may be another branch or a removed worktree.
  docker cp -q "$ROOT_DIR/apps/platform/db/scripts/docker-init-bootstrap.sh" "$LOCAL_POSTGRES_CONTAINER_NAME:/tmp/$DATABASE-bootstrap.sh"
  docker cp -q "$ROOT_DIR/apps/platform/db/sql/bootstrap.sql" "$LOCAL_POSTGRES_CONTAINER_NAME:/tmp/$DATABASE-bootstrap.sql"
  docker exec -e POSTGRES_DB="$DATABASE" -e BOOTSTRAP_SQL_PATH="/tmp/$DATABASE-bootstrap.sql" "$LOCAL_POSTGRES_CONTAINER_NAME" \
    bash "/tmp/$DATABASE-bootstrap.sh" >/dev/null

  if ! DATABASE_MIGRATION_URL="postgresql://${APP_DB_MIGRATION_USER}:${APP_DB_MIGRATION_PASSWORD}@127.0.0.1:${LOCAL_POSTGRES_PORT}/${DATABASE}" \
    pnpm --dir "$ROOT_DIR" db:migrate >"$STATE_DIR/migrate.log" 2>&1; then
    tail -n 20 "$STATE_DIR/migrate.log" >&2
    echo "The database $DATABASE does not match this checkout's migrations. Drop it with '$DOWN_COMMAND' and start again." >&2
    exit 1
  fi
}

use_own_storage_folders() {
  local variable_name=""

  for variable_name in STORE_ASSET_ROOT ASSET_ROOT CLIENT_MEDIA_ROOT CLIENT_RESOURCE_ROOT EXERCISE_VIDEO_ROOT RECIPE_PHOTO_ROOT; do
    mkdir -p "$STORAGE_DIR/$variable_name"
    export "$variable_name=$STORAGE_DIR/$variable_name"
  done
}

stripe_relay_is_usable() {
  local relay_secret=""

  if ! command -v stripe >/dev/null 2>&1; then
    echo "Stripe webhooks are not relayed: the Stripe CLI is not installed ('brew install stripe/stripe-cli/stripe', then 'stripe login')." >&2
    return 1
  fi

  relay_secret=$(stripe listen --api-key "$STRIPE_SECRET_KEY" --print-secret 2>/dev/null || true)

  if [[ -z "$relay_secret" || "$relay_secret" != "$(env_value STRIPE_WEBHOOK_SIGNING_SECRET)" ]]; then
    echo "Stripe webhooks are not relayed: STRIPE_WEBHOOK_SIGNING_SECRET in .env is not the output of 'stripe listen --api-key <key> --print-secret'." >&2
    return 1
  fi
}

PIDS=()

stop_services() {
  local process_id=""

  for process_id in ${PIDS[@]+"${PIDS[@]}"}; do
    kill "$process_id" >/dev/null 2>&1 || true
  done

  wait || true

  if [[ "$(recorded "$STATE_DIR/pid")" == "$$" ]]; then
    rm -f "$STATE_DIR/pid" "$STATE_DIR/port"
  fi
}

start_service() {
  local name="$1"
  shift

  (
    cd "$ROOT_DIR"
    exec "$@"
  ) > >(
    while IFS= read -r line; do
      printf '[%s] %s\n' "$name" "$line"
    done
  ) 2>&1 &

  PIDS+=("$!")
}

up() {
  local port=""
  local stripe_relay="skipped"

  pnpm --dir "$ROOT_DIR" local:prepare >/dev/null
  mkdir -p "$STATE_DIR"

  STRIPE_SECRET_KEY=$(env_value STRIPE_SECRET_KEY)

  if [[ "$(env_value PAYMENTS_PROVIDER)" == "stripe" ]] && stripe_relay_is_usable; then
    stripe_relay="relayed to /api/stripe/webhooks"
  fi

  wait_for_setup_turn

  if [[ -n "$(running_process_id)" ]]; then
    echo "Local environment '$ENVIRONMENT' is already running: http://localhost:$(recorded "$STATE_DIR/port")"
    exit 0
  fi

  start_postgres
  prepare_database
  claim_port
  end_setup_turn
  port=$(recorded "$STATE_DIR/port")

  if [[ "$ENVIRONMENT" != "default" ]]; then
    use_own_storage_folders
  fi

  trap stop_services EXIT
  trap 'exit 130' INT TERM

  start_service platform env \
    APP_PORT="$port" \
    PUBLIC_APP_URL="http://localhost:$port" \
    DATABASE_NAME="$DATABASE" \
    DATABASE_PORT="$LOCAL_POSTGRES_PORT" \
    pnpm --filter @eli-coach-platform/platform dev

  if [[ "$stripe_relay" != "skipped" ]]; then
    start_service stripe stripe listen --api-key "$STRIPE_SECRET_KEY" --forward-to "localhost:$port/api/stripe/webhooks"
  fi

  cat <<MESSAGE
Local environment '$ENVIRONMENT' is starting.

- platform: http://localhost:$port
- client portal: http://localhost:$port/client
- coach portal: http://localhost:$port/coach
- database: $DATABASE on 127.0.0.1:$LOCAL_POSTGRES_PORT
- stripe webhooks: $stripe_relay

Press Ctrl+C to stop it. '$DOWN_COMMAND' also drops its database.
MESSAGE

  wait "${PIDS[0]}"
}

seed_tool() {
  (
    cd "$ROOT_DIR/apps/platform"
    umask 077
    DATABASE_HOST=127.0.0.1 DATABASE_PORT="$LOCAL_POSTGRES_PORT" DATABASE_NAME="$DATABASE" \
      node --env-file=../../.env --import tsx tooling/dev-seed.ts "$STATE_DIR" "$@"
  )
}

seed() {
  if [[ -z "$(running_process_id)" ]]; then
    echo "Start this environment first with ${DOWN_COMMAND/dev:down/dev}" >&2
    exit 1
  fi
  if [[ ! "$(recorded "$STATE_DIR/port")" =~ ^[0-9]+$ ]]; then
    echo "Wait for the environment to print its URL." >&2
    exit 1
  fi
  seed_tool create "$(recorded "$STATE_DIR/port")" "$@"
}

down() {
  local process_id=""
  local checks_left=50

  if [[ -f "$STATE_DIR/seed-users" ]]; then
    seed_tool cleanup
  fi
  process_id=$(running_process_id)

  if [[ -n "$process_id" ]]; then
    kill "$process_id"

    while kill -0 "$process_id" 2>/dev/null && (( checks_left > 0 )); do
      sleep 0.2
      checks_left=$((checks_left - 1))
    done
  fi

  if postgres_is_running; then
    run_admin_sql "DROP DATABASE IF EXISTS \"$DATABASE\" WITH (FORCE)"
  fi

  rm -rf "${STATE_DIR:?}"

  if [[ "$ENVIRONMENT" != "default" ]]; then
    rm -rf "${STORAGE_DIR:?}"
  fi

  echo "Local environment '$ENVIRONMENT' is stopped and its database $DATABASE is dropped."
}

load_local_postgres_environment

GIT_DIR_OF_CHECKOUT=$(git -C "$ROOT_DIR" rev-parse --path-format=absolute --git-dir)
GIT_DIR_OF_REPOSITORY=$(git -C "$ROOT_DIR" rev-parse --path-format=absolute --git-common-dir)
DATABASE="$POSTGRES_DB"
DOWN_COMMAND="pnpm dev:down"

if [[ "$ENVIRONMENT" != "default" ]]; then
  DOWN_COMMAND+=" $ENVIRONMENT"
fi

# Only the main checkout's everyday environment keeps the plain database name.
# Every other one is named after its environment and its checkout, so a linked
# worktree, which is on another branch, never shares a database.
if [[ "$ENVIRONMENT" != "default" || "$GIT_DIR_OF_CHECKOUT" != "$GIT_DIR_OF_REPOSITORY" ]]; then
  DATABASE+="_dev_${ENVIRONMENT//-/_}_$(printf '%s' "$ROOT_DIR" | shasum | cut -c1-8)"
fi

if (( ${#DATABASE} > 63 )); then
  echo "The database name $DATABASE is longer than Postgres allows; use a shorter environment name." >&2
  exit 1
fi

STATE_ROOT="$GIT_DIR_OF_REPOSITORY/local-environments"
STATE_DIR="$STATE_ROOT/$DATABASE"
SETUP_LOCK="$STATE_ROOT/.setup-lock"
STORAGE_DIR="$ROOT_DIR/local/environments/$ENVIRONMENT"

if [[ "$COMMAND" == seed || "$COMMAND" == down ]]; then
  mkdir -p "$STATE_ROOT"
  SETUP_LOCK="$STATE_ROOT/.$DATABASE-seed-lock"
  wait_for_setup_turn
fi

"$COMMAND" "$@"
