# Nachtwald – Prototyp (Browser, Mehrspieler per Lobby-Code)

## Starten

1. Node.js 18 oder neuer installieren.
2. Im Projektordner:
   ```
   npm install
   npm start
   ```
3. Im Browser `http://localhost:8080` öffnen.

## Mit Freunden spielen

Der Server muss für die Freunde erreichbar sein. Für einen schnellen Test:

- `npx cloudflared tunnel --url http://localhost:8080` (oder ngrok) starten.
- Die entstandene https-Adresse an Freunde schicken.
- Einer erstellt eine Lobby, alle anderen öffnen den Link oder geben den Code ein.

Für dauerhaften Betrieb kann der Server auf einen Hoster (z. B. Render, Fly.io, Railway) gestellt werden. Er braucht nur `npm start` und WebSockets.

## Steuerung

| Taste | Funktion |
|---|---|
| WASD | Gehen |
| Maus | Umsehen (Klick ins Bild, Escape = Pause) |
| Shift | Rennen (sehr laut) |
| C | Ducken (leise) |
| E | Benutzen, aufheben, Tür, Versteck, Zündung |
| F | Taschenlampe an/aus (Akku läuft ab) |
| R | Ersatzbatterie einlegen |
| G | Gepäck ablegen |
| Q | Handy |
| V (halten) | Sprechen, falls kein Mikrofon aktiv ist |

Mikrofon: Im Hauptmenü auf „Mikrofon aktivieren“ klicken. Dann zählt echtes Sprechen als Lärm.

## Aufbau

- `server.js`: Dateien ausliefern, Lobbys verwalten, Positionen und Gegner-Zustand weiterreichen.
- `public/js/main.js`: Spielablauf, Menüs, Netzwerk, HUD.
- `public/js/player.js`: Bewegung, Ducken, Verstecken, Taschenlampe, Lärm.
- `public/js/enemy.js`: Gegner-KI (wandern, horchen, verfolgen).
- `public/js/world.js`: Wald, Campingbus, Hütte, Gegenstände, Türen.
- `public/js/mic.js`: Mikrofonpegel.
- `public/js/net.js`: Verbindung zum Server.
- `public/js/chapters.js`: Kapitelliste und Fortschritt.

## Bekannte Grenzen des Prototyps

- Gegenstände werden nicht zwischen Spielern synchronisiert. Jeder sammelt für sich.
- Der Gegner wird vom Host berechnet. Verlässt der Host das Spiel, übernimmt der nächste Spieler die Berechnung.
- Nur Kapitel 1 ist spielbar. Kapitel 2 bis 4 sind Platzhalter.
- Fahren mit dem Auto ist noch nicht drin. Der Zündungs-Knopf beendet nur das Kapitel.
