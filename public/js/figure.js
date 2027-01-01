// Menschliche Figuren aus dem Lukas-Modell (Low Poly, rigged, ohne Haare und Kleidung).
// Kleidung und Haare entstehen über Vertex-Farben, nach Körperhöhe und Lage verteilt:
// Schuhe unten, Hose, Jacke am Oberkörper und an den Armen, Haare oben und hinten am Kopf.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { pushOut } from './player.js';

const SKIN = 0xd2a07e;
export const LOOK_LUKAS = { jacket: 0x2f5d3a, pants: 0x2b2f3a, hair: 0x3a2a1c, shoes: 0x1a1410 };
export const LOOK_JONAS = { jacket: 0x7a2e2e, pants: 0x3a3f4a, hair: 0x8a6a40, shoes: 0x222222 };

// Gibt eine Figur zurück. Sie steht mit dem Gesicht nach -z, wie der Spieler schaut.
export function makeFigure(src, look) {
  const holder = new THREE.Group();
  const model = cloneSkinned(src);
  const box = new THREE.Box3().setFromObject(model);
  const minY = box.min.y, H = Math.max(0.01, box.max.y - box.min.y);
  const cSkin = new THREE.Color(SKIN), cJacket = new THREE.Color(look.jacket), cPants = new THREE.Color(look.pants);
  const cHair = new THREE.Color(look.hair), cShoes = new THREE.Color(look.shoes);
  model.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.clone();
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const t = (y - minY) / H;          // 0 = Sohle, 1 = Scheitel
      let c;
      if (t < 0.04) c = cShoes;
      else if (Math.abs(x) > 0.2) c = t >= 0.46 && t < 0.8 ? cJacket : cSkin; // Ärmel / Hände
      else if (t < 0.46) c = cPants;
      else if (t >= 0.9 || (t >= 0.8 && z < -0.02)) c = cHair;            // Haare: oben und hinten
      else if (t >= 0.8) c = cSkin;                                       // Gesicht
      else if (t < 0.8) c = cJacket;                                      // Oberkörper
      else c = cSkin;
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    o.geometry = geo;
    o.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  });
  model.rotation.y = Math.PI; // das Modell schaut nach +z, die Welt nach -z
  holder.add(model);
  holder.userData.height = H;
  return holder;
}

// Begleiter (Lukas im Einzelspiel): folgt dem Spieler oder steht an festen Stellen der Story
export function makeCompanion(root, figure) {
  const group = new THREE.Group();
  group.add(figure);
  root.add(group);
  const st = { mode: 'follow', x: 0, z: 0, yaw: 0, lying: false, t: 0, moving: false, visible: true };
  group.visible = false;

  return {
    group,
    // Feste Stelle (Story): Position, Blickrichtung, optional liegend
    setStatic(x, z, yaw = 0, lying = false) {
      st.mode = 'static'; st.x = x; st.z = z; st.yaw = yaw; st.lying = lying;
      group.position.set(x, lying ? 0.18 : 0, z);
      group.rotation.set(lying ? -Math.PI / 2 : 0, yaw, 0, 'YXZ');
      group.visible = st.visible;
    },
    setFollow() {
      st.mode = 'follow';
      group.rotation.set(0, 0, 0, 'YXZ');
      group.visible = st.visible;
    },
    show(on) { st.visible = on; group.visible = on; },
    update(dt, player, colliders) {
      if (!st.visible) return;
      if (st.mode === 'static') return;
      st.t += dt;
      // Folgen: halber Abstand von 2,2 m hinter dem Spieler, geht nicht durch Wände
      const dx = player.x - group.position.x, dz = player.z - group.position.z;
      const d = Math.hypot(dx, dz);
      st.moving = d > 2.4;
      if (st.moving) {
        const speed = Math.min(4.2, 1.5 + d * 0.8);
        const step = Math.min(d - 2.2, speed * dt);
        const nx = group.position.x + (dx / d) * step;
        const nz = group.position.z + (dz / d) * step;
        const p = { x: nx, z: nz };
        pushOut(p, colliders, 0.3);
        group.position.x = p.x;
        group.position.z = p.z;
        group.rotation.y = Math.atan2(-dx, -dz);
      }
      // Beim Gehen leicht auf und ab
      group.position.y = st.moving ? Math.abs(Math.sin(st.t * 9)) * 0.03 : 0;
    },
  };
}
