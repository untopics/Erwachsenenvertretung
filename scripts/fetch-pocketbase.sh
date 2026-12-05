#!/usr/bin/env bash
# Download the pinned PocketBase binary into the repository root.
# Usage: scripts/fetch-pocketbase.sh [linux|darwin|windows] [amd64|arm64]
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
version="$(tr -d '[:space:]' < "$root/.pocketbase-version")"

os="${1:-$(uname -s | tr '[:upper:]' '[:lower:]')}"
arch="${2:-$(uname -m)}"
case "$arch" in
  x86_64) arch=amd64 ;;
  aarch64) arch=arm64 ;;
esac

zip="pocketbase_${version}_${os}_${arch}.zip"
url="https://github.com/pocketbase/pocketbase/releases/download/v${version}/${zip}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

echo "Downloading PocketBase ${version} (${os}/${arch})"
curl -fsSL -o "$tmp/$zip" "$url"
curl -fsSL -o "$tmp/checksums.txt" \
  "https://github.com/pocketbase/pocketbase/releases/download/v${version}/checksums.txt"
(cd "$tmp" && grep " ${zip}\$" checksums.txt | sha256sum -c -)
unzip -o -q "$tmp/$zip" -d "$tmp/pb"
bin=pocketbase
[ "$os" = windows ] && bin=pocketbase.exe
install -m 0755 "$tmp/pb/$bin" "$root/$bin"
"$root/$bin" --version || true
