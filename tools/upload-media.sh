#!/usr/bin/env bash
# Sube al servidor los audios generados en el PC que aún no estén allí (los nombres llevan hash: nunca se pisan).
# Uso (Git Bash en el PC):  tools/upload-media.sh [usuario@servidor]
set -euo pipefail
TARGET="${1:-root@178.105.156.23}"
REMOTE_DIR="${REMOTE_DIR:-/var/lib/zouba/media/audio}"
cd "$(dirname "$0")/.."
[[ -d media/audio ]] || { echo "No hay media/audio: genera antes los audios (tools/tts/gen_course.py)."; exit 1; }

ssh "$TARGET" "mkdir -p '$REMOTE_DIR' && ls '$REMOTE_DIR'" > /tmp/zouba-remote-media.txt
mapfile -t missing < <(ls media/audio | grep -vxF -f /tmp/zouba-remote-media.txt || true)
if [[ ${#missing[@]} -eq 0 ]]; then
  echo "El servidor ya tiene todos los audios."
  exit 0
fi
echo "Subiendo ${#missing[@]} audios..."
tar -C media/audio -cf - "${missing[@]}" | ssh "$TARGET" "tar -C '$REMOTE_DIR' -xf - && chmod a+r '$REMOTE_DIR'/*"
echo "Hecho."
