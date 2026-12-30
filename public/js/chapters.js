// Kapitelliste nach dem Konzeptbild. Fortschritt wird lokal im Browser gespeichert.
// playable: Kapitel 1 ist eine Zwischensequenz, Kapitel 2 die erste Spielwelt.
// Zuordnung Kapitel -> Szenen aus docs/story.md (in Reihenfolge der Story):
//   1 Die Fahrt             = Szene 1 + 2
//   2 Ankunft               = Szene 3 + 4
//   3 Etwas beobachtete uns = Szene 5 + 6 (Abend, erste Nacht)
//   4 Die Legende           = Szene 7 (Lukas erzählt)
//   5 Die Nacht            = Szene 9 (das Haus ist nicht mehr sicher)
//   6 Tief im Wald          = Szene 8 (Erkundung)
//   Hinweis: Die Story hat Wald (8) vor Nacht (9). Die Reihenfolge hier folgt dem Konzeptbild.
//   7 Der letzte Ausweg     = Szene 10 (Finale, vereinfacht)
export const CHAPTERS = [
  { id: 1, title: 'Die Fahrt', desc: 'Ein Reh im Scheinwerferlicht. Ein dumpfer Schlag. Und ein Freund, der nicht zurückschaut.', playable: true },
  { id: 2, title: 'Ankunft', desc: 'Das Haus im Wald. Der Campingbus, die Hütte, und die Dinge, die im Dunkeln bleiben.', playable: true },
  { id: 3, title: 'Etwas beobachtete uns', desc: 'Der Abend ist normal. Die Nacht nicht. Irgendwo zwischen den Bäumen steht etwas und sieht euch zu.', playable: true },
  { id: 4, title: 'Die Legende', desc: 'Der Wald vergisst nicht. Lukas erzählt, was sein Großvater ihm erzählt hat.', playable: true },
  { id: 5, title: 'Die Nacht', desc: 'Das Haus ist nicht mehr sicher. Draußen geht etwas um das Haus herum.', playable: true },
  { id: 6, title: 'Tief im Wald', desc: 'Alte rote Markierungen führen zur Quelle. Unterwegs folgt euch etwas.', playable: true },
  { id: 7, title: 'Der letzte Ausweg', desc: 'Morgengrauen. Die Quelle. Ein Name, der nicht gesagt werden sollte.', playable: true },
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
