import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

// Deterministischer Zufall: alle Spieler bekommen dieselbe Welt.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const VAN_Z = -8;   // Campingbus
const CAB_X = 16;   // Hütte
const CAB_Z = -22;

// models: { van, cabin, trees: [A, B] } aus den Blender-GLB-Dateien, oder null (dann Boxen)
// Waldboden: dunkle Erde mit Laub-Flecken, einmal als Textur erzeugt und wiederverwendet
let groundTex = null;
function groundMaterial() {
  if (!groundTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#14200f';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * 256, y = Math.random() * 256, r = 1 + Math.random() * 3;
      g.fillStyle = Math.random() < 0.5
        ? `rgba(40, 30, 18, ${0.25 + Math.random() * 0.35})`
        : `rgba(30, 50, 26, ${0.2 + Math.random() * 0.3})`;
      g.beginPath();
      g.ellipse(x, y, r * 1.6, r, Math.random() * 3, 0, Math.PI * 2);
      g.fill();
    }
    groundTex = new THREE.CanvasTexture(c);
    groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;
    groundTex.repeat.set(60, 60);
    groundTex.colorSpace = THREE.SRGBColorSpace;
  }
  return new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1 });
}

// Teile eines Blender-Baums (Stamm, Blätter) samt Position relativ zur Wurzel
function collectTreeParts(template) {
  template.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(template.matrixWorld).invert();
  const parts = [];
  template.traverse((o) => {
    if (o.isMesh) parts.push({ geo: o.geometry, mat: o.material, rel: new THREE.Matrix4().copy(inv).multiply(o.matrixWorld) });
  });
  return parts;
}

// Alle Bäume einer Variante als InstancedMesh: ein Draw Call pro Teil statt eines Objekts pro Baum
function flushTrees(root, treeParts, treeMats) {
  treeParts.forEach((parts, v) => {
    const list = treeMats[v];
    if (!list.length) return;
    for (const p of parts) {
      const im = new THREE.InstancedMesh(p.geo, p.mat, list.length);
      list.forEach((tm, i) => im.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(tm, p.rel)));
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      root.add(im);
    }
  });
}

// Fußabdruck (Turnschuh-Profil) als Textur mit transparentem Rand
let footTex = null;
function footMaterial() {
  if (!footTex) {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(14, 10, 6, 0.9)';
    g.beginPath(); g.ellipse(32, 64, 22, 56, 0, 0, Math.PI * 2); g.fill();
    g.globalCompositeOperation = 'destination-out';   // Profilrillen
    for (let i = 0; i < 7; i++) {
      g.beginPath(); g.arc(22 + ((i * 17) % 20), 18 + i * 14, 2.6, 0, Math.PI * 2); g.fill();
    }
    footTex = new THREE.CanvasTexture(c);
    footTex.colorSpace = THREE.SRGBColorSpace;
  }
  return new THREE.MeshStandardMaterial({ map: footTex, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 });
}

// Pfütze: mit Spiegelung (Reflector), wenn die Modelle geladen sind, sonst glänzend dunkel
function addPuddle(root, x, z, r, mirror) {
  let water;
  if (mirror) {
    water = new Reflector(new THREE.CircleGeometry(r, 32), { clipBias: 0.003, textureWidth: 512, textureHeight: 512, color: 0x6d7f90 });
  } else {
    water = new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshStandardMaterial({ color: 0x0b1116, roughness: 0.08, metalness: 0.2 }));
  }
  water.rotation.x = -Math.PI / 2;
  water.position.set(x, 0.015, z);
  root.add(water);
  const rim = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.3, 32), new THREE.MeshStandardMaterial({ color: 0x0e0c09, roughness: 1 }));
  rim.rotation.x = -Math.PI / 2;
  rim.position.set(x, 0.01, z);
  root.add(rim);
}

