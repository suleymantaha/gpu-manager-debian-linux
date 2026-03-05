#!/usr/bin/env bash
# GPU Manager - Masaüstü Kısayolu Kurulum Scripti

set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DESKTOP_DIR="$HOME/.local/share/applications"
TEMPLATE_FILE="$DIR/GPU-Manager.desktop.template"
TARGET_FILE="$DESKTOP_DIR/GPU-Manager.desktop"
EXEC_CMD="$DIR/desktop_app.py"

echo "⚡ Masaüstü kısayolu kuruluyor..."

# Gerekli dizini oluştur (yoksa)
mkdir -p "$DESKTOP_DIR"

# desktop_app.py çalıştırılabilir yap
chmod +x "$EXEC_CMD"

# Şablondaki __EXEC_PATH__ alanını değiştirip hedefe yaz
sed "s|__EXEC_PATH__|$EXEC_CMD|g" "$TEMPLATE_FILE" > "$TARGET_FILE"

# Hedef dosyaya çalıştırma izni ver
chmod +x "$TARGET_FILE"

# Masaüstü veritabanını güncelle
if command -v update-desktop-database &> /dev/null; then
    update-desktop-database "$DESKTOP_DIR"
fi

echo "✅ Kurulum tamamlandı! Uygulamalar menüsünde 'GPU Manager' olarak arayabilirsiniz."
