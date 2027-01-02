import * as THREE from 'three';
import { CHAPTERS, isUnlocked, completeChapter } from './chapters.js';
import { buildWorld } from './world.js';
import { audioInit, audioLevels, audioSound, audioHeart, audioMusic, audioOneShot, audioRadio } from './audio.js';

const MESSAGE_SOUND = '/assets/audio/message.mp3';

// Neue Handy-Nachricht: kommt in die Liste und klingelt kurz
function receiveMessage(text) {
  game.messages.push(text);
  audioOneShot(MESSAGE_SOUND, 0.9);
}
import { Rain } from './rain.js';
let rain = null;
import { SCRIPTS } from './script.js';

const APP_VERSION = '0.3.5';
// Neueste Veröffentlichung auf GitHub. Bei einem privaten Repo liefert das nichts (kein Fehler für den Spieler).
const UPDATE_API = 'https://api.github.com/repos/jmatthiesen-stack/horror-game/releases/latest';
import { Player } from './player.js';
import { Stalker } from './enemy.js';
import { Mic, micZone } from './mic.js';
import { Net } from './net.js';
import { makeFigure, makeCompanion, LOOK_LUKAS, LOOK_JONAS } from './figure.js';
import { startDrive } from './drive.js';
import { askChoice, cancelChoice } from './dialog.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { AfterimagePass } from 'three/addons/postprocessing/AfterimagePass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Modelle aus Blender (blender/make_van.py und blender/make_props.py).
// Fehlt eine Datei, bleiben die einfachen Boxen aus world.js.
const models = { van: null, cabin: null, trees: null, car: null, lukas: null, notebook: null }; // notebook = Laptop
const loader = new GLTFLoader();
const loadGltf = (url) => new Promise((res) => loader.load(url, (g) => res(g.scene), undefined, () => res(null)));
// Die Figur-Datei bringt Boden und Kugel aus der Quelldatei mit: die blenden wir aus
const loadClean = async (url) => {
  const s = await loadGltf(url);
  s?.traverse((o) => { if (o.isMesh && /^(Icosphere|Plane)/.test(o.name)) o.visible = false; });
  return s;
};
const modelsReady = Promise.all([
  loadGltf('/assets/van.glb'),
  loadGltf('/assets/cabin.glb'),
  loadGltf('/assets/trees.glb'),
  loadClean('/assets/car.glb'),
  loadClean('/assets/lukas.glb'),
  loadClean('/assets/notebook.glb'),
]).then(([van, cabin, treeScene, car, lukas, notebook]) => {
  models.van = van;
  models.cabin = cabin;
  models.car = car;
  models.lukas = lukas;
  models.notebook = notebook;
  if (treeScene) {
    const a = treeScene.getObjectByName('Kiefer_A'), b = treeScene.getObjectByName('Kiefer_B');
    if (a && b) models.trees = [a, b];
  }
});
// Gesamtes Modell-Paket nur dann benutzen, wenn alles geladen ist (sonst alle Boxen, damit alle Clients gleich aussehen)
const loadedModels = () => (qual().models && models.van && models.cabin && models.trees ? models : null);

const FLY_SEC = 16; // Länge des Kameraflugs zu Beginn jedes Kapitels

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const mic = new Mic();

const SCREENS = ['menu', 'chapterSel', 'multi', 'lobby', 'settings', 'credits', 'intro'];
const input = { forward: false, back: false, left: false, right: false, sprint: false, voice: false };
const KEYMAP = {
  KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyV: 'voice',
};

// Einstellungen (im Browser gespeichert)
const SETTINGS_KEY = 'bw.settings';
// Grafikstufen: Auflösung, Nebel, Unschärfe und 3D-Modelle
const QUALITY = {
  hoch: { pixel: 2, blur: true, models: true, fog: [8, 50] },
  mittel: { pixel: 1.25, blur: true, models: true, fog: [8, 42] },
  kartoffel: { pixel: 0.5, blur: false, models: false, fog: [5, 26] },
};
const DEFAULT_SETTINGS = { sens: 1, subs: true, blur: true, bright: 1, quality: 'hoch', server: '', master: 0.8, music: 0.7, effects: 0.8, invert: false, subSize: 'normal', colorblind: false, micSens: 1, streamer: false };
const qual = () => QUALITY[settings.quality] || QUALITY.hoch;

function loadSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}
const settings = loadSettings();
let composer = null;
let blurPass = null;
const lastCamPos = new THREE.Vector3();
const lastCamQuat = new THREE.Quaternion();
let blurAmt = 0;

// Helligkeit und Grafikstufe anwenden (auch während des Spiels)
function applyDisplay() {
  document.body.style.filter = `brightness(${settings.bright})`;
  $('subtitle').style.fontSize = settings.subSize === 'gross' ? '26px' : '';
  document.body.classList.toggle('cb', !!settings.colorblind);
  mic.gain = settings.micSens;
  if (!renderer) return;
  const q = qual();
  const pr = Math.min(window.devicePixelRatio, q.pixel);
  renderer.setPixelRatio(pr);
  if (composer) composer.setPixelRatio(pr);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  if (composer) composer.setSize(window.innerWidth, window.innerHeight);
  if (scene?.fog) {
    scene.fog.near = q.fog[0];
    scene.fog.far = q.fog[1];
  }
}

// Rendert ein Bild; die Unschärfe folgt der Geschwindigkeit der Kamera (Gehen, Rennen, Umsehen, Flug)
function renderFrame(dt) {
  if (rain) {
    rain.mesh.visible = !!qual().models; // bei Kartoffelgrafik aus
    if (rain.mesh.visible && dt > 0) rain.update(dt, camera.position);
  }
  let target = 0;
  if (settings.blur && qual().blur && dt > 0) {
    const move = camera.position.distanceTo(lastCamPos) / dt;   // Meter pro Sekunde
    const turn = camera.quaternion.angleTo(lastCamQuat) / dt;   // Radiant pro Sekunde
    target = Math.min(0.85, move * 0.05 + turn * 0.12);
  }
  lastCamPos.copy(camera.position);
  lastCamQuat.copy(camera.quaternion);
  blurAmt += (target - blurAmt) * 0.2;
  // Ruhiges Bild ohne Unschärfe: direkt rendern, das spart den Nachbearbeitungs-Durchgang
  if (blurAmt < 0.002 && target === 0) {
    blurAmt = 0;
    renderer.render(scene, camera);
    return;
  }
  blurPass.enabled = true;
  blurPass.uniforms['damp'].value = blurAmt;
  composer.render();
}
function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* egal */
  }
}


let renderer, scene, camera, root, player;
let net = null;          // Serververbindung; null = alleine spielen
let lobby = null;        // letzter bekannter Lobby-Stand
let selectedChapter = 1;

const game = {
  active: false,
  paused: false,
  chapter: 2,
  world: null,
  enemy: null,
  target: null,           // gerade anvisierbares Objekt
  remotes: new Map(),     // id -> { group, target, yaw, data }
  stateTimer: 0,
  enemyTimer: 0,
  pendingCaught: [],
  elapsed: 0,
  subtitleT: 0,
  subtitlePrio: 0,
  graceT: 0, // Sekunden am Kapitelanfang, in denen der Gegner noch nicht jagt
  messages: [],           // Handy-Nachrichten (kommen mit der Story)
};

