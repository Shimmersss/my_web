#!/bin/bash
# Start the local-only, persistent edition. Use --no-open for a headless launch.
set -euo pipefail
cd "$(dirname "$0")"
exec ./preview.command --library --with-admin "$@"
