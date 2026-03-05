#!/usr/bin/env bash
# GPU Yöneticisi — Başlatma Scripti
# Kullanım: ./start.sh

set -e
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "⚡ GPU Yöneticisi başlatılıyor…"

# Backend'i arka planda başlat
python3 "$DIR/server.py" &
BACKEND_PID=$!
echo "   Backend PID: $BACKEND_PID (port 7878)"

# Bir saniye bekle, sonra tarayıcıyı aç
sleep 1.2

# Tarayıcı aç (önce xdg-open, yoksa firefox)
if command -v xdg-open &>/dev/null; then
  xdg-open "file://$DIR/index.html" 2>/dev/null &
elif command -v firefox &>/dev/null; then
  firefox "file://$DIR/index.html" &
elif command -v google-chrome &>/dev/null; then
  google-chrome "file://$DIR/index.html" &
fi

echo "   Arayüz açılıyor: file://$DIR/index.html"
echo "   Durdurmak için Ctrl+C"

# Backend'i bekle
trap "kill $BACKEND_PID 2>/dev/null; echo 'Durduruldu.'" EXIT INT TERM
wait $BACKEND_PID