// Was der Spieler über die Kapitel hinweg bei sich hat (wird bei „Neues Spiel“ zurückgesetzt)
const story = { shovel: false, stone: false, buried: false };

const myId = () => (net && net.id) || 'solo';
const isHost = () => !net || net.isHost;
const setMsg = (id, text) => { $(id).textContent = text; };
const readName = () => ($('name').value.trim() || 'Spieler').slice(0, 16);

// =====================================================================
// Aufbau
// =====================================================================
function initThree() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c131c);
  scene.fog = new THREE.Fog(0x0c131c, 8, 50); // etwas heller als Schwarz, damit der Wald Tiefe hat

  camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 200);
  scene.add(camera); // Kamera muss im Szenegraph sein, damit die Taschenlampe an ihr hängt

  scene.add(new THREE.HemisphereLight(0x3d4f70, 0x0b0b08, 0.6));
  const moon = new THREE.DirectionalLight(0x8aa0c8, 0.5);
  moon.position.set(-30, 60, 20);
  scene.add(moon);
  rain = new Rain(scene);
  // Sichtbarer Mond am Himmel (ohne Nebel, damit er nicht im Dunst verschwindet)
  const moonDisc = new THREE.Mesh(
    new THREE.SphereGeometry(4, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xdfe8ff, fog: false })
  );
  moonDisc.position.set(60, 75, -120);
  scene.add(moonDisc);

  // Bewegungsunschärfe: Nachleuchten der letzten Bilder, je schneller man sich bewegt
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  blurPass = new AfterimagePass(0);
  blurPass.enabled = settings.blur;
  composer.addPass(blurPass);
  // Farbumwandlung (sRGB, Tonwertkurve) am Ende: ohne sie wirkt das Bild im Blur-Pfad zu dunkel
  composer.addPass(new OutputPass());

  root = new THREE.Group();
  scene.add(root);
  player = new Player(camera);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    applyDisplay();
  });
}

