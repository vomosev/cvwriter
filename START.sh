#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
RUN_DIR="${ROOT_DIR}/run"
LOG_DIR="${ROOT_DIR}/logs"
PID_FILE="${RUN_DIR}/cvwriter-api.pid"
LOG_FILE="${LOG_DIR}/cvwriter-api.log"

cd "${ROOT_DIR}"
umask 027

export NODE_ENV="production"

if [[ -f "${ROOT_DIR}/.env.production" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "${ROOT_DIR}/.env.production"
  set +a
elif [[ -f "${ROOT_DIR}/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "${ROOT_DIR}/.env"
  set +a
fi

mkdir -p "${RUN_DIR}" "${LOG_DIR}"

if [[ -f "${PID_FILE}" ]]; then
  EXISTING_PID="$(cat "${PID_FILE}")"
  if [[ "${EXISTING_PID}" =~ ^[0-9]+$ ]] && kill -0 "${EXISTING_PID}" 2>/dev/null; then
    printf 'CV Writer API is already running with PID %s.\n' "${EXISTING_PID}"
    exit 0
  fi
  rm -f "${PID_FILE}"
fi

nohup node "${ROOT_DIR}/server/index.js" >>"${LOG_FILE}" 2>&1 &
API_PID=$!
printf '%s\n' "${API_PID}" >"${PID_FILE}"

sleep 1

if ! kill -0 "${API_PID}" 2>/dev/null; then
  wait "${API_PID}" || true
  rm -f "${PID_FILE}"
  printf 'CV Writer API failed to start. Check %s for details.\n' "${LOG_FILE}" >&2
  exit 1
fi

printf 'CV Writer API started with PID %s. Logs: %s\n' "${API_PID}" "${LOG_FILE}"