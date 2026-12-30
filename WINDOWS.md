# Windows-Version bauen

Voraussetzung: Node.js 18 oder neuer (https://nodejs.org).

1. Projektordner entpacken, in dem Ordner eine Eingabeaufforderung öffnen.
2. `npm install`
3. Zum Ausprobieren: `npm run desktop` (startet das Spiel als Fenster).
4. Fertiges Programm bauen: `npm run build:win`
5. Ergebnis: Ordner `dist\BlackwoodForest-win32-x64\` mit `BlackwoodForest.exe`. Der ganze Ordner ist das Spiel, zum Weitergeben zippen.

Hinweise:
- Windows zeigt bei unsignierten Programmen eventuell „Der Computer wurde durch Windows geschützt“. Dann auf „Weitere Informationen“ und „Trotzdem ausführen“ klicken.
- Mehrspieler: Alle Spieler brauchen einen gemeinsamen Server. Im Hauptmenü unter Einstellungen → „Server für Mehrspieler“ die Adresse eintragen, z. B. `http://IP-des-Servers:8787`. Ohne Eintrag läuft nur der eigene Server des Programms.