function initUI() {
  const q = new URLSearchParams(location.search).get('lobby');
  if (q) {
    $('code').value = q.toUpperCase().slice(0, 5);
    showScreen('multi');
  }

  // Ton startet beim ersten Klick oder Tastendruck (Browser-Regel)
  document.addEventListener('pointerdown', () => audioInit(settings), { once: true });
  document.addEventListener('keydown', () => audioInit(settings), { once: true });

  // ----- Hauptmenü -----
  $('btnNew').onclick = () => {
    Object.assign(story, { shovel: false, stone: false, buried: false });
    goFromMenu(MENU_CAM.newGame, openChapterSelect);
  };
  $('btnContinue').onclick = () => goFromMenu(MENU_CAM.newGame, openChapterSelect);
  $('btnLoad').onclick = () => setMsg('menuMsg', 'Kein eigener Speicherstand nötig: Der Fortschritt wird automatisch gespeichert, freigeschaltete Kapitel bleiben erhalten.');
  $('btnMulti').onclick = () => goFromMenu(MENU_CAM.multi, () => { setMsg('multiMsg', ''); showScreen('multi'); });
  $('btnSettings').onclick = () => goFromMenu(MENU_CAM.settings, openSettings);
  $('btnMore').onclick = () => $('tab-steuerung').classList.toggle('hidden');
  $('btnCredits').onclick = () => goFromMenu(MENU_CAM.credits, () => showScreen('credits'));
  $('btnExit').onclick = () => {
    if (window.desktop) window.desktop.quit();
    else setMsg('menuMsg', 'Schließe einfach den Browser-Tab, um das Spiel zu beenden.');
  };

  // ----- Kapitelauswahl (alleine) -----
  $('btnChapterStart').onclick = () => {
    if (!canPlay(selectedChapter, 'chapterMsg')) return;
    net = null;
    startChapter(selectedChapter);
  };
  $('btnBackChapters').onclick = () => showMenu();

  // ----- Mehrspieler -----
  $('btnCreate').onclick = async () => {
    try {
      const n = await connectNet(readName());
      n.send({ t: 'create', name: readName(), chapter: 1 });
    } catch (e) {
      setMsg('multiMsg', e.message);
    }
  };
  $('btnJoin').onclick = async () => {
    const code = $('code').value.trim().toUpperCase();
    if (!code) return setMsg('multiMsg', 'Bitte einen Lobby-Code eingeben.');
    try {
      const n = await connectNet(readName());
      n.send({ t: 'join', code, name: readName() });
    } catch (e) {
      setMsg('multiMsg', e.message);
    }
  };
  $('btnBackMulti').onclick = () => showMenu();

  // ----- Lobby -----
  $('btnStart').onclick = () => {
    if (net && net.isHost) net.send({ t: 'start' });
  };
  $('btnLeave').onclick = () => {
    if (net) net.close();
    net = null;
    lobby = null;
    showMenu('Lobby verlassen.');
  };

  // ----- Einstellungen -----
  for (const key of ['master', 'music', 'effects']) {
    $(key).oninput = () => {
      settings[key] = Number($(key).value);
      $(key + 'Val').textContent = Math.round(settings[key] * 100) + ' %';
      audioLevels(settings);
      saveSettings();
    };
  }
  $('streamer').onchange = () => {
    settings.streamer = $('streamer').checked;
    audioLevels(settings);
    saveSettings();
  };
  $('cb').onchange = () => {
    settings.colorblind = $('cb').checked;
    applyDisplay();
    saveSettings();
  };
  $('subSize').onchange = () => {
    settings.subSize = $('subSize').value;
    applyDisplay();
    saveSettings();
  };
  $('invert').onchange = () => {
    settings.invert = $('invert').value === '1';
    saveSettings();
  };
  $('btnReset').onclick = () => {
    Object.assign(settings, DEFAULT_SETTINGS);
    saveSettings();
    applyDisplay();
    audioLevels(settings);
    openSettings();
  };
  $('btnApply').onclick = () => {
    saveSettings();
    showMenu('Einstellungen gespeichert.');
  };
  $('sens').oninput = () => {
    settings.sens = Number($('sens').value);
    $('sensVal').textContent = settings.sens.toFixed(1);
    saveSettings();
  };
  $('server').onchange = () => {
    settings.server = $('server').value.trim();
    saveSettings();
  };
  $('blur').onchange = () => {
    settings.blur = $('blur').checked;
    saveSettings();
  };
  $('bright').oninput = () => {
    settings.bright = Number($('bright').value);
    $('brightVal').textContent = Math.round(settings.bright * 100) + ' %';
    applyDisplay();
    saveSettings();
  };
  $('quality').onchange = () => {
    settings.quality = $('quality').value;
    applyDisplay();
    saveSettings();
  };
  for (const t of document.querySelectorAll('.tab')) {
    t.onclick = () => {
      for (const x of document.querySelectorAll('.tab')) x.classList.toggle('sel', x === t);
      for (const id of ['tab-grafik', 'tab-steuerung']) $(id).classList.toggle('hidden', id !== t.dataset.tab);
    };
  }

  for (const li of document.querySelectorAll('.lp-files li')) {
    li.addEventListener('click', () => showLaptopFile(Number(li.dataset.file)));
  }

  // Menü: Mausversatz und Pfeiltasten
  document.addEventListener('mousemove', (e) => {
    if ($('menu').classList.contains('hidden')) return;
    const x = e.clientX / window.innerWidth - 0.5;
    const y = e.clientY / window.innerHeight - 0.5;
    $('menuStage').style.transform = `translate(${-x * 14}px, ${-y * 8}px) scale(1.02)`;
  });
  document.addEventListener('keydown', (e) => {
    if ($('menu').classList.contains('hidden')) return;
    const btns = [...document.querySelectorAll('.menu-nav button')];
    const i = btns.indexOf(document.activeElement);
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
      e.preventDefault();
      const d = e.code === 'ArrowDown' ? 1 : -1;
      const next = btns[(i + d + btns.length) % btns.length] || btns[0];
      next.focus();
    }
  });
  $('micSens').oninput = () => {
    settings.micSens = Number($('micSens').value);
    mic.gain = settings.micSens;
    $('micSensVal').textContent = Math.round(settings.micSens * 100) + ' %';
    saveSettings();
  };
  // Live-Anzeige in den Einstellungen, damit man das Mikrofon einstellen kann
  setInterval(() => {
    if (!mic.enabled || $('tab-steuerung').classList.contains('hidden')) return;
    const lv = mic.update();
    const t = $('micTest');
    t.style.width = `${lv * 100}%`;
    t.dataset.zone = micZone(lv);
  }, 60);
  $('subs').onchange = () => {
    settings.subs = $('subs').checked;
    saveSettings();
    if (!settings.subs) $('subtitle').textContent = '';
  };
  $('btnMic').onclick = async () => {
    const ok = await mic.enable();
    setMsg('micMsg', ok
      ? 'Mikrofon aktiv. Sprich leise, dann hört dich der Wald nicht.'
      : `Kein Mikrofon (${mic.error}). Halte V zum Sprechen.`);
  };
  $('btnBackSettings').onclick = () => showMenu();
  $('btnBackCredits').onclick = () => showMenu();

  // ----- Zwischensequenz -----
  $('intro').addEventListener('click', () => drive?.lock());

  // ----- Pause / Spiel -----
  // Weiter setzt das Spiel sofort fort. Der Mausfang kann fehlschlagen (Electron, Linux, Fenster ohne Fokus),
  // dann spielt man eben ohne Mausfang weiter und klickt ins Bild. Vorher blieb der Bildschirm "Bereit?" stehen.
  $('btnResume').onclick = () => {
    game.paused = false;
    $('pause').classList.add('hidden');
    canvas.requestPointerLock?.();
  };
  document.addEventListener('pointerlockerror', () => {
    if (game.active) say('Die Maus konnte nicht gefangen werden. Klicke ins Bild, um umzusehen.', 5, 2);
  });
  $('btnQuit').onclick = () => {
    exitGame(false);
    showMenu();
  };
  canvas.addEventListener('click', () => {
    if (game.cine) return endFlyover();
    if (game.active && !document.pointerLockElement) canvas.requestPointerLock();
  });

  // Tastatur im Spiel
  document.addEventListener('keydown', (e) => {
    if (isIntroVisible()) return; // Fahrt: Q für das Handy steuert drive.js selbst
    if (game.cine) {
      if (['Enter', 'Space', 'Escape'].includes(e.code)) endFlyover();
      return;
    }
    if (game.laptopOpen) {
      laptopKey(e);
      return;
    }
    if (game.choice && game.active && !game.paused && pickChoice(e.code)) return;
    if (!game.active || game.paused) return;
    if (KEYMAP[e.code]) input[KEYMAP[e.code]] = true;
    if (e.repeat) return;
    switch (e.code) {
      case 'KeyE': interact(); break;
      case 'KeyF':
        if (!player.hidden && !player.phoneOpen && player.battery > 0) player.flashOn = !player.flashOn;
        break;
      case 'KeyQ':
        player.phoneOpen = !player.phoneOpen;
        refreshPhone();
        break;
      case 'KeyC':
        if (!player.hidden) player.crouch = !player.crouch;
        break;
      case 'KeyR': reloadBattery(); break;
      case 'KeyG': dropBag(); break;
    }
  });
  document.addEventListener('keyup', (e) => {
    if (KEYMAP[e.code]) input[KEYMAP[e.code]] = false;
  });
  window.addEventListener('blur', () => { for (const k in input) input[k] = false; });

  // Maus (mit Empfindlichkeit aus den Einstellungen)
  document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas) {
      player.look(e.movementX * settings.sens, e.movementY * settings.sens * (settings.invert ? -1 : 1));
    }
  });

  // Pause, sobald der Mauszeiger frei wird (Escape)
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    if (locked) {
      game.paused = false;
      $('pause').classList.add('hidden');
    } else if (game.active) {
      game.paused = true;
      for (const k in input) input[k] = false;
      $('pauseTitle').textContent = 'Pause';
      $('pause').classList.remove('hidden');
    }
  });
}

// =====================================================================
// Bildschirme und Menüs
// =====================================================================
function showScreen(name) {
  for (const s of SCREENS) $(s).classList.toggle('hidden', s !== name);
  $('hud').classList.toggle('hidden', name !== 'game');
  canvas.classList.toggle('hidden', name !== 'game');
}

// Kamerafahrten im Hauptmenü: dasselbe Bild, nur Zoom und Verschiebung (kein neues Bild)
// origin: Punkt im Bild, auf den die Kamera zufährt. Beim Neuen Spiel ist das der Fluchtpunkt der Straße.
const MENU_CAM = {
  newGame: { origin: '60% 45%', to: 'scale(3.2)', dur: 3600, easing: 'cubic-bezier(0.55, 0, 0.3, 1)', fade: true },
  settings: { origin: '75% 35%', to: 'scale(1.15)', dur: 1400, easing: 'ease-in-out' },
  credits: { origin: '50% 50%', to: 'scale(1.06) translate(-2%, 0)', dur: 1200, easing: 'ease-in-out' },
  multi: { origin: '50% 90%', to: 'scale(1.1)', dur: 1200, easing: 'ease-in-out', fade: true },
};
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let menuBusy = false;

// Kamerafahrt, danach (optional) ausblenden, dann das nächste Fenster zeigen
async function goFromMenu(cam, next) {
  if (menuBusy) return;
  menuBusy = true;
  const stage = $('menuStage');
  try {
    if (!REDUCED_MOTION) {
      await stage.animate(
        [{ transform: 'scale(1)', transformOrigin: cam.origin }, { transform: cam.to, transformOrigin: cam.origin }],
        { duration: cam.dur, easing: cam.easing, fill: 'forwards' },
      ).finished;
      if (cam.fade) await stage.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: 'forwards' }).finished;
    }
  } catch { /* Animation wurde abgebrochen */ }
  stage.getAnimations().forEach((a) => a.cancel());
  menuBusy = false;
  next();
}

