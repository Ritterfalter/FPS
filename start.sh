#!/usr/bin/env bash
# ULTIMATE FPS - local development server launcher
# Serves the game on http://localhost:8080

cd "$(dirname "$0")"

if command -v python3 >/dev/null 2>&1; then
  echo "Starting server at http://localhost:8080"
  echo "Open that URL in your browser to play."
  python3 -m http.server 8080
elif command -v python >/dev/null 2>&1; then
  echo "Starting server at http://localhost:8080"
  python -m SimpleHTTPServer 8080
else
  echo "No Python found. Open index.html directly in a modern browser,"
  echo "or install a local HTTP server."
fi
