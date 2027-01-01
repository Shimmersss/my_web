#!/bin/bash
set -euo pipefail
if [[ "$0" == */* ]]; then cd -- "${0%/*}"; fi
exec ./preview.sh --library --with-admin "$@"
