// Klangkulisse ohne Audiodateien: Wind als Dauerschleife (Musik-Regler) und kurze Geräusche (Effekte-Regler).
// Alles entsteht im Browser aus Rauschen. Browser erlauben Ton erst nach einer Eingabe, deshalb wird
// audioInit beim ersten Klick oder Tastendruck aufgerufen.
let ctx = null, master = null, musicBus = null, fxBus = null, noiseBuf = null;
let levels = { master: 0.8, music: 0.7, effects: 0.8, streamer: false };
let heart = { level: 0, next: 0 }; // Herzschlag: Stärke 0..1 und nächster Schlag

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
  setInterval(heartTick, 50);
}

// Herzschlag: je näher der Wächter, desto schneller und lauter
function heartTick() {
  if (!ctx || ctx.state !== 'running' || heart.level <= 0.02) return;
  const t = ctx.currentTime;
  if (t < heart.next) return;
  const lvl = heart.level;
  heart.next = t + 1.25 - 0.75 * lvl;
  const vol = 0.12 + 0.6 * lvl;
  for (const [at, gain] of [[0, 1], [0.22, 0.6]]) { // zwei Schläge: lub-dub
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(70, t + at);
    o.frequency.exponentialRampToValueAtTime(40, t + at + 0.15);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t + at);
    g.gain.exponentialRampToValueAtTime(vol * gain, t + at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.18);
    o.connect(g);
    g.connect(fxBus);
    o.start(t + at);
    o.stop(t + at + 0.2);
  }
}

// Stärke des Herzschlags setzen (0 = aus)
export function audioHeart(level) {
  heart.level = Math.max(0, Math.min(1, level));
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
  levels = { master: s.master, music: s.music, effects: s.effects, streamer: !!s.streamer };
  if (!levels.streamer) { stopDrone(); stopStatic(); }
  applyLevels();
  applyMusicVolume();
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

// ---------- Streamer-Modus: keine Dateien, alles wird hier erzeugt (keine fremde Musik) ----------
let drone = null, staticNode = null;
// Dunkler Dröhnton für die Horror-Musik
function startDrone() {
  if (!ctx || drone) return;
  const g = ctx.createGain();
  g.gain.value = 0;
  g.connect(musicBus);
  const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 55;
  const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 58.3;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180; lp.Q.value = 4;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
  const lfoG = ctx.createGain(); lfoG.gain.value = 90;
  lfo.connect(lfoG); lfoG.connect(lp.frequency);
  o1.connect(lp); o2.connect(lp); lp.connect(g);
  o1.start(); o2.start(); lfo.start();
  g.gain.setTargetAtTime(0.5, ctx.currentTime, 1.5);
  drone = { g, nodes: [o1, o2, lfo] };
}
function stopDrone() {
  if (!drone || !ctx) { drone = null; return; }
  const d = drone;
  drone = null;
  d.g.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
  setTimeout(() => d.nodes.forEach((n) => { try { n.stop(); } catch { /* schon gestoppt */ } }), 1500);
}
// Rauschen wie ein Radiosender zwischen zwei Stationen
function startStatic() {
  if (!ctx || staticNode) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 0.8;
  const g = ctx.createGain(); g.gain.value = 0.18;
  src.connect(bp); bp.connect(g); g.connect(musicBus);
  src.start();
  staticNode = { src, g };
}
function stopStatic() {
  if (!staticNode || !ctx) { staticNode = null; return; }
  const n = staticNode;
  staticNode = null;
  n.g.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
  setTimeout(() => { try { n.src.stop(); } catch { /* schon gestoppt */ } }, 800);
}
// Handy-Ton: zwei kurze helle Töne
function ping() {
  if (!ctx || ctx.state !== 'running') return;
  [[880, 0], [660, 0.18]].forEach(([f, at]) => {
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g); g.connect(fxBus);
    o.start(t); o.stop(t + 0.4);
  });
}

// Horror-Musik als Datei (Schleife). Lautstärke folgt Gesamt- und Musik-Regler.
let musicEl = null;
function applyMusicVolume() {
  if (musicEl) musicEl.volume = Math.max(0, Math.min(1, levels.master * levels.music * 0.5));
}
export function audioMusic(on) {
  if (levels.streamer) {
    if (musicEl) musicEl.pause();
    on ? startDrone() : stopDrone();
    return;
  }
  try {
    if (!musicEl) {
      musicEl = new Audio('/assets/audio/horror.mp3');
      musicEl.loop = true;
    }
    applyMusicVolume();
    if (on) musicEl.play().catch(() => {});
    else musicEl.pause();
  } catch {
    /* keine Musik möglich: das Spiel läuft trotzdem */
  }
}

// Einzelnes Geräusch aus einer Datei (z. B. Handy-Benachrichtigung), Effekte-Regler
export function audioOneShot(src, vol = 1) {
  if (levels.streamer) { ping(); return; }
  try {
    const a = new Audio(src);
    a.volume = Math.max(0, Math.min(1, levels.master * levels.effects * vol));
    a.play().catch(() => {});
  } catch {
    /* kein Ton */
  }
}

// Radio im Auto (Kapitel 1): leiser als die Horror-Musik
let radioEl = null;
export function audioRadio(on) {
  if (levels.streamer) { on ? startStatic() : stopStatic(); return; }
  try {
    if (!radioEl) {
      radioEl = new Audio('/assets/audio/radio.mp3');
      radioEl.loop = true;
    }
    radioEl.volume = Math.max(0, Math.min(1, levels.master * levels.music * 0.3));
    if (on) radioEl.play().catch(() => {});
    else radioEl.pause();
  } catch {
    /* kein Radio: die Fahrt läuft trotzdem */
  }
}
