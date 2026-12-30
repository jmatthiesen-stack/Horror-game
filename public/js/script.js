// Skripte für Kapitel mit festem Ablauf. Zeiten in Sekunden seit Kapitelbeginn.
// say: Untertitel · watch: Sekunden, in denen das Licht im Wald leuchtet · noise: Gegner wird zum Geräusch gelockt (nur Host)
export const SCRIPTS = {
  3: [
    { at: 1, say: 'Es wird dunkel. Die Hütte ist euer Ziel. Die Tür ist verschlossen.' },
    { at: 14, say: 'Zwischen den Bäumen leuchtet kurz ein Licht. Dann ist es wieder weg.', watch: 4 },
    { at: 28, say: 'Ihr habt das Gefühl, dass euch etwas beobachtet.' },
    { at: 42, say: 'Ein Knacken, ganz nah. Halte den Atem an.', noise: true },
    { at: 60, say: 'Finde den Schlüssel im Bus, öffne die Tür und geh in die Hütte.' },
  ],
};
