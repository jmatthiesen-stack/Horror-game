// Kapitel 1 · Szene 1 „Die Autofahrt“ (docs/story.md) als spielbare Fahrt.
// Du sitzt auf dem Beifahrersitz und schaust dich mit der Maus um. Die Zeiten der Story
// laufen in Echtzeit: 2,5 Sekunden pro Minute, 16:12 ist Sekunde 0.
// Jonas' Sätze sind Antwortmöglichkeiten (2 bis 3), Lukas antwortet darauf.
import * as THREE from 'three';
import { askChoice, cancelChoice } from './dialog.js';

const SPM = 2.5;
const clock = (h, m) => ((h - 16) * 60 + (m - 12)) * SPM;
const DARK_AT = clock(17, 31);   // Dämmerung
const LIGHTS_AT = clock(17, 40); // Scheinwerfer an, Musik aus
const TURN_AT = clock(17, 24);   // Lukas biegt links in den Wald ab (Landstraße)
const TURN_TIME = 4;             // Sekunden für die Kurve
const DEER_AT = clock(17, 43);   // Das Reh steht auf der Straße
const SPEED = 17;                // Meter pro Sekunde auf der Hauptstraße
const LANE_SPEED = 12;           // auf der engen Landstraße langsamer

// Gespräche: Jonas wählt aus den Antworten, Lukas (oder Jonas) reagiert darauf
const DIALOGS = {
  // 16:41, Autobahnausfahrt
  wayThere: {
    q: 'Jonas, was sagst du?',
    options: [
      { text: 'Sag mal, wie weit ist es noch?', reply: [['Lukas', 'Eine Stunde, vielleicht etwas mehr. Die letzten zwanzig Kilometer sind nur Landstraße.']] },
      { text: 'Ich dachte, wir wären längst da.', reply: [['Lukas', 'Fast. Eine Stunde, vielleicht etwas mehr.']] },
      { text: 'Hoffentlich lohnt sich der Umweg.', reply: [['Lukas', 'Es lohnt sich. Versprochen.']] },
    ],
  },
  hut: {
    q: 'Was antwortest du?',
    options: [
      { text: 'Du wolltest unbedingt die Hütte. Was ist so toll daran?', reply: [['Lukas', 'Ruhe. Keine Nachbarn, kein Lärm. Und Gertrud hat gesagt, der Kamin zieht gut.']] },
      { text: 'Hätten wir nicht an den See fahren können?', reply: [['Lukas', 'Du weißt genau, dass ich Ruhe brauche.']] },
      { text: 'Erzähl mir davon, ich hör dir gern zu.', reply: [['Lukas', 'Ruhe. Keine Nachbarn. Und Gertrud sagt, der Kamin zieht gut.']] },
    ],
  },
  // 17:10, Dorfdurchfahrt
  route: {
    q: 'Jonas, was fragst du?',
    options: [
      { text: 'Kennst du die Strecke?', reply: [
        ['Lukas', 'Ich bin die als Kind mit Opa gefahren.'],
        ['Jonas', 'Du hast nie erzählt, dass du hier schon mal warst.'],
        ['Lukas (leiser)', 'Er wohnte da. Am Waldrand. Ist lange her.'],
      ] },
      { text: 'Fährst du die freiwillig?', reply: [
        ['Lukas', 'Ich bin sie als Kind mit Opa gefahren. Mehr nicht.'],
        ['Lukas (leiser)', 'Er wohnte da. Am Waldrand. Ist lange her.'],
      ] },
      { text: 'Schon gut, ich frag nicht weiter.', reply: [
        ['Lukas (leiser)', 'Er wohnte da. Am Waldrand. Ist lange her.'],
      ] },
    ],
  },
  // 17:40, Stille
  quiet: {
    q: 'Was sagst du?',
    options: [
      { text: 'Was ist los?', reply: [['Lukas', 'Nichts. Ich mag das nur nicht, wenn es so still ist.']] },
      { text: 'Du bist ziemlich still geworden.', reply: [['Lukas', 'Nichts. Ich mag das nur nicht, wenn es so still ist.']] },
      { text: 'Dann sag halt nichts.', reply: [['Lukas', 'Ich mag das nur nicht, wenn es so still ist.']] },
    ],
  },
  scared: {
    q: 'Was fragst du weiter?',
    options: [
      { text: 'Du hast Angst vor dem Wald?', reply: [['Lukas', 'Ich hab Angst vor Landstraßen bei Dunkelheit. Das ist was anderes.']] },
      { text: 'Quatsch, der Wald ist harmlos.', reply: [['Lukas', 'Sagt der, der noch nie hier war.']] },
      { text: 'Ich fahr auch nicht gern nachts.', reply: [['Lukas', 'Ich hab Angst vor Landstraßen bei Dunkelheit. Das ist was anderes.']] },
    ],
  },
};