export function buildWorld(root, chapter, models = null) {
  const colliders = [];   // Hindernisse: { type:'rect', ... } oder { type:'circle', ... }
  const items = [];       // Gegenstände zum Aufheben
  const fixtures = [];    // Fest installierte Dinge: Tür, Versteck, Zündung
  const rand = rng(chapter * 9973 + 17);

  const mat = (color, rough = 0.95) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough, side: THREE.DoubleSide });

  // Quader; mit solid=true auch Hindernis
  function block(x, y, z, w, h, d, color, solid = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
    mesh.position.set(x, y + h / 2, z);
    root.add(mesh);
    let collider = null;
    if (solid) {
      collider = { type: 'rect', minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 };
      colliders.push(collider);
    }
    return { mesh, collider };
  }

  // Campingbus-Teile: sichtbar nur ohne das Modell aus Blender (Kollision bleibt immer)
  const vanBlock = (...a) => {
    const r = block(...a);
    if (models?.van) r.mesh.visible = false;
    return r;
  };

  // Hüttenwände: sichtbar nur ohne das Modell aus Blender
  const cabBlock = (...a) => {
    const r = block(...a);
    if (models?.cabin) r.mesh.visible = false;
    return r;
  };

  // Gegenstand, den man aufheben kann
  function item(kind, x, y, z, w, h, d, color) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, 0.6));
    mesh.position.set(x, y + h / 2, z);
    root.add(mesh);
    const it = { kind, x, y, z, h, mesh, taken: false };
    items.push(it);
    return it;
  }

  function fixture(kind, x, z, extra = {}) {
    const f = { kind, x, z, ...extra };
    fixtures.push(f);
    return f;
  }

  // Tür, die man öffnen und schließen kann. Geschlossen ist sie ein Hindernis.
  function makeDoor(mesh, collider) {
    const d = {
      mesh, collider, open: false,
      setOpen(o) {
        d.open = o;
        mesh.visible = !o;
        const i = colliders.indexOf(collider);
        if (o && i >= 0) colliders.splice(i, 1);
        if (!o && i < 0) colliders.push(collider);
      },
    };
    return d;
  }

  // ---------- Boden ----------
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), groundMaterial());
  ground.rotation.x = -Math.PI / 2;
  root.add(ground);

  // ---------- Wald (fest pro Kapitel) ----------
  const safe = [
    { x: 0, z: VAN_Z, r: 9 },
    { x: CAB_X, z: CAB_Z, r: 8 },
    { x: 0, z: -2, r: 5 },
  ];
  const trunkMat = mat(0x2a1f16), leafMat = mat(0x0d1d12);
  const treeParts = models?.trees?.length ? models.trees.map(collectTreeParts) : null;
  const treeMats = treeParts ? treeParts.map(() => []) : null;
  const scratches = [];   // Bäume mit Kratzspuren (Hirsch, Krallen oder Messer)
  for (let i = 0; i < 420; i++) {
    const x = (rand() - 0.5) * 170, z = (rand() - 0.5) * 170;
    if (safe.some((s) => Math.hypot(x - s.x, z - s.z) < s.r)) continue;
    const s = 0.8 + rand() * 0.9;
    const scratched = rand() < 0.09;
    if (treeParts) {
      // Blender-Baum (zwei Varianten), zufällig gedreht und skaliert; wird unten gesammelt eingefügt
      const v = Math.floor(rand() * treeParts.length);
      const quat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI * 2);
      const k = s * 1.08;
      treeMats[v].push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), quat, new THREE.Vector3(k, k, k)));
    } else {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.26 * s, 5 * s, 6), trunkMat);
      trunk.position.set(x, 2.5 * s, z);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(1.6 * s, 4.5 * s, 7), leafMat);
      crown.position.set(x, 5.6 * s, z);
      root.add(trunk, crown);
    }
    colliders.push({ type: 'circle', x, z, r: 0.35 * s });
    if (scratched) scratches.push({ x, z, s });
  }
  if (treeParts) flushTrees(root, treeParts, treeMats);

  // Kratzspuren: drei dunkle Riefen am Stamm, nach außen zeigend
  const scratchMat = new THREE.MeshStandardMaterial({ color: 0x080605, roughness: 1 });
  for (const sc of scratches) {
    const a = rand() * Math.PI * 2;
    const off = 0.3 * sc.s;
    const g = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.45 + rand() * 0.3, 0.015), scratchMat);
      bar.position.set((k - 1) * 0.07, 0, 0);
      bar.rotation.z = (rand() - 0.5) * 0.35;
      g.add(bar);
    }
    g.position.set(sc.x + Math.cos(a) * off, 1.2 + rand() * 0.7, sc.z + Math.sin(a) * off);
    g.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
    root.add(g);
  }

  // ---------- Campingbus ----------
  // Karosserie als Wände, damit man innen sitzen kann
  vanBlock(-1.05, 0.3, VAN_Z, 0.1, 2.5, 5.2, 0xb9b3a4);             // linke Wand
  vanBlock(1.05, 0.3, VAN_Z, 0.1, 2.5, 5.2, 0xb9b3a4);              // rechte Wand
  vanBlock(0, 0.3, VAN_Z - 2.55, 2.2, 2.5, 0.1, 0xb9b3a4);          // vordere Wand
  vanBlock(-0.825, 0.3, VAN_Z + 2.55, 0.55, 2.5, 0.1, 0xb9b3a4);    // hintere Wand links
  vanBlock(0.825, 0.3, VAN_Z + 2.55, 0.55, 2.5, 0.1, 0xb9b3a4);     // hintere Wand rechts
  vanBlock(0, 2.8, VAN_Z, 2.2, 0.1, 5.2, 0xa9a394, false);          // Dach
  // Hecktür: man öffnet sie von außen und steigt ein
  const vanDoorBlock = block(0, 0.3, VAN_Z + 2.55, 1.1, 2.5, 0.1, 0xc9c3b4);
  const vanDoor = makeDoor(vanDoorBlock.mesh, vanDoorBlock.collider);
  vanBlock(0, 2.8, VAN_Z + 0.6, 2.0, 0.3, 3.2, 0xa9a394, false);    // Dachaufbau
  vanBlock(1.11, 1.4, VAN_Z + 1.2, 0.02, 0.7, 1.6, 0x1b2430, false); // Seitenfenster
  for (const [wx, wz] of [[-1.0, -1.6], [1.0, -1.6], [-1.0, 1.9], [1.0, 1.9]]) {
    vanBlock(wx, 0, VAN_Z + wz, 0.3, 0.4, 0.7, 0x0c0c0c, false);    // Räder
  }
  block(-1.7, 0, VAN_Z + 0.4, 0.6, 0.8, 0.6, 0x6b4a2e);          // Kiste neben dem Bus

  // Gegenstände
  item('bag', 1.9, 0, VAN_Z + 1.6, 0.9, 0.4, 0.55, 0x4a3b2e);     // Gepäck
  item('battery', -1.9, 0, VAN_Z + 2.2, 0.12, 0.08, 0.16, 0xe8e8e8);
  item('key', -1.7, 0.8, VAN_Z + 0.4, 0.2, 0.03, 0.08, 0xc9a13a);

  // Feste Stellen
  // Versteck im Bus: von außen die Hecktür öffnen, einsteigen, Tür von innen schließen
  fixture('hide', 0, VAN_Z + 3.4, {
    label: 'im Campingbus',
    inside: { x: 0, z: VAN_Z + 1.6, yaw: Math.PI },
    door: vanDoor,
  });

  // ---------- Hütte ----------
  const wallCol = 0x4a3524;
  cabBlock(CAB_X, 0, CAB_Z - 2.6, 6, 2.6, 0.3, wallCol);              // Rückwand
  cabBlock(CAB_X - 3, 0, CAB_Z, 0.3, 2.6, 5, wallCol);                // links
  cabBlock(CAB_X + 3, 0, CAB_Z, 0.3, 2.6, 5, wallCol);                // rechts
  cabBlock(14.25, 0, CAB_Z + 2.5, 2.5, 2.6, 0.3, wallCol);            // Front links
  cabBlock(17.625, 0, CAB_Z + 2.5, 2.75, 2.6, 0.3, wallCol);          // Front rechts
  cabBlock(CAB_X, 2.6, CAB_Z, 6.6, 0.2, 5.6, 0x2b1e14, false);        // Dach

  // Tür in der Lücke der Front
  const doorBlock = block(15.875, 0, CAB_Z + 2.5, 0.75, 2.2, 0.12, 0x6b4a2e);
  const door = {
    mesh: doorBlock.mesh,
    collider: doorBlock.collider,
    locked: true,
    open: false,
    setOpen(o) {
      door.open = o;
      door.mesh.visible = !o;
      const i = colliders.indexOf(door.collider);
      if (o && i >= 0) colliders.splice(i, 1);
      if (!o && i < 0) colliders.push(door.collider);
    },
  };
  fixture('door', 15.875, CAB_Z + 2.5);

  // Möbel
  // Schrank mit Innenraum: Rückwand, Seiten, Dach, Tür vorne
  block(17.5, 0, CAB_Z - 2.35, 1.6, 2.1, 0.1, 0x5a3f2a);            // Rückwand
  block(16.75, 0, CAB_Z - 2.0, 0.1, 2.1, 0.7, 0x5a3f2a);            // linke Seite
  block(18.25, 0, CAB_Z - 2.0, 0.1, 2.1, 0.7, 0x5a3f2a);            // rechte Seite
  block(17.5, 2.0, CAB_Z - 2.0, 1.6, 0.1, 0.7, 0x5a3f2a, false);    // Dach
  const cupDoorBlock = block(17.5, 0, CAB_Z - 1.6, 1.6, 2.1, 0.1, 0x6b4a2e);
  const cupDoor = makeDoor(cupDoorBlock.mesh, cupDoorBlock.collider);
  block(14.4, 0, CAB_Z - 0.6, 2.0, 0.5, 1.0, 0x33281e);            // Liege
  fixture('hide', 17.5, CAB_Z - 0.7, {
    label: 'im Schrank',
    inside: { x: 17.5, z: CAB_Z - 2.0, yaw: Math.PI },
    door: cupDoor,
  });

  // Auto (Kombi) neben dem Campingbus: Kollision immer, Modell nur wenn geladen
  const carBox = block(-5.5, 0, -14, 2.1, 1.6, 4.8, 0x3a3f44, true);
  if (models?.car) {
    carBox.mesh.visible = false;
    const car = models.car.clone();
    car.position.set(-5.5, 0, -14);
    root.add(car);
  }

  // Kapitel 6: Jagdbuch im Wald, aufnehmbar
  if (chapter === 6) item('journal', -8.6, 0, -14, 0.22, 0.03, 0.3, 0x5a2a1a);

  // Kapitel 2: Laptop von Jonas auf der Liege in der Hütte
  if (chapter === 2) {
    fixture('laptop', 14.4, CAB_Z - 0.6, { label: 'Laptop öffnen' });
    if (models?.notebook) {
      const lap = models.notebook.clone();
      lap.position.set(14.4, 0.5, CAB_Z - 0.6);
      root.add(lap);
    }
  }

  // Ab Kapitel 3: Ausgang ist die Hütte. Die Tür muss offen sein.
  if (chapter >= 3) fixture('cabin', CAB_X, CAB_Z + 1.2, { label: 'In die Hütte gehen' });

  // Ab Kapitel 4: Lukas steht vor der Hütte (Modell aus Blender, in Ruhestellung)
  if (chapter >= 4 && models?.lukas) {
    const lukas = models.lukas.clone();
    lukas.position.set(CAB_X - 1.6, 0, CAB_Z + 4.2);
    root.add(lukas);
    colliders.push({ type: 'circle', x: CAB_X - 1.6, z: CAB_Z + 4.2, r: 0.4 }); // Lukas blockiert den Weg
  }

  // Kapitel 6: Schaufel, Stein und das Reh-Grab, dazu Schuhspuren im Matsch
  if (chapter === 6) {
    item('shovel', -9.6, 0, -18.2, 0.1, 0.06, 0.9, 0x6b5a3a);  // Schaufel im Gebüsch
    item('stone', -11.5, 0, -24.2, 0.3, 0.2, 0.26, 0x77736a);  // Stein am Steinbecken
    const mound = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.3, 2.0), mat(0x3a2a1a, 1));
    mound.position.set(-13, 0.15, -30);
    mound.visible = false;
    root.add(mound);
    const grave = fixture('grave', -13, -30, { label: 'Reh begraben' });
    grave.mound = mound;
    // Schuhspuren, abwechselnd links und rechts
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      const px = -2 + (-9 + 2) * t, pz = -4 + (-16 + 4) * t;
      const dx = -7, dz = -12;
      const len = Math.hypot(dx, dz);
      const side = i % 2 ? 0.14 : -0.14;
      const fx = px + (-dz / len) * side, fz = pz + (dx / len) * side;
      const g = new THREE.Group();
      const sole = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.46), footMaterial());
      sole.rotation.x = -Math.PI / 2;
      sole.position.y = 0.02;
      g.add(sole);
      g.position.set(fx, 0, fz);
      g.rotation.y = Math.atan2(-dx / len, -dz / len);
      root.add(g);
    }
  }

  // Pfützen: Spiegelung nur mit geladenen Modellen (Qualität hoch/mittel)
  const puddleSpots = [[9.5, -4.5, 1.1], [-3.8, -21, 1.3]];
  for (const [px, pz, pr] of puddleSpots) {
    if (colliders.some((c) => (c.type === 'circle'
      ? Math.hypot(px - c.x, pz - c.z) < c.r + pr + 0.3
      : px > c.minX - pr - 0.3 && px < c.maxX + pr + 0.3 && pz > c.minZ - pr - 0.3 && pz < c.maxZ + pr + 0.3))) continue;
    addPuddle(root, px, pz, pr, !!models);
  }

  return {
    // Kapitel 3: Stelle im Wald, an der ein Licht erscheint (das Ding, das beobachtet)
    vanPos: { x: 0, z: VAN_Z },
    cabinPos: { x: CAB_X, z: CAB_Z },
    watchSpot: chapter >= 3 ? { x: -22, y: 2.2, z: -24 } : null,
    colliders,
    items,
    fixtures,
    door,
    spawn: { x: 2.6, z: -4, yaw: 0 },
    enemySpawn: { x: -26, z: -30 },
    enemyHome: { x: 0, z: -14 },
  };
}
