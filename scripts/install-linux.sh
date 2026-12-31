#!/usr/bin/env sh
# Installiert "The Curse of Blackwood Forest" für den aktuellen Benutzer:
# Programm nach ~/.local/share/blackwood-forest, Startmenü-Eintrag mit Icon, optional auf dem Desktop.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
DEST="$HOME/.local/share/blackwood-forest"
APPS="$HOME/.local/share/applications"
ICONS="$HOME/.local/share/icons/hicolor/512x512/apps"

rm -rf "$DEST"
mkdir -p "$DEST" "$APPS" "$ICONS"
cp -r "$HERE"/. "$DEST"/
rm -f "$DEST/install-linux.sh"
cp "$DEST/resources/app/build/icon.png" "$ICONS/blackwood-forest.png"
chmod +x "$DEST/BlackwoodForest"

cat > "$APPS/blackwood-forest.desktop" <<DESK
[Desktop Entry]
Type=Application
Name=The Curse of Blackwood Forest
Comment=Survival-Horror im nebligen Wald
Exec="$DEST/BlackwoodForest"
Icon=blackwood-forest
Terminal=false
Categories=Game;
DESK
chmod +x "$APPS/blackwood-forest.desktop"

if [ -d "$HOME/Desktop" ]; then
  cp "$APPS/blackwood-forest.desktop" "$HOME/Desktop/"
  chmod +x "$HOME/Desktop/blackwood-forest.desktop"
fi

echo "Installiert. Das Spiel steht jetzt im Startmenü (und auf dem Desktop, falls vorhanden)."
