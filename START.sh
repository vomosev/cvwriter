#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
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

# Keep the API in the foreground so PM2/systemd/Docker owns the actual Node
# process and can stop it before starting a replacement. Detaching with nohup
# leaves an unmanaged listener behind, causing the managed process to restart
# continuously with EADDRINUSE.
exec node "${ROOT_DIR}/server/index.js"
