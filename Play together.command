#!/bin/bash
# Double-click to play with someone on the same Wi-Fi. Close the window to stop.
cd "$(dirname "$0")" || exit 1
export PATH="$PATH:/usr/local/bin:/opt/homebrew/bin"
command -v node >/dev/null || { echo "This needs Node. Get it free from https://nodejs.org, then try again."; exit 1; }
( sleep 1; open index.html ) &
exec caffeinate -i node server.js
