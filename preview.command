#!/bin/bash
# Open an existing preview or start a new one from an already built checkout.
set -euo pipefail
cd "$(dirname "$0")"
export PATH="/opt/homebrew/opt/openjdk@17/bin:/usr/local/opt/openjdk@17/bin:$PATH:/opt/homebrew/bin:/usr/local/bin"
port=${SHIMMER_PREVIEW_PORT:-4173}
if [[ ! "$port" =~ ^[1-9][0-9]{3,4}$ ]] || (( port < 1024 || port > 65535 )); then
  echo '预览端口应在 1024 至 65535 之间。' >&2
  exit 1
fi
address="http://127.0.0.1:$port/"
if curl --silent --head --max-time 2 --noproxy '*' "$address" | grep -Eiq '^X-Shimmer-Preview: local[[:space:]]*$'; then
  echo "闪闪小站正在本机运行  $address"
  if [[ ${1:-} != --no-open ]]; then open "$address"; fi
  exit 0
fi
if [[ ! -f front/dist/index.html || ! -f backen/target/backen-0.0.1-SNAPSHOT.jar || ! -d front/node_modules/vite ]]; then
  echo '还缺少本地构建。请按 README.zh-CN.md 的「本地隔离预览」准备前后端。' >&2
  exit 1
fi
if [[ ${1:-} == --no-open ]]; then
  exec node front/scripts/preview-local.mjs
fi
exec node front/scripts/preview-local.mjs --open
