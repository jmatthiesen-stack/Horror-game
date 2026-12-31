// Antwort-Auswahl im Stil von Fears to Fate: 2 bis 3 Antworten unten in der Mitte,
// gewählt mit den Tasten 1 bis 3 oder per Klick. Läuft die Zeit ab, gilt die erste Antwort.
let pending = null; // { resolve, finish }

export function askChoice(question, options, seconds = 15) {
  if (pending) pending.finish(-1); // nur eine Auswahl gleichzeitig
  const box = document.getElementById('dlgChoice');
  const qEl = box.querySelector('.dlg-q');
  const list = box.querySelector('.dlg-opts');
  const bar = box.querySelector('.dlg-timer i');
  qEl.textContent = question || '';
  list.replaceChildren();

  return new Promise((resolve) => {
    let timer = null;
    const finish = (i) => {
      if (!pending) return;
      clearInterval(timer);
      window.removeEventListener('keydown', onKey);
      box.classList.add('hidden');
      pending = null;
      resolve(i);
    };
    const onKey = (e) => {
      const n = Number(e.key);
      if (n >= 1 && n <= options.length) finish(n - 1);
    };

    options.forEach((text, i) => {
      const b = document.createElement('button');
      b.className = 'dlg-opt';
      const k = document.createElement('span');
      k.className = 'k';
      k.textContent = String(i + 1);
      b.append(k, document.createTextNode(text));
      b.onclick = (e) => { e.stopPropagation(); finish(i); };
      list.appendChild(b);
    });

    pending = { resolve, finish };
    window.addEventListener('keydown', onKey);
    document.exitPointerLock?.(); // mit dem Mauszeiger klicken können
    const start = performance.now();
    timer = setInterval(() => {
      const left = 1 - (performance.now() - start) / (seconds * 1000);
      bar.style.width = `${Math.max(0, left) * 100}%`;
      if (left <= 0) finish(0);
    }, 100);
    box.classList.remove('hidden');
  });
}

// Auswahl ohne Antwort beenden (z. B. wenn das Kapitel endet)
export function cancelChoice() {
  if (pending) pending.finish(-1);
}
