// Skripte für die Kapitel. Zeiten in Sekunden seit Kapitelbeginn. Texte stammen aus docs/story.md.
// say: Untertitel · watch: Sekunden, in denen das Licht im Wald leuchtet
// noise: der Gegner wird zu einem Geräusch gelockt (nur Host) · end: das Kapitel ist danach zu Ende (nur Host)
export const SCRIPTS = {
  // Kapitel 2 · Ankunft: Ziel und Laptop
  2: [
    { at: 20, msg: 'Mama: Seid ihr gut angekommen? Gertrud hat mir geschrieben, das Haus ist schon geheizt. Ruf mal an, wenn ihr Empfang habt. Hab dich lieb 💛', reply: ['Fast da, ruf später an', 'Kein Netz, melde mich morgen'] },
    { at: 40, say: 'Im Bus liegt der Schlüssel. Mit ihm öffnest du später die Tür der Hütte.' },
    { at: 90, say: 'In der Hütte liegt ein Laptop auf der Liege. Vielleicht findest du darauf etwas über den Wald.' },
  ],
  3: [
    { at: 1, say: 'Es wird dunkel. Die Hütte ist euer Ziel. Die Tür ist verschlossen.' },
    { at: 14, say: 'Zwischen den Bäumen leuchtet kurz ein Licht. Dann ist es wieder weg.', watch: 4 },
    { at: 28, say: 'Ihr habt das Gefühl, dass euch etwas beobachtet.' },
    { at: 42, say: 'Ein Knacken, ganz nah. Halte den Atem an.', noise: true },
    { at: 60, say: 'Finde den Schlüssel im Bus, öffne die Tür und geh in die Hütte.' },
  ],
  // Kapitel 4 · Szene 7: Lukas erzählt die Legende in der Küche
  4: [
    { at: 1, say: 'Geh zur Hütte. Lukas wartet dort in der Küche. Er hat die Nacht wach verbracht.' },
    { at: 10, say: 'Lukas: Mein Großvater hat mir als Kind immer dieselbe Geschichte erzählt. Förster Edmund Roth.' },
    { at: 22, say: 'Lukas: Er erschoss eine weiße Hirschkuh an der Quelle. Am nächsten Morgen fand man ihn tot, die Augen offen.' },
    { at: 36, say: 'Lukas: Wer ein Tier des Waldes tötet und es liegen lässt, wird gezeichnet. Der Gezeichnete hört das Wesen ab der dritten Nacht.' },
    { at: 50, say: 'Lukas: Es folgt Geräuschen, nicht Licht. Und es kommt nicht ins Haus, solange niemand von innen die Tür öffnet.' },
    { at: 62, say: 'Jonas: Wir haben ein Reh angefahren, das ist alles. Lukas: Ich hab gesehen, was du in der Hand hattest. Den Stein.', watch: 3 },
    { at: 78, say: 'Im Keller findest du ein Foto von Edmund Roth. Auf der Rückseite: Für Heinrich, damit du den Weg nicht vergisst.' },
    { at: 92, say: 'Lukas: Heute gehen wir zur Quelle. Du musst sehen, wo es passiert ist. Und du musst das Reh finden.' },
  ],
  // Kapitel 6 · Szene 8: Erkundung des Waldes, fünf Orte
  6: [
    { at: 1, say: 'Alte rote Markierungen am Waldweg. Sie enden an der Quelle.' },
    { at: 12, say: 'Verlassene Hütte. Im Jagdbuch steht: Die Hirschkuh ist nicht mehr zu finden. Heute habe ich sie gesehen. Heute schieße ich.' },
    { at: 28, say: 'Im Matsch Schuhspuren. Ein Profil gleicht deinen Turnschuhen. Du warst schon hier, ohne dich zu erinnern.' },
    { at: 40, say: 'Schritte hinter euch im Hohlweg. Sie stoppen, wenn ihr stoppt.', noise: true },
    { at: 54, say: 'Ein Holzkreuz: Edmund Roth, Förster, 1958. Auf der Rückseite: Hier liegt der, der nicht ruhen darf.' },
    { at: 68, say: 'Am See liegt das Reh im Schilf. Es ist nicht verwest. Im Maul steckt ein Zettel: Gezeichnet.' },
    { at: 80, say: 'Lukas bleibt am Ufer: Lass es. Wir müssen es begraben, aber nicht jetzt.' },
    { at: 94, say: 'Am Steinbecken der Quelle: eingeritzte Namen. Die letzte Zeile ist Jonas B.' },
    { at: 108, say: 'Nebel steigt. Ein weißer Hirsch steht auf dem Felsen. Vier Sekunden lang. Dann ist er weg.', watch: 4 },
    { at: 124, say: 'Es wird dunkel. Lukas bringt dich zurück zum Haus, bevor der Wald gefährlich wird.' },
  ],
  // Kapitel 5 · Szene 9: die Nacht im Haus, der Wächter ist da
  5: [
    { at: 1, say: 'Geh zur Hütte. Das Haus ist verriegelt, der Generator läuft. Lukas sitzt am Kamin.' },
    { at: 14, say: 'Schritte auf der Veranda. Sie gehen um das Haus herum und halten an jedem Fenster.' },
    { at: 28, say: 'Lukas flüstert: Er hat den Weg gefunden. Er kennt jetzt das Haus.', noise: true },
    { at: 40, say: 'Ein Gesicht in der Fensterscheibe. Nur eine Sekunde. Äste auf dem Kopf.', watch: 2 },
    { at: 52, say: 'Eine Nachricht: Mach nicht auf.' },
    { at: 64, say: 'Dreimal langsam an die Haustür geklopft. Antworte nicht.', noise: true },
    { at: 80, say: 'Das Licht geht aus, der Generator stoppt. Nimm die Taschenlampe.' },
    { at: 92, say: 'Lukas ist weg. Auf der Fensterbank liegt ein Zettel: Ich hab es weggelockt. Bleib im Haus. L.' },
    { at: 106, say: 'Aus dem Wald ruft eine Stimme: Jonas! Komm raus, ich hab die Quelle gefunden. Kein Echo. Das ist nicht Lukas.' },
    { at: 122, say: 'Stille. Die Nacht wird ruhiger. Bleib im Haus, bis es hell wird.' },
  ],
  // Kapitel 7 · Szene 10: das Finale am Morgen (vereinfacht, ein Weg)
  7: [
    { at: 1, say: 'Morgengrauen. Die Vögel kehren zurück. Lukas ist nicht im Haus.' },
    { at: 14, say: 'Am Waldweg klopft es: Jonas, mach auf. Ich bin es. Achte auf die Hände: Lukas blutet, das Wesen nicht.',
      choice: { q: 'Die Haustür. Öffnest du sie?', options: [
        { key: '1', label: 'Tür öffnen', ending: 'bad' },
        { key: '2', label: 'Nicht öffnen', reply: 'Du bleibst still. Die Schritte gehen weiter Richtung Wald.' },
      ] } },
    { at: 30, say: 'Der Weg zur Quelle. Am Steinbecken liegt Lukas, bewusstlos. Der Hirsch steht auf dem Felsen.', watch: 3 },
    { at: 46, say: 'Der Nebel steigt. Du hast einen Moment, bevor sich der Hirsch rührt.',
      choice: { q: 'Was tust du an der Quelle?', options: [
        { key: '1', label: 'Den Namen des Tieres aussprechen', ending: 'good', need: 'buried',
          needReply: 'Du kannst den Namen nicht sagen, solange das Reh ungeschützt im Schilf liegt.' },
        { key: '2', label: 'Lukas helfen, ohne etwas zu sagen', ending: 'bad' },
        { key: '3', label: 'Den Stein auf das Steinbecken legen', ending: 'secret', need: 'stone',
          needReply: 'Du hast keinen Stein bei dir. Hier liegt nur Laub.' },
      ] } },
  ],
};