function showMenu(msg = '') {
  showScreen('menu');
  setMsg('menuMsg', msg);
  $('menuStage').getAnimations().forEach((a) => a.cancel());
  $('menuStage').style.transform = '';
  $('btnNew').focus({ preventScroll: true });
}

function isIntroVisible() {
  return !$('intro').classList.contains('hidden');
}

function renderChapters(container, selected, onPick) {
  container.innerHTML = '';
  for (const c of CHAPTERS) {
    const b = document.createElement('button');
    b.className = 'chapter-btn' + (c.id === selected ? ' sel' : '') + (isUnlocked(c.id) ? '' : ' locked');
    const tag = c.playable ? '' : ' <i>(folgt)</i>';
    b.innerHTML = `<small>Kapitel ${c.id}</small>${c.title}${tag}`;
    b.addEventListener('click', () => onPick(c.id));
    container.appendChild(b);
  }
}

function openChapterSelect() {
  showScreen('chapterSel');
  setMsg('chapterMsg', '');
  refreshChapterSelect();
}

function refreshChapterSelect() {
  renderChapters($('chapterGrid'), selectedChapter, (id) => {
    if (!isUnlocked(id)) return setMsg('chapterMsg', 'Noch gesperrt. Schließe zuerst das vorherige Kapitel ab.');
    selectedChapter = id;
    setMsg('chapterMsg', '');
    refreshChapterSelect();
  });
  $('chapterDesc').textContent = CHAPTERS[selectedChapter - 1].desc;
}

function openSettings() {
  showScreen('settings');
  $('sens').value = settings.sens;
  $('sensVal').textContent = settings.sens.toFixed(1);
  $('subs').checked = settings.subs;
  $('blur').checked = settings.blur;
  $('bright').value = settings.bright;
  $('brightVal').textContent = Math.round(settings.bright * 100) + ' %';
  $('quality').value = settings.quality;
  for (const key of ['master', 'music', 'effects']) {
    $(key).value = settings[key];
    $(key + 'Val').textContent = Math.round(settings[key] * 100) + ' %';
  }
  $('invert').value = settings.invert ? '1' : '0';
  $('subSize').value = settings.subSize;
  $('cb').checked = !!settings.colorblind;
  $('streamer').checked = !!settings.streamer;
  $('micSens').value = settings.micSens;
  $('micSensVal').textContent = Math.round(settings.micSens * 100) + ' %';
  $('tab-steuerung').classList.add('hidden');
  $('server').value = settings.server || '';
  setMsg('micMsg', '');
}

function refreshLobbyChapters() {
  if (!lobby) return;
  renderChapters($('lobbyChapters'), lobby.chapter, (id) => {
    if (!net || !net.isHost) return setMsg('lobbyMsg', 'Nur der Host wählt das Kapitel.');
    if (!isUnlocked(id)) return setMsg('lobbyMsg', 'Dieses Kapitel ist noch gesperrt.');
    net.send({ t: 'chapter', chapter: id });
  });
}

function renderLobby() {
  if (!lobby || !net) return;
  $('lobbyCode').textContent = lobby.code;
  $('gameLink').textContent = `${location.origin}/?lobby=${lobby.code}`;
  const ul = $('playerList');
  ul.innerHTML = '';
  for (const p of lobby.players) {
    const li = document.createElement('li');
    li.textContent = p.name + (p.id === lobby.hostId ? ' (Host)' : '') + (p.id === net.id ? ' – du' : '');
    ul.appendChild(li);
  }
  $('btnStart').classList.toggle('hidden', !net.isHost);
  refreshLobbyChapters();
}

function canPlay(ch, msgId) {
  const c = CHAPTERS[ch - 1];
  if (!isUnlocked(ch)) {
    setMsg(msgId, 'Noch gesperrt. Schließe zuerst das vorherige Kapitel ab.');
    return false;
  }
  if (!c.playable) {
    setMsg(msgId, `${c.title} ist noch nicht verfügbar.`);
    return false;
  }
  return true;
}

// =====================================================================
// Netzwerk
// =====================================================================
function connectNet() {
  if (net && net.ws) return Promise.resolve(net);
  const n = new Net({
    onLobby,
    onStart,
    onEnd,
    onState,
    onEnemy,
    onLeft,
    onError: (m) => setMsg(lobby ? 'lobbyMsg' : 'multiMsg', m),
    onClose: () => {
      net = null;
      lobby = null;
      if (game.active) exitGame(false);
      showMenu('Verbindung zum Server verloren.');
    },
  });
  return n.connect(settings.server || '').then(() => {
    net = n;
    return n;
  });
}

function onLobby(l) {
  lobby = l;
  if (game.active) return;
  showScreen('lobby');
  renderLobby();
}

function onStart(chapter) {
  if (!CHAPTERS[chapter - 1]?.playable) return setMsg('lobbyMsg', 'Dieses Kapitel ist noch nicht verfügbar.');
  startChapter(chapter);
}

function onEnd() {
  completeChapter(game.chapter);
  const keep = !!net;
  exitGame(keep);
  if (keep) {
    showScreen('lobby');
    renderLobby();
    setMsg('lobbyMsg', 'Kapitel abgeschlossen. Das nächste Kapitel ist freigeschaltet.');
  } else {
    showMenu('Kapitel abgeschlossen. Das nächste Kapitel ist freigeschaltet.');
  }
}

// Wo Lukas in der Story steht (Kapitel 4 Küche, Kapitel 5 Kamin, Kapitel 7 am Steinbecken liegend)
function placeCompanion(ch) {
  const c = game.companion;
  if (!c) return;
  // Kapitel 4: in der Küche, am Tisch, schaut zur Arbeitsplatte
  if (ch === 4) c.setStatic(12.6, -20.7, Math.PI / 2);
  // Kapitel 5: am Kamin, schaut zum Feuer
  else if (ch === 5) c.setStatic(20.3, -20.5, -Math.PI / 2);
  else if (ch === 7) c.setStatic(-11.5, -24.2, 0, true);
  else c.setFollow();
}

function getRemote(id) {
  let r = game.remotes.get(id);
  if (!r) {
    const group = new THREE.Group();
    if (models.lukas) {
      // Der andere Mensch: der Host ist Jonas, der andere Spieler ist Lukas
      const hostIsOther = net?.lobby?.hostId === id;
      group.add(makeFigure(models.lukas, hostIsOther ? LOOK_JONAS : LOOK_LUKAS));
    } else {
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.26, 0.9, 4, 8),
        new THREE.MeshStandardMaterial({ color: 0x6d7f93, roughness: 1 }),
      );
      body.position.y = 0.95;
      group.add(body);
    }
    root.add(group);
    r = { group, target: new THREE.Vector3(), yaw: 0, data: null };
    game.remotes.set(id, r);
  }
  return r;
}

function onState(id, data) {
  if (!game.active) return;
  const r = getRemote(id);
  r.target.set(data.x, 0, data.z);
  r.yaw = data.yaw;
  r.data = data;
}

function onEnemy(data) {
  if (!game.active || isHost()) return;
  game.enemy.applySnapshot(data);
  if (data.caught && data.caught.includes(myId())) onCaught();
}

