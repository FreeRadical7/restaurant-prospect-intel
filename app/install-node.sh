#!/bin/bash
# Downloads Node.js (the current LTS line) into the given folder for the app's own use: no admin rights, nothing added to the system.
# The Mac launcher runs this when the computer has no Node.js 20 or newer. The download is checked against nodejs.org's SHA-256 list.
set -euo pipefail
dest="$1"
base="https://nodejs.org/dist/latest-v24.x"
case "$(uname -m)" in arm64|aarch64) arch=arm64 ;; *) arch=x64 ;; esac

# Retry, and give up on a stalled download instead of waiting forever.
fetch() { curl -fL --retry 3 --connect-timeout 20 --speed-limit 2048 --speed-time 30 "$@"; }
sums="$(fetch -sS "$base/SHASUMS256.txt")"
line="$(printf '%s\n' "$sums" | grep -E "  node-v[0-9.]+-darwin-$arch\.tar\.gz$" | head -n 1)"
[ -n "$line" ] || { echo "Couldn't find a Node.js download for macOS $arch." >&2; exit 1; }
file="${line##* }"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
fetch --progress-bar -o "$tmp/$file" "$base/$file"
if command -v shasum >/dev/null 2>&1; then check=(shasum -a 256 -c -); else check=(sha256sum -c -); fi
(cd "$tmp" && printf '%s\n' "$line" | "${check[@]}" >/dev/null) || { echo "The Node.js download didn't match its checksum, so it wasn't used." >&2; exit 1; }

# Extract first, then move into place, so a failed run never leaves a half-installed copy behind.
mkdir -p "$tmp/node" "$(dirname "$dest")"
tar -xzf "$tmp/$file" -C "$tmp/node" --strip-components 1
rm -rf "$dest"
mv "$tmp/node" "$dest"
echo "Installed ${file%.tar.gz} for Restaurant Prospect Intel."
