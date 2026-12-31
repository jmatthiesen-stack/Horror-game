// Klangkulisse ohne Audiodateien: Wind als Dauerschleife (Musik-Regler) und kurze Geräusche (Effekte-Regler).
// Alles entsteht im Browser aus Rauschen. Browser erlauben Ton erst nach einer Eingabe, deshalb wird
// audioInit beim ersten Klick oder Tastendruck aufgerufen.
let ctx = null, master = null, musicBus = null, fxBus = null, noiseBuf = null;
let levels = { master: 0.8, music: 0.7, effects: 0.8 };

function applyLevels() {
  if (!master) return;
  master.gain.value = levels.master;
  musicBus.gain.value = levels.music * 0.6; // Wind darf nie laut werden
  fxBus.gain.value = levels.effects;
}

function build() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain();
  master.connect(ctx.destination);
  musicBus = ctx.createGain();
  musicBus.connect(master);
  fxBus = ctx.createGain();
  fxBus.connect(master);

  // Rauschpuffer (für Wind und Geräusche)
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    last = last * 0.96 + (Math.random() * 2 - 1) * 0.04; // dunkles Rauschen
    data[i] = last * 2.5;
  }

  // Wind: dunkles Rauschen, langsam pulsierende Lautstärke
  const wind = ctx.createBufferSource();
  wind.buffer = noiseBuf;
  wind.loop = true;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 500;
  const windGain = ctx.createGain();
  windGain.gain.value = 0.35;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.value = 0.15;
  lfo.connect(lfoDepth);
  lfoDepth.connect(windGain.gain);
  wind.connect(lp);
  lp.connect(windGain);
  windGain.connect(musicBus);
  wind.start();
  lfo.start();
  applyLevels();
}

// Beim ersten Klick: Kontext anlegen oder fortsetzen
export function audioInit(s) {
  audioLevels(s);
  try {
    if (!ctx) build();
    if (ctx.state !== 'running') ctx.resume();
  } catch {
    /* kein Ton verfügbar: das Spiel läuft trotzdem */
  }
}

export function audioLevels(s) {
  levels = { master: s.master, music: s.music, effects: s.effects };
  applyLevels();
}

// Kurzes Geräusch: 'noise' = Knacken in der Nähe, 'catch' = dumpfer Schlag
export function audioSound(kind) {
  if (!ctx || ctx.state !== 'running') return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = kind === 'catch' ? 220 : 1400;
  bp.Q.value = 1.2;
  const g = ctx.createGain();
  const t = ctx.currentTime;
  const vol = kind === 'catch' ? 1.2 : 0.6;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
  src.connect(bp);
  bp.connect(g);
  g.connect(fxBus);
  src.start(t, Math.random(), 0.6);
}
