#!/bin/bash
# Double-click to start Restaurant Prospect Intel on a Mac. Opens it in Chrome; close the Chrome window to quit.
# Uses this Mac's Node.js if it's version 20 or newer; otherwise downloads the app's own copy (no admin rights needed).
cd "$(dirname "$0")" || exit 1
# Finder starts this without your shell profile, so add the usual places Node.js is installed.
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh"
NODE_DIR="$HOME/Library/Application Support/Restaurant Prospect Intel/node"

if ! { command -v node >/dev/null 2>&1 && node -e "process.exit(parseInt(process.versions.node) < 20 ? 1 : 0)"; }; then
  if [ ! -x "$NODE_DIR/bin/node" ]; then
    echo "Node.js isn't installed, so downloading the app's own copy (one time, about 50 MB)..."
    if ! bash app/install-node.sh "$NODE_DIR"; then
      echo "Couldn't download Node.js. Check your internet connection and try again."
      read -r -p "Press Return to close."
      exit 1
    fi
  fi
  export PATH="$NODE_DIR/bin:$PATH"
fi

node app/start.mjs || read -r -p "Press Return to close."