// Die Fahrt. Eigene Kamera, damit die Haupt-Kamera des Spiels sie nicht verstellt.
export function startDrive({ renderer, canvas, onEnd, onRadio, onBottle }) {
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 400);
  const onResize = () => { cam.aspect = window.innerWidth / window.innerHeight; cam.updateProjectionMatrix(); };
  window.addEventListener('resize', onResize);

  // group: Straße, Wald, Gegenverkehr (dreht sich in der Kurve)
  // interior: Sitze, Armaturen, Lukas (bleibt im Auto)
  const group = new THREE.Group();
  scene.add(group);
  const interior = new THREE.Group();
  scene.add(interior);
  const SKY_START = new THREE.Color(0x7a4a2e); // Sonnenuntergang, warm und noch hell
  const SKY_NIGHT = new THREE.Color(0x0a0f18);
  scene.background = SKY_START.clone();
  scene.fog = new THREE.Fog(SKY_START.clone(), 30, 200);

  const amb = new THREE.HemisphereLight(0xffc89a, 0x1a1410, 0.8);
  const sun = new THREE.DirectionalLight(0xffa060, 1.0);
  sun.position.set(-60, 10, -40);
  scene.add(amb, sun);

  // Innenraum: Sitze, Armaturenbrett, Lenkrad, Lukas' Hand, Dachhimmel, Türen, Säulen
  const trim = new THREE.MeshStandardMaterial({ color: 0x2a211a, roughness: 0.9 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x2a1e16, roughness: 1 });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); interior.add(m); return m; };
  add(new THREE.BoxGeometry(2.2, 0.1, 3.4), trim, 0, 0.12, -0.6);           // Boden
  add(new THREE.BoxGeometry(2.4, 0.45, 0.8), trim, 0, 0.9, -1.25);          // Armaturenbrett
  add(new THREE.BoxGeometry(2.6, 0.12, 3.4), trim, 0, 1.75, -0.6);          // Dachhimmel
  add(new THREE.BoxGeometry(0.12, 1.6, 0.12), trim, -1.25, 1.0, -1.2);      // linke Säule
  add(new THREE.BoxGeometry(0.12, 1.6, 0.12), trim, 1.25, 1.0, -1.2);       // rechte Säule
  add(new THREE.BoxGeometry(0.1, 0.9, 3.0), trim, -1.15, 0.7, -0.6);        // Tür links
  add(new THREE.BoxGeometry(0.1, 0.9, 3.0), trim, 1.15, 0.7, -0.6);         // Tür rechts
  // Sitze: Beifahrer (Kamera sitzt hier), Fahrer
  add(new THREE.BoxGeometry(0.6, 0.18, 0.6), seatMat, 0.45, 0.5, 0.2);      // Sitzfläche
  add(new THREE.BoxGeometry(0.6, 0.9, 0.16), seatMat, 0.45, 0.95, 0.55);    // Rückenlehne
  add(new THREE.BoxGeometry(0.6, 0.18, 0.6), seatMat, -0.45, 0.5, 0.2);     // Fahrersitz
  add(new THREE.BoxGeometry(0.6, 0.9, 0.16), seatMat, -0.45, 0.95, 0.55);
  const wheel = add(new THREE.TorusGeometry(0.2, 0.025, 8, 24), trim, -0.45, 1.05, -0.92);
  wheel.rotation.x = -1.1;
  add(new THREE.BoxGeometry(0.14, 0.1, 0.16), new THREE.MeshStandardMaterial({ color: 0x3a2a22 }), -0.45, 1.02, -0.85); // Lukas' Hand
  add(new THREE.SphereGeometry(0.14, 12, 10), new THREE.MeshStandardMaterial({ color: 0x3a2a22 }), -0.45, 1.3, 0.25);  // Lukas' Kopf
  add(new THREE.BoxGeometry(0.5, 0.6, 0.45), trim, -0.45, 1.0, 0.25);      // Lukas' Schultern

  // Eigene Scheinwerfer: am Abend an, leuchten das Reh an
  const headlight = new THREE.SpotLight(0xfff0d0, 0, 70, 0.42, 0.5, 1.0);
  headlight.position.set(0, 0.8, -2.0);
  headlight.target.position.set(0, 0, -30);
  interior.add(headlight, headlight.target);

  // Straße (zwei Spuren), Mittelstreifen und Wald ziehen vorbei und werden wiederverwendet
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x1a1d20, roughness: 1 });
  const ROAD_LEN = 660;
  const road = new THREE.Mesh(new THREE.PlaneGeometry(7, ROAD_LEN), asphalt);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, -ROAD_LEN / 2 + 100);
  group.add(road);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshStandardMaterial({ color: 0x14180f, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  group.add(ground);

  const dashes = [];
  const dashMat = new THREE.MeshStandardMaterial({ color: 0x9c9060 });
  for (let i = 0; i < 30; i++) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.01, 2), dashMat);
    d.position.set(0, 0.02, -i * 22 + 10);
    group.add(d);
    dashes.push(d);
  }
  const trees = [];
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x2a1f16 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x0d1d12 });
  const TREE_N = 160, TREE_GAP = 4.0;
  for (let i = 0; i < TREE_N; i++) {
    const t = new THREE.Group();
    const h = 0.8 + Math.random() * 0.8;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * h, 0.28 * h, 5 * h, 6), barkMat);
    trunk.position.y = 2.5 * h;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.8 * h, 5 * h, 7), leafMat);
    crown.position.y = 6 * h;
    t.add(trunk, crown);
    t.userData.side = i % 2 ? 1 : -1;
    t.userData.off = 5 + Math.random() * 40;
    t.userData.z = -i * TREE_GAP + 10;
    t.position.z = t.userData.z;
    group.add(t);
    trees.push(t);
  }

  // Gegenverkehr: Autos auf der anderen Spur, mit Scheinwerfern
  const carBody = new THREE.MeshStandardMaterial({ color: 0x4a2a2a, roughness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0c1218, roughness: 0.2 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3c8 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2a20 });
  const cars = [];
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.8, 4), carBody);
    body.position.y = 0.6;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 2), glass);
    cabin.position.set(0, 1.3, -0.2);
    c.add(body, cabin);
    for (const x of [-0.6, 0.6]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.05), lampMat);
      lamp.position.set(x, 0.7, -2.02);
      c.add(lamp);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.05), tailMat);
      tail.position.set(x, 0.7, 2.02);
      c.add(tail);
    }
    const spot = new THREE.SpotLight(0xfff0d0, 0, 90, 0.45, 0.5, 1.2);
    spot.position.set(0, 0.7, -2.1);
    spot.target.position.set(0, 0, -30);
    c.add(spot, spot.target);
    c.userData.spot = spot;
    c.userData.z = -120 - i * 85 - Math.random() * 40;
    c.position.set(-1.75, 0, c.userData.z);
    c.rotation.y = Math.PI; // zeigt zu uns
    group.add(c);
    cars.push(c);
  }

  // Landstraße: schmal, ohne Mittellinie und ohne Gegenverkehr, Bäume dicht am Rand.
  // Sie liegt nach der Kurve geradeaus vor dem Auto. Das Reh kommt hier vor.
  let speed = SPEED;
  let laneOn = false;
  const lane = new THREE.Group();
  lane.visible = false;
  scene.add(lane);
  const laneRoad = new THREE.Mesh(new THREE.PlaneGeometry(5.5, ROAD_LEN), asphalt);
  laneRoad.rotation.x = -Math.PI / 2;
  laneRoad.position.set(0, 0.01, -ROAD_LEN / 2 + 100);
  lane.add(laneRoad);
  const laneGround = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshStandardMaterial({ color: 0x14180f, roughness: 1 }));
  laneGround.rotation.x = -Math.PI / 2;
  laneGround.position.y = -0.02;
  lane.add(laneGround);
  const laneTrees = [];
  const LANE_N = 140, LANE_GAP = 3.6;
  for (let i = 0; i < LANE_N; i++) {
    const t = new THREE.Group();
    const h = 0.9 + Math.random() * 0.9;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * h, 0.28 * h, 5 * h, 6), barkMat);
    trunk.position.y = 2.5 * h;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.8 * h, 5 * h, 7), leafMat);
    crown.position.y = 6 * h;
    t.add(trunk, crown);
    t.userData.side = i % 2 ? 1 : -1;
    t.userData.off = 3.4 + Math.random() * 11;
    t.position.z = -i * LANE_GAP + 10;
    lane.add(t);
    laneTrees.push(t);
  }

  // Reh: aus Grundformen gebaut. Es steht mitten auf der Straße und hat den Kopf zum Auto gedreht.
  const deerFur = new THREE.MeshStandardMaterial({ color: 0x8a6240, roughness: 0.9, emissive: 0x2a1c10 });
  const deerDark = new THREE.MeshStandardMaterial({ color: 0x4a3222, roughness: 1 });
  const deerEye = new THREE.MeshBasicMaterial({ color: 0xffe9a0 });
  const deer = new THREE.Group();
  const deerPart = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); deer.add(m); return m; };
  deerPart(new THREE.BoxGeometry(0.55, 0.55, 1.1), deerFur, 0, 1.0, 0);                       // Körper
  deerPart(new THREE.BoxGeometry(0.22, 0.55, 0.22), deerFur, 0, 1.35, 0.55).rotation.x = -0.5; // Hals
  deerPart(new THREE.BoxGeometry(0.24, 0.24, 0.42), deerFur, 0, 1.6, 0.85);                   // Kopf
  deerPart(new THREE.BoxGeometry(0.08, 0.14, 0.08), deerFur, -0.12, 1.78, 0.8);               // Ohren
  deerPart(new THREE.BoxGeometry(0.08, 0.14, 0.08), deerFur, 0.12, 1.78, 0.8);
  for (const [x, z] of [[-0.18, 0.38], [0.18, 0.38], [-0.18, -0.38], [0.18, -0.38]]) deerPart(new THREE.BoxGeometry(0.1, 0.95, 0.1), deerDark, x, 0.47, z);
  for (const x of [-0.08, 0.08]) deerPart(new THREE.SphereGeometry(0.03, 6, 5), deerEye, x, 1.63, 1.07); // Augen leuchten im Licht
  deer.position.set(0.7, 0, -60);
  deer.visible = false;
  lane.add(deer);
  const hazardLight = new THREE.PointLight(0xff8a2a, 0, 12, 1.5);
  hazardLight.position.set(1.2, 0.8, -1.2);
  interior.add(hazardLight);

  // Handy: Q zeigt die Uhr, es gibt keinen Empfang
  const phone = document.getElementById('drivePhone');
  const phoneClock = document.getElementById('drivePhoneClock');
  const phoneNote = document.getElementById('drivePhoneNote');
  const sub = document.getElementById('introText');
  const intro = document.getElementById('intro');
  const fade = document.getElementById('fadeBlack');
  const title = document.getElementById('cineTitle');
  const cineK = document.getElementById('cineK');
  const cineT = document.getElementById('cineT');

  intro.classList.add('drive');
  intro.querySelector('.hint').classList.add('hidden');
  canvas.classList.remove('hidden');

  // Maus: Blick nach links und rechts, nach oben und unten (nur mit Mauszeiger-Sperre)
  let yaw = 0, pitch = 0;
  const lock = () => canvas.requestPointerLock?.();
  const onMove = (e) => {
    if (document.pointerLockElement !== canvas) return;
    yaw = Math.max(-1.1, Math.min(1.1, yaw - e.movementX * 0.002));
    pitch = Math.max(-0.5, Math.min(0.35, pitch - e.movementY * 0.002));
  };
  document.addEventListener('mousemove', onMove);

  let elapsed = 0, phoneOpen = false, done = false, lastTime = performance.now();
  let fired = { lights: false, fade: false, title: false, deer: false, hit: false };
  let hitAt = null;
  // Szene 2: Jonas steigt aus und geht im Graben zum Reh
  let walking = false, walkPos = { x: 1.2, z: 0.3 }, walkTarget = null, hazard = false;
  const keys = new Set();
  let raf = 0;

  const clockText = () => {
    const minutes = 16 * 60 + 12 + Math.floor(elapsed / SPM);
    const hh = String(Math.floor(minutes / 60) % 24).padStart(2, '0');
    const mm = String(minutes % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  };
  const togglePhone = () => {
    phoneOpen = !phoneOpen;
    phone.classList.toggle('hidden', !phoneOpen);
    if (phoneOpen) {
      phoneClock.textContent = clockText();
      phoneNote.textContent = 'Kein Netz';
    }
  };
  const onKey = (e) => { keys.add(e.code); if (e.code === 'KeyQ' && !e.repeat) togglePhone(); };
  const onKeyUp = (e) => keys.delete(e.code);
  // Handy zeigt eine Nachricht (Szene 3), ohne Netz nur den Absender
  const showPhone = (text) => { phoneOpen = true; phone.classList.remove('hidden'); phoneClock.textContent = clockText(); phoneNote.textContent = text; };
  const hidePhone = () => { phoneOpen = false; phone.classList.add('hidden'); };
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', onKeyUp);

  // ---------- Ablauf der Szene (läuft in Echtzeit mit der Uhr) ----------
  const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
  const until = (t) => new Promise((r) => {
    const id = setInterval(() => { if (done || elapsed >= t) { clearInterval(id); r(); } }, 100);
  });
  const lineSecs = (text) => Math.max(3, text.length * 0.06);
  const talk = async (who, text) => {
    if (done) return;
    const secs = lineSecs(text);
    sub.textContent = `${who}: „${text}“`;
    await wait(secs + 0.4);
    sub.textContent = '';
    await wait(0.4);
  };
  const narr = async (text) => {
    if (done) return;
    sub.textContent = `(${text})`;
    await wait(lineSecs(text) + 0.4);
    sub.textContent = '';
  };
  // Jonas wählt, die gewählte Antwort wird gesprochen, dann die Reaktion
  const choose = async (d) => {
    if (done) return;
    const idx = await askChoice(d.q, d.options.map((o) => o.text), 15);
    if (done || idx < 0) return;
    const chosen = d.options[idx];
    await talk('Jonas', chosen.text);
    for (const [who, text] of chosen.reply) await talk(who, text);
  };

  async function script() {
    await until(clock(16, 20));
    await talk('Lukas', 'Das ist so ein Ort, da funktioniert nicht mal das Netz. Gut für uns.');
    await until(clock(16, 41));
    await choose(DIALOGS.wayThere);
    await choose(DIALOGS.hut);
    await until(clock(17, 10));
    await choose(DIALOGS.route);
    await until(clock(17, 22));
    await narr('Das Navi zeigt „Keine Route“. Lukas flucht leise. Jonas: „1 Balken, dann keiner mehr.“');
    await until(TURN_AT);
    await narr('Lukas biegt ohne Schild links ab. Eine schmale Landstraße, kein Gegenverkehr mehr.');
    await until(clock(17, 40));
    await choose(DIALOGS.quiet);
    await choose(DIALOGS.scared);
  }
  script();

  const end = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    cancelChoice();
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('resize', onResize);
    document.exitPointerLock?.();
    onRadio(false);
    phone.classList.add('hidden');
    title.classList.remove('show');
    sub.textContent = '';
    setTimeout(() => fade.classList.remove('on'), 1500); // Schwarz löst sich über der Waldszene auf
    scene.remove(group, interior, lane);
    intro.classList.remove('drive');
    intro.querySelector('.hint').classList.remove('hidden');
    onEnd();
  };

  // ---------- Szene 2: der Rehunfall (Schwarzhalder Straße) ----------
  const waitUntil = (cond) => new Promise((r) => {
    const id = setInterval(() => { if (done || cond()) { clearInterval(id); r(); } }, 100);
  });
  const nearDeer = () => Math.hypot(walkPos.x - deer.position.x, walkPos.z - deer.position.z) < 2.3;
  // E halten: fünf Sekunden = Jonas bleibt beim Tier (B). Loslassen vorher = zurück zum Auto (A).
  const waitHold = () => new Promise((resolve) => {
    let since = 0;   // Zeitpunkt des Drückens (echte Sekunden, nicht Schleifen-Ticks)
    const id = setInterval(() => {
      if (done) { clearInterval(id); resolve('A'); return; }
      const down = keys.has('KeyE');
      if (!since) {
        if (down && nearDeer()) since = performance.now();
        else { if (nearDeer()) sub.textContent = '(Das Reh liegt vor dir. E halten, um es festzuhalten.)'; return; }
      }
      if (!down) { clearInterval(id); sub.textContent = ''; resolve('A'); return; }
      const held = (performance.now() - since) / 1000;
      sub.textContent = `(Halte E: das Reh festhalten, noch ${Math.max(0, Math.ceil(5 - held))} s)`;
      if (held >= 5) { clearInterval(id); sub.textContent = ''; resolve('B'); }
    }, 50);
  });
  const finale = async (name) => {
    fade.classList.add('on');
    await wait(2.5);
    cineK.textContent = 'Kapitel 1';
    cineT.textContent = name;
    title.classList.remove('hidden');
    title.classList.add('show');
    await wait(3);
    end();
  };
  async function crashScene() {
    cancelChoice();   // die Abend-Frage ist jetzt egal
    hazard = true;
    await wait(2.5);
    await narr('Der Kombi steht auf dem Seitenstreifen. Der Motor läuft noch. Die Warnblinker färben den Hang rot und gelb.');
    await talk('Lukas', 'Scheiße. Scheiße. Hast du es gesehen?');
    await talk('Jonas', 'Ja. Ist es tot?');
    await talk('Lukas', 'Ich weiß nicht. Bleib im Auto.');
    await talk('Jonas', 'Ich schau mal nach.');
    await talk('Lukas', 'Nein! Wir fahren weiter. Wir fahren einfach weiter, Jonas!');
    // Jonas öffnet die Tür, der Spieler übernimmt die Kamera
    walking = true;
    walkPos = { x: 1.2, z: 0.3 };
    await narr('Jonas öffnet die Tür. Kalt, Laub, Dämmerung. WASD: gehen, Maus: umsehen.');
    await waitUntil(nearDeer);
    await talk('Lukas', 'Jonas, komm sofort zurück! Steig ein!');
    await talk('Jonas', 'Es lebt noch.');
    await talk('Lukas', 'Das ist nicht unsere Sache! Das ist nicht unsere Sache, verstehst du? Steig ein!');
    const choice = await waitHold();
    if (choice === 'A') {
      walkTarget = { x: 1.2, z: 0.3 };
      await waitUntil(() => Math.hypot(walkPos.x - 1.2, walkPos.z - 0.3) < 0.4);
      walkTarget = null;
      walking = false;
      hazard = false;
      await narr('Jonas steigt ein. Lukas startet den Motor und fährt los, ohne ein Wort.');
      await finale('Schwarzhalder Straße');
      return;
    }
    // B: das Tier stirbt, Jonas steht mit dem Rücken zum Auto
    hazard = false;
    await narr('Das Reh hört auf zu atmen. Jonas steht mit dem Rücken zum Auto.');
    await wait(2);
    // Erinnerungslücke: Schwarzbild, nur Atem und ein Knacken
    fade.classList.add('on');
    await wait(2.5);
    walking = false;
    sub.textContent = '(Hände, nass, Steine. Ein Geräusch wie Knacken.)';
    await wait(3);
    sub.textContent = '(Lukas, weit weg: „Jonas! JONAS!“)';
    await wait(3);
    sub.textContent = '';
    fade.classList.remove('on');
    await wait(1.5);
    await talk('Lukas', 'Was hast du da gemacht?');
    await talk('Jonas', 'Ich weiß nicht. Ich weiß es nicht.');
    await talk('Lukas', 'Du hast es fertiggemacht. Du hast es mit dem Stein…');
    await talk('Jonas', 'Wovon redest du?');
    await talk('Lukas', 'Vergiss es. Vergiss es einfach. Wir fahren zum Haus.');
    // Szene 3: im Auto kommt der Empfang kurz zurück, zwei Nachrichten
    await narr('Das Handy vibriert zweimal. Kurz hat es wieder Empfang.');
    showPhone('Mama: Seid ihr gut angekommen? Gertrud hat mir geschrieben, das Haus ist schon geheizt. Ruf mal an, wenn ihr Empfang habt. Hab dich lieb 💛');
    await wait(9);
    showPhone('Unbekannt: Ihr habt was mitgenommen, das nicht euch gehört.');
    await wait(5);
    showPhone('Unbekannt');                       // der Text ist weg, nur die Nummer bleibt
    await talk('Lukas', 'Wer schreibt dir?');
    await talk('Jonas', 'Irgendeine Nummer. Spam, glaub ich.');
    await talk('Lukas', 'Zeig mal.');
    await talk('Jonas', 'Es ist weg.');
    await talk('Lukas', 'Gut. Gut, dann vergiss es.');
    hidePhone();
    await narr('Lukas fährt in den Waldweg. Die Straße wird Schotter, das Auto schaukelt.');
    await narr('Haus Kiefernhain – 9 km');
    await finale('Schwarzhalder Straße');
  }

  const frame = () => {
    if (done) return;
    raf = requestAnimationFrame(frame);
    const now = performance.now();
    const dt = Math.min(0.5, (now - lastTime) / 1000);
    lastTime = now;
    elapsed += dt;

    // Licht: Sonnenuntergang, ab 17:00 langsam dunkler, Scheinwerfer ab 17:40
    const dark = Math.max(0, Math.min(1, (elapsed - clock(17, 0)) / (DARK_AT + 25 - clock(17, 0))));
    scene.background.copy(SKY_START).lerp(SKY_NIGHT, dark);
    scene.fog.color.copy(scene.background);
    sun.intensity = 1.0 * (1 - dark);
    amb.intensity = 0.8 - 0.5 * dark;
    if (!fired.lights && elapsed >= LIGHTS_AT) {
      fired.lights = true;
      onRadio(false); // Lukas macht die Musik aus
      if (onBottle) onBottle(); // die Wasserflasche rollt
    }
    const night = Math.min(1, Math.max(0, (elapsed - clock(17, 25)) / 20));
    headlight.intensity = 170 * Math.min(1, Math.max(0, (elapsed - LIGHTS_AT) / 3));

    // Kurve: die Außenwelt dreht sich um das Auto, bis die Landstraße geradeaus liegt
    const turnP = Math.min(1, Math.max(0, (elapsed - TURN_AT) / TURN_TIME));
    const ease = turnP * turnP * (3 - 2 * turnP);
    group.rotation.y = -Math.PI / 2 * ease;
    if (!laneOn && turnP >= 1) {
      laneOn = true;
      group.visible = false;   // Hauptstraße und Gegenverkehr sind weg
      lane.visible = true;
      speed = LANE_SPEED;
    }
    const roll = -0.04 * Math.sin(Math.PI * turnP); // Auto neigt sich in die Kurve

    // Fahrt: Straße, Mittelstreifen, Wald und Gegenverkehr ziehen nach hinten, leichtes Schwanken
    const sway = Math.sin(elapsed * 0.06) * 0.6;
    road.position.x = sway;
    laneRoad.position.x = sway;
    for (const d of dashes) {
      d.position.z += speed * dt;
      if (d.position.z > 12) d.position.z -= 30 * 22;
      d.position.x = sway;
    }
    for (const t of trees) {
      t.position.z += speed * dt;
      if (t.position.z > 12) t.position.z -= TREE_N * TREE_GAP;
      t.position.x = t.userData.side * t.userData.off;
    }
    for (const c of cars) {
      c.userData.z += (SPEED + 14) * dt; // sie kommen uns entgegen
      if (c.userData.z > 40) c.userData.z = -(260 + Math.random() * 200);
      c.position.z = c.userData.z;
      c.userData.spot.intensity = 80 * night;
    }
    for (const t of laneTrees) {
      t.position.z += speed * dt;
      if (t.position.z > 12) t.position.z -= LANE_N * LANE_GAP;
      t.position.x = t.userData.side * t.userData.off;
    }

    // Das Reh: steht auf der Straße, kommt mit der Fahrt näher, dann der Aufprall
    if (!fired.deer && elapsed >= DEER_AT) {
      fired.deer = true;
      deer.visible = true;
      narr('Ein Reh steht mitten auf der Straße, im Licht der Scheinwerfer.');
    }
    if (deer.visible) {
      if (!fired.hit && deer.position.z >= -1.8) {
        fired.hit = true;
        hitAt = elapsed;
        crashScene().catch(() => end());
      }
      if (hitAt !== null) {
        const k = Math.min(1, (elapsed - hitAt) / 0.8);
        deer.position.x = 0.7 + (4.2 - 0.7) * k;                    // fliegt in den Graben
        deer.position.z = -1.8 + 1.0 * k;
        deer.rotation.z = -1.4 * k;                                 // fällt zur Seite
        speed = Math.max(0, speed - 9 * dt);                        // Bremsen, bis das Auto steht
      }
      if (hitAt === null) deer.position.z += speed * dt;             // vor dem Aufprall rollt es mit der Fahrt
    }

    hazardLight.intensity = hazard ? (Math.sin(elapsed * 9) > 0 ? 4 : 0) : 0;

    // Szene 2: Jonas geht im Graben (WASD) oder läuft zurück zum Auto
    if (walking) {
      const sp = 2.2 * dt;
      let dx = 0, dz = 0;
      if (walkTarget) {
        const tx = walkTarget.x - walkPos.x, tz = walkTarget.z - walkPos.z;
        const len = Math.hypot(tx, tz) || 1, step = Math.min(sp, len);
        dx = (tx / len) * step;
        dz = (tz / len) * step;
      } else {
        if (keys.has('KeyW')) { dx -= Math.sin(yaw) * sp; dz -= Math.cos(yaw) * sp; }
        if (keys.has('KeyS')) { dx += Math.sin(yaw) * sp; dz += Math.cos(yaw) * sp; }
        if (keys.has('KeyA')) { dx -= Math.cos(yaw) * sp; dz += Math.sin(yaw) * sp; }
        if (keys.has('KeyD')) { dx += Math.cos(yaw) * sp; dz -= Math.sin(yaw) * sp; }
      }
      walkPos.x = Math.max(-1, Math.min(6, walkPos.x + dx));
      walkPos.z = Math.max(-5, Math.min(5, walkPos.z + dz));
    }

    // Kamera: Beifahrersitz, oder Jonas draußen (Augenhöhe stehend); nach dem Aufprall wackelt sie kurz
    const shake = hitAt !== null && elapsed - hitAt < 0.6 ? (0.6 - (elapsed - hitAt)) * 0.03 : 0;
    if (walking) {
      cam.position.set(walkPos.x, 1.5 + Math.sin(elapsed * 7) * 0.02, walkPos.z);
    } else {
      cam.position.set(0.45 + (Math.random() - 0.5) * shake, 1.15 + Math.sin(elapsed * 9) * 0.004, 0.1);
    }
    cam.rotation.set(pitch, yaw, roll, 'YXZ');


    renderer.render(scene, cam);
  };

  // Start: Radio an, Schwarz aus
  fade.classList.remove('on');
  onRadio(true);
  raf = requestAnimationFrame(frame);

  return { lock, togglePhone, stop: end };
}