function onLeft(id) {
  const r = game.remotes.get(id);
  if (r) {
    root.remove(r.group);
    game.remotes.delete(id);
  }
}

function remoteHumans() {
  const list = [];
  for (const [id, r] of game.remotes) if (r.data) list.push({ id, ...r.data });
  return list;
}

function myStateData() {
  const f = player.fwd();
  return {
    x: player.pos.x, z: player.pos.z, yaw: player.yaw,
    crouch: player.crouch, hidden: player.hidden, noise: player.noise, mic: player.mic,
    flashOn: player.flashOn, fx: f.x, fz: f.z,
  };
}

// =====================================================================
// Kapitel
// =====================================================================
// Kapitel 1 ist eine Zwischensequenz, danach beginnt Kapitel 2 als Spielwelt.
let chapterStarting = false;
// Vor dem Start die 3D-Modelle abwarten (höchstens 10 s), damit die Welt nicht als Kegel-Notlösung startet
async function startChapter(ch) {
  if (chapterStarting) return;
  if (ch === 1) return startIntro();
  chapterStarting = true;
  try {
    if (qual().models && !loadedModels()) {
      setMsg('chapterMsg', 'Welt wird geladen …');
      await Promise.race([modelsReady, new Promise((r) => setTimeout(r, 10000))]);
      setMsg('chapterMsg', '');
    }
    startGame(ch);
  } finally {
    chapterStarting = false;
  }
}

// Kapitel 1: die Fahrt (drive.js). Am Ende geht es in den Wald, also Kapitel 2.
let drive = null;
function startIntro() {
  showScreen('intro');
  drive = startDrive({
    renderer, camera, canvas,
    onRadio: audioRadio,
    onBottle: () => audioSound('noise'),
    onEnd: () => {
      drive = null;
      completeChapter(1);
      startGame(2);
    },
  });
}

function startGame(chapter) {
  game.chapter = chapter;
  audioMusic(true);
  game.active = true;
  game.paused = true; // Start mit Pause-Fenster ("Bereit?"), Klick startet
  game.elapsed = 0;
  game.graceT = 15;
  game.laptopUnlocked = false;
  game.choice = null;
  game.endingT = 0;
  hideChoiceUI(); // Ankommen, Umsehen, erst dann jagt der Gegner
  game.messages = [];
  game.remotes.clear();
  game.pendingCaught = [];
  game.target = null;
  game.stateTimer = 0;
  game.enemyTimer = 0;
  root.clear();

  const useModels = loadedModels();
  game.world = buildWorld(root, chapter, useModels);
  // Lukas als Begleiter (nur Einzelspiel; im Mehrspieler spielt ein Mensch Lukas)
  game.companion = null;
  if (!net && useModels?.lukas) {
    game.companion = makeCompanion(root, makeFigure(useModels.lukas, LOOK_LUKAS));
    placeCompanion(chapter);
  }
  if (useModels) {
    const van = useModels.van.clone();
    // Innen sieht man die Innenseiten des Modells
    van.traverse((o) => {
      if (!o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.side = THREE.DoubleSide;
    });
    van.position.set(game.world.vanPos.x, 0, game.world.vanPos.z);
    root.add(van);
    // Die Hütte ist jetzt ein Grundriss aus Wänden in world.js (keine Blender-Hütte mehr)
  }
  game.enemy = new Stalker(root, game.world.enemySpawn.x, game.world.enemySpawn.z, game.world.enemyHome);
  player.reset(game.world.spawn);
  game.cine = null;

  // Festes Ablaufskript (Kapitel 3) und das Licht im Wald
  game.script = { events: SCRIPTS[chapter] || [], idx: 0 };
  game.watchT = 0;
  game.watchLight = null;
  if (game.world.watchSpot) {
    const w = game.world.watchSpot;
    game.watchLight = new THREE.PointLight(0xffd9a0, 0, 26, 1.5);
    game.watchLight.position.set(w.x, w.y, w.z);
    root.add(game.watchLight);
  }

  showScreen('game');
  startFlyover(chapter);
}

// ----- Kameraflug zu Beginn jedes Kapitels -----
// Die Kamera fliegt über den Wald auf das Lager zu. Klick, Enter, Leertaste oder Esc überspringen den Flug.
function startFlyover(chapter) {
  const sp = game.world.spawn;
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-74, 20, -100),
    new THREE.Vector3(-52, 13, -78),
    new THREE.Vector3(-32, 8, -56),
    new THREE.Vector3(-17, 4.5, -36),
    new THREE.Vector3(-7, 2.7, -21),
    new THREE.Vector3(sp.x, 1.7, sp.z),
  ], false, 'centripetal');
  game.cine = { t: 0, path };
  $('hud').classList.add('hidden');
  $('cineK').textContent = `Kapitel ${chapter}`;
  $('cineT').textContent = CHAPTERS[chapter - 1]?.title || '';
  $('cineTitle').classList.remove('hidden');
  requestAnimationFrame(() => $('cineTitle').classList.add('show'));
  updateFlyover(0);
}

function updateFlyover(dt) {
  const c = game.cine;
  c.t += dt;
  const k = Math.min(1, c.t / FLY_SEC);
  const u = k * k * (3 - 2 * k); // weich anfahren und abbremsen
  camera.position.copy(c.path.getPointAt(u));
  camera.position.y += Math.sin(c.t * 1.2) * 0.03; // ganz leichtes Schweben
  camera.lookAt(c.path.getPointAt(Math.min(1, u + 0.05)));
  if (k > 0.8) $('cineTitle').classList.remove('show');
  if (k >= 1) endFlyover();
}

function endFlyover() {
  if (!game.cine) return;
  game.cine = null;
  game.laptopOpen = false;
  $('laptop').classList.add('hidden');
  $('cineTitle').classList.add('hidden');
  $('cineTitle').classList.remove('show');
  $('hud').classList.remove('hidden');
  player.applyCamera(camera);
  $('pauseTitle').textContent = 'Bereit?';
  $('pause').classList.remove('hidden');
  say('Ihr seid angekommen. Der Campingbus steht am Waldrand.', 6);
}

function exitGame(keepNet) {
  audioHeart(0);
  cancelChoice();
  audioMusic(false);
  game.choice = null;
  game.endingT = 0;
  hideChoiceUI();
  game.active = false;
  game.paused = false;
  for (const k in input) input[k] = false;
  if (document.pointerLockElement) document.exitPointerLock();
  root.clear();
  game.remotes.clear();
  game.world = null;
  game.cine = null;
  game.laptopOpen = false;
  $('laptop').classList.add('hidden');
  $('cineTitle').classList.add('hidden');
  game.enemy = null;
  $('pause').classList.add('hidden');
  $('phone').classList.add('hidden');
  player.phoneOpen = false;
  if (!keepNet && net) {
    const n = net;
    net = null;
    lobby = null;
    n.close();
  }
}

