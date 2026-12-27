#!/bin/bash
# Open an existing preview or start a new one from an already built checkout.
set -euo pipefail
cd "$(dirname "$0")"
export PATH="/opt/homebrew/opt/openjdk@17/bin:/usr/local/opt/openjdk@17/bin:$PATH:/opt/homebrew/bin:/usr/local/bin"
default_port=4173
route=/
marker="X-Shimmer-Profile: temporary"
if [[ ${1:-} == --library ]]; then
  default_port=4175
  route=/moonlit-collection
  profile=${SHIMMER_LIBRARY_PROFILE:-cinema-local}
  if [[ ! $profile =~ ^cinema-[a-z0-9-]{1,32}$ ]]; then
    echo '本地资料库名称不符合要求。' >&2
    exit 1
  fi
  marker="X-Shimmer-Profile: $profile"
fi
port=${SHIMMER_PREVIEW_PORT:-$default_port}
if [[ ! "$port" =~ ^[1-9][0-9]{3,4}$ ]] || (( port < 1024 || port > 65535 )); then
  echo '预览端口应在 1024 至 65535 之间。' >&2
  exit 1
fi
address="http://127.0.0.1:$port/"
headers=$(curl --silent --head --max-time 2 --noproxy '*' "$address" || true)
if grep -Eiq "^${marker}[[:space:]]*$" <<< "$headers"; then
  if [[ " $* " == *" --desktop-catalogue "* ]] && ! grep -Eiq "^X-Shimmer-Desktop: enabled[[:space:]]*$" <<< "$headers"; then
    echo '当前预览未开启本机片单，请在原终端停止预览后用新参数启动。' >&2
    exit 1
  fi
  echo "闪闪小站正在本机运行  $address"
  if [[ " $* " != *" --no-open "* ]]; then open "${address%/}$route"; fi
  exit 0
fi
if [[ ! -f front/dist/index.html || ! -f backen/target/backen-0.0.1-SNAPSHOT.jar || ! -d front/node_modules/vite ]]; then
  echo '还缺少本地构建。请按 README.zh-CN.md 的「本地隔离预览」准备前后端。' >&2
  exit 1
fi
if [[ " $* " != *" --no-open "* ]]; then set -- "$@" --open; fi
exec node front/scripts/preview-local.mjs "$@"
