// Kapitelliste nach dem Konzeptbild. Fortschritt wird lokal im Browser gespeichert.
// playable: Kapitel 1 ist eine Zwischensequenz, Kapitel 2 die erste Spielwelt.
// Zuordnung Kapitel -> Szenen aus docs/story.md:
//   1 Die Fahrt            = Szene 1 + 2
//   2 Ankunft              = Szene 3 + 4
//   3 Etwas beobachtete uns = Szene 5 + 6 (Abend, erste Nacht)
//   4 Die Legende          = Szene 7 (Geheimnis des Freundes)
//   5 Die Nacht            = Szene 8 + 9
//   6 Tief im Wald         = Szene 8 (Erkundung)
//   7 Der letzte Ausweg    = Szene 10 (Finale)
export const CHAPTERS = [
  { id: 1, title: 'Die Fahrt', desc: 'Ein Reh im Scheinwerferlicht. Ein dumpfer Schlag. Und ein Freund, der nicht zurückschaut.', playable: true },
  { id: 2, title: 'Ankunft', desc: 'Das Haus im Wald. Der Campingbus, die Hütte, und die Dinge, die im Dunkeln bleiben.', playable: true },
  { id: 3, title: 'Etwas beobachtete uns', desc: 'Der Abend ist normal. Die Nacht nicht. Irgendwo zwischen den Bäumen steht etwas und sieht euch zu.', playable: true },
  { id: 4, title: 'Die Legende', desc: 'Der Wald vergisst nicht.', playable: false },
  { id: 5, title: 'Die Nacht', desc: 'Folgt.', playable: false },
  { id: 6, title: 'Tief im Wald', desc: 'Folgt.', playable: false },
  { id: 7, title: 'Der letzte Ausweg', desc: 'Folgt.', playable: false },
];

const KEY = 'bw.unlocked';

export function unlockedChapter() {
  try {
    return Math.max(1, Number(localStorage.getItem(KEY)) || 1);
  } catch {
    return 1;
  }
}

export function isUnlocked(id) {
  return id <= unlockedChapter();
}

export function completeChapter(id) {
  try {
    const next = Math.min(CHAPTERS.length, Math.max(unlockedChapter(), id + 1));
    localStorage.setItem(KEY, String(next));
  } catch {
    /* kein Speicher verfügbar: egal */
  }
}