// prio: Skriptzeilen (2) werden nicht von Hinweisen (1) überschrieben, solange sie noch laufen
// ----- Entscheidungen und Enden (Kapitel 7) -----
const ENDINGS = {
  good: { title: 'Der Wald lässt los', text: 'Nebel, Wind, ein Hirsch auf dem Felsen. Er neigt den Kopf und geht in den Wald. Lukas öffnet die Augen: „Es hat gereicht.“' },
  bad: { title: 'Die Tür öffnet sich von innen', text: 'Schritte im Haus. Dunkelheit. Dein Blick fällt auf den Stein in deiner Hand. Das Bild friert ein.\n\nDer Gezeichnete wurde gefunden.' },
  secret: { title: 'Der nächste Wächter', text: 'Schritte im Wald, die nicht deine sind. Deine Hände werden grau-braun und rindenartig. Auf dem Felsen stehst du selbst, mit Geweih-Ästen.\n\nEine Stimme im Kopf: „Jetzt bist du an der Reihe.“' },
};

function hideChoiceUI() {
  $('choiceBox').classList.add('hidden');
  $('endingBox').classList.add('hidden');
}

function showChoice(ch) {
  game.choice = ch;
  const box = $('choiceBox');
  box.replaceChildren();
  const q = document.createElement('div');
  q.className = 'choice-q';
  q.textContent = ch.q;
  box.appendChild(q);
  for (const o of ch.options) {
    const d = document.createElement('div');
    d.className = 'choice-opt';
    d.textContent = `[${o.key}] ${o.label}`;
    box.appendChild(d);
  }
  box.classList.remove('hidden');
}

// Taste 1-3 wählt aus. Im Mehrspieler entscheidet nur der Host.
function pickChoice(code) {
  const ch = game.choice;
  if (!ch) return false;
  const o = ch.options.find((x) => code === 'Digit' + x.key || code === 'Numpad' + x.key);
  if (!o) return false;
  if (net && !isHost()) return true;
  if (o.need && !story[o.need]) {
    say(o.needReply, 4, 2);   // Wahl bleibt offen
    return true;
  }
  game.choice = null;
  $('choiceBox').classList.add('hidden');
  if (o.ending) startEnding(o.ending);
  else if (o.reply) say(o.reply, 4, 2);
  return true;
}

// Ende zeigen, nach einigen Sekunden das Kapitel abschließen
function startEnding(kind) {
  const e = ENDINGS[kind];
  const box = $('endingBox');
  box.replaceChildren();
  const h = document.createElement('h2');
  h.textContent = e.title;
  const p = document.createElement('p');
  p.textContent = e.text;
  box.append(h, p);
  box.classList.remove('hidden');
  game.endingT = 9;
}

function say(text, secs = 3.5, prio = 1) {
  if (!settings.subs) return;
  if (game.subtitleT > 0 && prio < game.subtitlePrio) return;
  $('subtitle').textContent = text;
  game.subtitleT = secs;
  game.subtitlePrio = prio;
}

// ----- Laptop von Jonas -----
// Beim Tippen wird jede Taste durch das nächste Zeichen des Passworts ersetzt.
const LAPTOP_USER = 'Jonas';
const LAPTOP_PASS = 'Quelle';
const LAPTOP_FILES = [
  { name: 'Notiz.txt', text: 'Wenn er kommt: nicht rufen, nicht antworten, die Tür nicht öffnen.\n\n– L.' },
  { name: 'Roth_1957.txt', text: 'Foto: Förster Edmund Roth, 1957, im Försteranzug.\n\nRückseite: „Für Heinrich, damit du den Weg nicht vergisst.“\nE. R.' },
  { name: 'Karte.txt', text: 'Waldweg mit roten Markierungen:\n1. Verlassene Hütte (800 m)\n2. Hohlweg\n3. Kreuz auf der Lichtung\n4. Kleiner See\n5. Quelle' },
];
const lp = { typed: '' };

function openLaptop() {
  game.laptopOpen = true;
  game.paused = true;
  if (document.pointerLockElement) document.exitPointerLock();
  $('pause').classList.add('hidden');
  lp.typed = '';
  $('lpLogin').classList.remove('hidden');
  $('lpDesk').classList.add('hidden');
  $('lpMsg').textContent = '';
  renderLaptopLogin();
  $('laptop').classList.remove('hidden');
}

function closeLaptop() {
  game.laptopOpen = false;
  $('laptop').classList.add('hidden');
  // Kapitel 2 endet, sobald Jonas' Laptop entsperrt und wieder geschlossen wurde
  if (game.chapter === 2 && game.laptopUnlocked && game.active) return finishChapter();
  $('pauseTitle').textContent = 'Pause';
  $('pause').classList.remove('hidden');
}

function renderLaptopLogin() {
  // Nur Punkte anzeigen, das Passwort selbst bleibt unsichtbar
  $('lpPass').textContent = '•'.repeat(lp.typed.length);
}

function laptopLoginFail(msg) {
  $('lpMsg').textContent = msg;
  const box = $('lpLogin');
  box.classList.remove('lp-shake');
  void box.offsetWidth;
  box.classList.add('lp-shake');
}

function laptopEnter() {
  if (lp.typed.length < LAPTOP_PASS.length) return laptopLoginFail('Passwort ist noch nicht vollständig.');
  if (lp.typed !== LAPTOP_PASS) return laptopLoginFail('Falsches Passwort.');
  $('lpLogin').classList.add('hidden');
  $('lpDesk').classList.remove('hidden');
  game.laptopUnlocked = true;
  showLaptopFile(0);
}

// Kapitel beenden: im Mehrspieler sendet der Host das Ende an alle
function finishChapter() {
  if (net) {
    if (net.isHost) net.send({ t: 'end' });
  } else {
    onEnd();
  }
}

function showLaptopFile(i) {
  for (const li of document.querySelectorAll('.lp-files li')) li.classList.toggle('sel', Number(li.dataset.file) === i);
  $('lpFile').textContent = LAPTOP_FILES[i].text;
}

function laptopKey(e) {
  if (e.code === 'Escape') return closeLaptop();
  if (!$('lpLogin').classList.contains('hidden')) {
    if (e.code === 'Enter' || e.code === 'NumpadEnter') return laptopEnter();
    if (e.code === 'Backspace') lp.typed = lp.typed.slice(0, -1);
    else if (e.key.length === 1 && /[a-zäöüß]/i.test(e.key) && lp.typed.length < LAPTOP_PASS.length) {
      lp.typed += LAPTOP_PASS[lp.typed.length];
    }
    $('lpMsg').textContent = '';
    renderLaptopLogin();
  }
}

