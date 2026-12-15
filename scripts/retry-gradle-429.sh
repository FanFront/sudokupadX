#!/usr/bin/env bash
# Preserve the real build exit code and stream Gradle diagnostics to Actions.
set -euo pipefail
log=$(mktemp)
trap 'rm -f "$log"' EXIT

for delay in 60 120 240 0; do
  if "$@" 2>&1 | tee "$log"; then
    exit 0
  else
    status=$?
  fi
  # Gradle disables a repository after a failed request. Start a fresh
  # invocation, retaining artifacts already downloaded in GRADLE_USER_HOME.
  if (( delay == 0 )) || ! grep -Eq 'Received status code 429 from server' "$log"; then
    exit "$status"
  fi
  echo "::warning::Gradle dependency download rate limited (HTTP 429). Retrying in ${delay}s."
  sleep "$delay"
done
