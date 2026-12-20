#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../../.." && pwd)
LOCAL_POSTGRES_CONTAINER_NAME="${LOCAL_POSTGRES_CONTAINER_NAME:-eli-coach-platform-local-postgres}"
LOCAL_POSTGRES_ENV_FILE="${LOCAL_POSTGRES_ENV_FILE:-${ROOT_DIR}/.env.postgres}"
LOCAL_POSTGRES_PORT="${LOCAL_POSTGRES_PORT:-55437}"

require_file() {
  local file_path="$1"

  if [[ ! -f "${file_path}" ]]; then
    echo "missing required file: ${file_path}" >&2
    exit 1
  fi
}

load_local_postgres_environment() {
  require_file "${LOCAL_POSTGRES_ENV_FILE}"

  set -a
  # shellcheck disable=SC1090
  source "${LOCAL_POSTGRES_ENV_FILE}"
  set +a
}

wait_for_local_postgres() {
  local deadline=0

  deadline=$((SECONDS + 60))
  until docker exec "${LOCAL_POSTGRES_CONTAINER_NAME}" pg_isready -h 127.0.0.1 -p 5432 -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" >/dev/null 2>&1; do
    if (( SECONDS >= deadline )); then
      docker logs --tail=200 "${LOCAL_POSTGRES_CONTAINER_NAME}" >&2 || true
      echo "timed out waiting for local postgres" >&2
      exit 1
    fi

    sleep 2
  done
}