// Skript-Ereignisse nach Zeit abspielen
function runScript(dt) {
  if (game.choice) return; // Entscheidung offen: die Zeit steht
  if (game.endingT > 0) {
    game.endingT -= dt;
    if (game.endingT <= 0) {
      game.endingT = 0;
      hideChoiceUI();
      if (isHost()) {
        if (net) net.send({ t: 'end' });
        else onEnd();
      }
    }
    return;
  }
  const s = game.script;
  if (s) {
    while (s.idx < s.events.length && game.elapsed >= s.events[s.idx].at) {
      const ev = s.events[s.idx++];
      if (ev.say) say(ev.say, Math.max(6, ev.say.length / 14), 2); // Lesezeit nach Länge, Skriptzeile hat Vorrang
      if (ev.choice) { showChoice(ev.choice); return; } // Skript wartet auf die Entscheidung
      if (ev.watch) game.watchT = ev.watch;
      if (ev.end && isHost()) {
        // Letzter Schritt des Skripts: Kapitel ist beendet
        if (net) net.send({ t: 'end' });
        else onEnd();
        return;
      }
      if (ev.msg) {
        receiveMessage(ev.msg);
        if (ev.reply) askChoice('Antworten?', ev.reply, 15).then((i) => { if (i >= 0) say(`Du: „${ev.reply[i]}“`, 4, 2); });
      }
      if (ev.noise) audioSound('noise');
      if (ev.noise && isHost() && game.enemy) {
        // Geräusch in der Nähe: der Gegner geht dorthin, wo der Spieler steht (versetzt)
        game.enemy.state = 'investigate';
        game.enemy.goal = { x: player.pos.x - 5, z: player.pos.z + 3 };
      }
    }
  }
  if (game.watchT > 0) game.watchT -= dt;
  if (game.watchLight) game.watchLight.intensity = game.watchT > 0 ? 4 : 0;
}

function onCaught() {
  if (player.invuln > 0) return;
  player.respawn(game.world.spawn);
  game.graceT = 6; // nach dem Aufwachen nicht sofort wieder erwischt werden
  audioSound('catch');
  say('Er hat dich gefunden. Du wachst beim Campingbus wieder auf.', 4.5, 1);
}

function findTarget() {
  const w = game.world;
  if (!w || player.phoneOpen) return null;
  const f = player.fwd();
  const list = player.hidden
    ? w.fixtures.filter((x) => x.kind === 'hide')
    : [...w.fixtures, ...w.items.filter((x) => !x.taken)];
  let best = null, bestD = 2.2;
  for (const c of list) {
    const dx = c.x - player.pos.x, dz = c.z - player.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > bestD) continue;
    // Muss ungefähr vor dir liegen (außer man steht direkt davor)
    if (d > 0.9 && (dx * f.x + dz * f.z) / d < 0.3) continue;
    best = c;
    bestD = d;
  }
  return best;
}

// Steht der Spieler innen in diesem Versteck?
function isInside(t) {
  return Math.hypot(player.pos.x - t.inside.x, player.pos.z - t.inside.z) < 1.0;
}

function labelFor(t) {
  switch (t.kind) {
    case 'bag': return 'Gepäck aufnehmen';
    case 'battery': return 'Batterie aufnehmen';
    case 'key': return 'Schlüssel aufnehmen';
    case 'door':
      if (game.world.door.locked) return player.hasKey ? 'Tür aufschließen' : 'Tür (verschlossen)';
      return game.world.door.open ? 'Tür schließen' : 'Tür öffnen';
    case 'hide': {
      if (player.hidden) return 'Tür öffnen und rauskommen';
      if (!t.door.open) return `Tür öffnen (${t.label})`;
      if (isInside(t)) return 'Tür schließen und verstecken';
      return `${t.label} einsteigen`;
    }
    case 'ignition': return t.label;
    case 'journal': return 'Jagdbuch aufnehmen';
    case 'shovel': return 'Schaufel aufnehmen';
    case 'stone': return 'Stein aufnehmen';
    case 'grave':
      if (story.buried) return 'Grab (zugeschüttet)';
      return story.shovel ? 'Reh begraben' : 'Reh begraben (Schaufel nötig)';
    case 'laptop': return t.label;
    case 'mirror': return t.label;
    case 'cabin': return game.world.door.open ? t.label : 'Hütte (Tür ist zu)';
    default: return '';
  }
}

function interact() {
  const t = game.target;
  if (!t) return;
  switch (t.kind) {
    case 'bag':
      t.taken = true;
      t.mesh.visible = false;
      player.carryingBag = true;
      return say('Du nimmst das Gepäck. Es macht dich langsamer und lauter.');
    case 'battery':
      t.taken = true;
      t.mesh.visible = false;
      player.spareBatteries++;
      return say('Ersatzbatterie. [R] lädt die Taschenlampe nach.');
    case 'laptop':
      return openLaptop();
    case 'mirror':
      return say('Du siehst dich im Spiegel. Blass, die Augen müde. Für einen Moment ist dein Spiegelbild einen Atemzug zu spät.', 6);
    case 'journal':
      t.taken = true;
      t.mesh.visible = false;
      return say('Edmund Roths Jagdbuch. Letzter Eintrag: „Die Hirschkuh ist nicht mehr zu finden. Sie kommt nur noch in meinen Träumen. Heute habe ich sie gesehen. Heute schieße ich.“', 9);
    case 'key':
      t.taken = true;
      t.mesh.visible = false;
      player.hasKey = true;
      return say('Ein Schlüssel. Vielleicht für die Hütte.');
    case 'shovel':
      t.taken = true;
      t.mesh.visible = false;
      story.shovel = true;
      return say('Eine verrostete Schaufel. Sie reicht, um etwas zu begraben.', 5);
    case 'stone':
      t.taken = true;
      t.mesh.visible = false;
      story.stone = true;
      return say('Ein flacher, kalter Stein. Er fühlt sich an wie der, den du damals in der Hand hattest.', 5);
    case 'grave':
      if (story.buried) return say('Das Grab ist zugeschüttet. Es ist still.');
      if (!story.shovel) return say('Du bräuchtest eine Schaufel.');
      story.buried = true;
      if (t.mound) t.mound.visible = true;
      return say('Du schaufelst Erde und Laub über das Reh. Für einen Moment ist der Wald still.', 6);
    case 'door': {
      const door = game.world.door;
      if (door.locked) {
        if (!player.hasKey) return say('Abgeschlossen.');
        door.locked = false;
        say('Du schließt auf.');
      }
      door.setOpen(!door.open);
      return;
    }
    case 'hide':
      // Tür auf und rauskommen; Tür auf ist ohne Versteck, erst die Tür von innen schließt
      if (player.hidden) {
        t.door.setOpen(true);
        player.unhide();
        return say('Du öffnest die Tür. Du bist wieder sichtbar.');
      }
      if (!t.door.open) {
        t.door.setOpen(true);
        return say('Du öffnest die Tür.');
      }
      if (isInside(t)) {
        t.door.setOpen(false);
        player.hideAt(t.inside);
        return say('Du schließt die Tür. Jetzt hältst du den Atem. Dein Mikrofon ist aktiv.', 5);
      }
      player.pos.set(t.inside.x, 0, t.inside.z);
      player.yaw = t.inside.yaw;
      return say('Du steigst hinein. Schließ die Tür von innen, dann bist du versteckt.', 5);
    case 'cabin':
      if (!game.world.door.open) return say('Die Tür ist zu. Schließ sie erst auf und öffne sie.');
      if (net && !net.isHost) return say('Nur der Host kann die Runde beenden.');
      say('Ihr seid drin. Die Tür fällt ins Schloss.');
      if (net) net.send({ t: 'end' });
      else onEnd();
      return;
    case 'ignition':
      if (net && !net.isHost) return say('Nur der Host kann den Wagen starten.');
      if (net) net.send({ t: 'end' });
      else onEnd();
      return;
  }
}

