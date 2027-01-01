#!/bin/bash
# Run after the source build, with a fresh destination outside the checkout.
set -euo pipefail
cd -- "$(dirname -- "$0")/../.."
if [[ $(uname -sm) != 'Linux x86_64' || -z ${1:-} ]]; then
  echo 'Run on Ubuntu x64 and supply an output directory.' >&2
  exit 1
fi
destination=$(realpath -e -- "$1")
name=Shimmer-Ubuntu-x64
archive="$destination/$name.tar.gz"
unpacked="$destination/闪闪小站 Ubuntu"
for entry in "$destination/$name" "$archive" "$unpacked"; do
  if [[ -e $entry || -L $entry ]]; then
    echo "Use a fresh output directory, path already exists: $entry" >&2
    exit 1
  fi
done
node tools/ci/package-preview.mjs "$destination/$name"
tar --sort=name --owner=0 --group=0 --numeric-owner --hard-dereference -czf "$archive" -C "$destination" "$name"
mkdir -- "$unpacked"
tar --no-same-owner -xzf "$archive" -C "$unpacked"
node tools/ci/package-preview.mjs "$unpacked/$name" --verify
(cd -- "$unpacked/$name" && sha256sum --check --strict --quiet SHA256SUMS.txt)
(cd -- "$destination" && sha256sum "$name.tar.gz")
