#!/bin/bash
# Lance la régie sur cet ordinateur, sans internet (double-clic).
cd "$(dirname "$0")"
PORT=8080
echo "Régie JT du Var : http://localhost:$PORT  (laisser cette fenêtre ouverte)"
( sleep 1; open -a "Google Chrome" "http://localhost:$PORT" 2>/dev/null || open "http://localhost:$PORT" ) &
python3 -m http.server $PORT --bind 127.0.0.1
