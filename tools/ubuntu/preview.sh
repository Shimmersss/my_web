#!/bin/bash
set -euo pipefail
if [[ "$0" == */* ]]; then cd -- "${0%/*}"; fi
if [[ ! -x ./runtime/node/node || ! -x ./runtime/java/bin/java ||
      ! -f ./front/dist/index.html || ! -f ./backen/target/backen-0.0.1-SNAPSHOT.jar ]]; then
  echo '请完整解压 Ubuntu x64 预览包到本地磁盘，并保留文件执行权限。' >&2
  exit 1
fi
export SHIMMER_XDG_PREVIEW=1
exec ./runtime/node/node front/scripts/preview-local.mjs --open --reuse "$@"
