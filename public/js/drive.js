// Kapitel 1 · Szene 1 „Die Autofahrt“ (docs/story.md) als spielbare Fahrt.
// Du sitzt auf dem Beifahrersitz und schaust dich mit der Maus um. Die Zeiten der Story
// laufen in Echtzeit: 2,5 Sekunden pro Minute, 16:12 ist Sekunde 0.
// Jonas' Sätze sind Antwortmöglichkeiten (2 bis 3), Lukas antwortet darauf.
import * as THREE from 'three';
import { askChoice, cancelChoice } from './dialog.js';

const SPM = 2.5;
const clock = (h, m) => ((h - 16) * 60 + (m - 12)) * SPM;
const FADE_AT = clock(17, 48);   // Übergang: Fade-to-Black, Titel „Schwarzhalder Straße“
const DARK_AT = clock(17, 31);   // Dämmerung
const LIGHTS_AT = clock(17, 40); // Scheinwerfer an, Musik aus
const SPEED = 17;                // Meter pro Sekunde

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

// Ein Versuch, das Gefühl der Szene aufzubauen: Himmel, Licht und Wald wechseln langsam
export function startDrive({ renderer, camera, canvas, onEnd, onRadio, onBottle }) {
  const scene = new THREE.Scene();
  const group = new THREE.Group();
  scene.add(group);
  scene.background = new THREE.Color(0x6b5a48);
  scene.fog = new THREE.Fog(0x6b5a48, 10, 90);

  const amb = new THREE.HemisphereLight(0xffd9a8, 0x1a1410, 0.9);
  const sun = new THREE.DirectionalLight(0xffb070, 1.4);
  sun.position.set(-40, 8, -30);
  const head = new THREE.SpotLight(0xdfe8ff, 0, 70, 0.45, 0.4, 1.1);
  head.position.set(0, 0.9, -3.2);
  head.target.position.set(0, 0, -20);
  group.add(amb, sun, head, head.target);

  // Innenraum: Armaturenbrett, Lenkrad, Lukas' Hand, Dachhimmel, Säulen
  const trim = new THREE.MeshStandardMaterial({ color: 0x161310, roughness: 0.9 });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); group.add(m); return m; };
  add(new THREE.BoxGeometry(2.4, 0.45, 0.8), trim, 0, 0.9, -1.25);          // Armaturenbrett
  add(new THREE.BoxGeometry(2.4, 0.9, 0.12), trim, 0, 1.35, -0.6);          // Ablage
  add(new THREE.BoxGeometry(2.6, 0.12, 3.4), trim, 0, 1.75, -0.5);          // Dachhimmel
  add(new THREE.BoxGeometry(0.12, 1.6, 0.12), trim, -1.25, 1.0, -1.2);      // linke Säule
  add(new THREE.BoxGeometry(0.12, 1.6, 0.12), trim, 1.25, 1.0, -1.2);       // rechte Säule
  const wheel = add(new THREE.TorusGeometry(0.2, 0.025, 8, 24), trim, -0.45, 1.05, -0.92);
  wheel.rotation.x = -1.1;
  add(new THREE.BoxGeometry(0.14, 0.1, 0.16), new THREE.MeshStandardMaterial({ color: 0x3a2a22 }), -0.45, 1.02, -0.85); // Lukas' Hand
  add(new THREE.SphereGeometry(0.14, 12, 10), new THREE.MeshStandardMaterial({ color: 0x3a2a22 }), -0.45, 1.25, 0.25); // Lukas' Kopf
  add(new THREE.BoxGeometry(0.5, 0.6, 0.45), trim, -0.45, 0.95, 0.25);     // Lukas' Schultern

  // Straße, Mittelstreifen und Bäume ziehen vorbei (sie werden recycelt)
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x1a1d20, roughness: 1 });
  const road = new THREE.Mesh(new THREE.PlaneGeometry(6, 300), asphalt);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, -100);
  group.add(road);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x14180f, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.01;
  group.add(ground);

  const dashes = [];
  const dashMat = new THREE.MeshStandardMaterial({ color: 0x9c9060 });
  for (let i = 0; i < 14; i++) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.01, 2), dashMat);
    d.position.set(0, 0.02, -i * 22 + 10);
    group.add(d);
    dashes.push(d);
  }
  const trees = [];
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x2a1f16 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x0d1d12 });
  for (let i = 0; i < 60; i++) {
    const t = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 5, 6), barkMat);
    trunk.position.y = 2.5;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.8, 5, 7), leafMat);
    crown.position.y = 6;
    t.add(trunk, crown);
    t.userData.side = i % 2 ? 1 : -1;
    t.userData.off = 5 + Math.random() * 14;
    t.position.z = -i * 4.6 + 10;
    group.add(t);
    trees.push(t);
  }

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
  let fired = { lights: false, fade: false, title: false };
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
  const onKey = (e) => { if (e.code === 'KeyQ' && !e.repeat) togglePhone(); };
  document.addEventListener('keydown', onKey);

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
    await until(clock(17, 40));
    await choose(DIALOGS.quiet);
    await choose(DIALOGS.scared);
  }
  script();

  const end = () => {
    done = true;
    cancelAnimationFrame(raf);
    cancelChoice();
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('keydown', onKey);
    document.exitPointerLock?.();
    onRadio(false);
    phone.classList.add('hidden');
    title.classList.remove('show');
    sub.textContent = '';
    setTimeout(() => fade.classList.remove('on'), 1500); // Schwarz löst sich über der Waldszene auf
    scene.remove(group);
    intro.classList.remove('drive');
    intro.querySelector('.hint').classList.remove('hidden');
    onEnd();
  };

  const frame = () => {
    if (done) return;
    raf = requestAnimationFrame(frame);
    const now = performance.now();
    const dt = Math.min(0.5, (now - lastTime) / 1000);
    lastTime = now;
    elapsed += dt;

    // Licht und Himmel: Dämmerung ab 17:31, Scheinwerfer ab 17:40
    const dark = Math.max(0, Math.min(1, (elapsed - DARK_AT) / 25));
    scene.background.copy(new THREE.Color(0x6b5a48).lerp(new THREE.Color(0x0a0d12), dark));
    scene.fog.color.copy(scene.background);
    sun.intensity = 1.4 * (1 - dark);
    amb.intensity = 0.9 - 0.6 * dark;
    if (!fired.lights && elapsed >= LIGHTS_AT) {
      fired.lights = true;
      head.intensity = 60;
      onRadio(false); // Lukas macht die Musik aus
      if (onBottle) onBottle(); // die Wasserflasche rollt
    }

    // Fahrt: Straße, Mittelstreifen und Bäume ziehen nach hinten, ganz leichtes Schwanken
    const sway = Math.sin(elapsed * 0.06) * 0.8;
    road.position.x = sway;
    for (const d of dashes) {
      d.position.z += SPEED * dt;
      if (d.position.z > 12) d.position.z -= 14 * 22;
      d.position.x = sway;
    }
    for (const t of trees) {
      t.position.z += SPEED * dt;
      if (t.position.z > 12) t.position.z -= 60 * 4.6;
      t.position.x = t.userData.side * t.userData.off;
    }

    // Kamera: Beifahrersitz, Blick nach vorn oder zur Seite
    camera.position.set(0.45, 1.15 + Math.sin(elapsed * 9) * 0.004, 0.1);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');

    // Ende: Fade-to-Black, Titel, dann die Waldszene
    if (!fired.fade && elapsed >= FADE_AT) {
      fired.fade = true;
      fade.classList.add('on');
    }
    if (!fired.title && elapsed >= FADE_AT + 2.5) {
      fired.title = true;
      cineK.textContent = 'Kapitel 1';
      cineT.textContent = 'Schwarzhalder Straße';
      title.classList.remove('hidden');
      title.classList.add('show');
      sub.textContent = '';
    }
    if (elapsed >= FADE_AT + 8) {
      end();
      return;
    }

    renderer.render(scene, camera);
  };

  // Start: Radio an, Schwarz aus
  fade.classList.remove('on');
  onRadio(true);
  raf = requestAnimationFrame(frame);

  return { lock, togglePhone, stop: end };
}