// Ist an dieser Stelle Platz (nicht in einer Wand, Kiste oder im Bus)?
function spotFree(x, z, pad = 0.3) {
  for (const c of game.world.colliders) {
    if (c.type === 'circle') {
      if (Math.hypot(x - c.x, z - c.z) < c.r + pad) return false;
    } else if (x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad) {
      return false;
    }
  }
  return true;
}

function dropBag() {
  if (!player.carryingBag) return;
  const bag = game.world.items.find((i) => i.kind === 'bag');
  const f = player.fwd();
  const dx = player.pos.x + f.x * 0.9;
  const dz = player.pos.z + f.z * 0.9;
  if (!spotFree(dx, dz, 0.35)) return say('Hier ist kein Platz für das Gepäck. Ein Stück weiter stellen.');
  bag.x = dx;
  bag.z = dz;
  bag.mesh.position.set(bag.x, bag.y + bag.h / 2, bag.z);
  bag.mesh.visible = true;
  bag.taken = false;
  player.carryingBag = false;
  say('Du stellst das Gepäck ab.');
}

function reloadBattery() {
  if (player.spareBatteries <= 0) return say('Keine Ersatzbatterie.');
  if (player.battery >= 0.95) return say('Die Taschenlampe ist voll.');
  player.spareBatteries--;
  player.battery = 1;
  say('Taschenlampe neu geladen.');
}

function refreshPhone() {
  $('phone').classList.toggle('hidden', !player.phoneOpen);
  if (!player.phoneOpen) return;
  const minutes = Math.floor(23 * 60 + 14 + game.elapsed / 60) % (24 * 60);
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
  const mm = String(minutes % 60).padStart(2, '0');
  $('phoneClock').textContent = `${hh}:${mm}`;
  $('phoneBattery').textContent = `Akku ${Math.round(player.phoneBattery * 100)} % · kein Netz`;
  const ul = $('phoneMsgs');
  ul.innerHTML = '';
  if (game.messages.length === 0) {
    const li = document.createElement('li');
    li.textContent = 'Keine Nachrichten';
    ul.appendChild(li);
  } else {
    for (const m of game.messages) {
      const li = document.createElement('li');
      li.textContent = m;
      ul.appendChild(li);
    }
  }
}

function updateHud(micLevel) {
  // Stimm-Leiste rechts: nur im Versteck sichtbar
  $('micCol').classList.toggle('hidden', !player.hidden);
  $('micCol').classList.toggle('off', !mic.enabled);
  $('micFill').style.height = `${micLevel * 100}%`;
  $('micFill').dataset.zone = micZone(micLevel);
  $('noiseBar').style.width = `${player.noise * 100}%`;
  $('batBar').style.width = `${player.battery * 100}%`;
  $('stamBar').style.width = `${player.stamina * 100}%`;
  $('batText').textContent = `(${player.spareBatteries} Ersatz)`;
  $('invText').textContent = `Gepäck: ${player.carryingBag ? 'in der Hand' : '–'} · Schlüssel: ${player.hasKey ? 'ja' : '–'}`
    + (story.shovel ? ' · Schaufel: ja' : '') + (story.stone ? ' · Stein: ja' : '');

  const status = [];
  if (player.hidden) status.push('Du bist versteckt.');
  if (game.enemy.state === 'hunt') status.push('Es hat dich gesehen!');
  else if (game.enemy.state === 'investigate') status.push('Da war ein Geräusch…');
  $('statusText').textContent = status.join(' ');
  $('vignette').style.opacity = game.enemy.state === 'hunt' ? 0.8 : 0;

  const t = game.target;
  $('prompt').textContent = t ? `[E] ${labelFor(t)}` : '';
}

// Eine Simulationsrunde
function tick(dt) {
  game.elapsed += dt;
  const en = game.enemy;
  if (en) {
    const d = Math.hypot(en.x - player.pos.x, en.z - player.pos.z);
    audioHeart(1 - (d - 3) / 12); // ab etwa 15 m leise, ab 3 m laut
  }
  const micLevel = mic.update();

  player.update(dt, input, game.world.colliders, micLevel);
  game.companion?.update(dt, player.pos, game.world.colliders);
  player.updateLight(dt);
  player.applyCamera(camera);
  game.target = findTarget();
  runScript(dt);
  if (!game.active) return; // Skript hat das Kapitel beendet

  // Gegner: nur der Host rechnet die KI
  const id = myId();
  if (game.graceT > 0) game.graceT -= dt;
  if (isHost()) {
    const humans = game.graceT > 0 ? [] : [{ id, ...myStateData() }, ...remoteHumans()];
    const caught = game.enemy.update(dt, humans, game.world.colliders);
    if (caught.length && net) game.pendingCaught.push(...caught); // nur im Mehrspieler nötig
    if (caught.includes(id)) onCaught();
  }

  // Eigene Position an die anderen senden (10x pro Sekunde)
  game.stateTimer += dt;
  if (net && game.stateTimer >= 0.1) {
    game.stateTimer = 0;
    net.send({ t: 'state', data: myStateData() });
  }

  // Gegner-Zustand an die anderen senden (nur Host)
  if (net && isHost()) {
    game.enemyTimer += dt;
    if (game.enemyTimer >= 0.1) {
      game.enemyTimer = 0;
      net.send({ t: 'enemy', data: { ...game.enemy.snapshot(), caught: game.pendingCaught.splice(0) } });
    }
  }

  // Andere Spieler darstellen
  for (const r of game.remotes.values()) {
    r.group.position.lerp(r.target, 0.25);
    r.group.rotation.y = r.yaw;
  }

  // Untertitel ausblenden
  if (game.subtitleT > 0) {
    game.subtitleT -= dt;
    if (game.subtitleT <= 0) {
      $('subtitle').textContent = '';
      game.subtitlePrio = 0;
    }
  }

  if (player.phoneOpen) refreshPhone();
  updateHud(micLevel);
}

// =====================================================================
// Start
// =====================================================================
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000;
  const dt = Math.min(0.05, raw);
  last = now;
  // Der Kameraflug läuft in echter Zeit, auch wenn der Rechner nur wenige Bilder schafft
  if (game.active && game.cine) updateFlyover(Math.min(0.25, raw));
  else if (game.active && !game.paused) tick(dt);
  if (game.active) renderFrame(dt);
}

// Prüft, ob es auf GitHub eine neuere Version gibt, und zeigt dann einen Hinweis im Menü
function isNewer(a, b) {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  }
  return false;
}

async function checkUpdate() {
  try {
    const r = await fetch(UPDATE_API, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) return;
    const rel = await r.json();
    const latest = String(rel.tag_name || '').replace(/^v/, '');
    if (!latest || !isNewer(latest, APP_VERSION)) return;
    const b = $('updateBanner');
    b.textContent = `Neue Version ${latest} verfügbar: hier herunterladen`;
    b.href = rel.html_url;
    b.classList.remove('hidden');
  } catch {
    /* offline oder privates Repo: dann eben kein Hinweis */
  }
}

initThree();
applyDisplay();
initUI();
showMenu();
checkUpdate();
requestAnimationFrame(loop);
