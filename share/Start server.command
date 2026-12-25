#!/bin/bash
# Double-click to share the game with people on the same Wi-Fi. Close the window to stop.
cd "$(dirname "$0")" || exit 1
ip=$(ipconfig getifaddr "$(route -n get default | awk '/interface/{print $2}')")
[ -z "$ip" ] && { echo "Connect to Wi-Fi first, then try again."; exit 1; }
echo; echo "  Steel and Sky is on!  On the same Wi-Fi, open:  http://$ip:8090"; echo "  Keep this window open and the Mac awake. Close it to stop."; echo
exec caffeinate -i python3 -u server.py "$ip" 8090
