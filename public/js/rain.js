import * as THREE from 'three';

// Regen: feine Striche, die um die Kamera fallen. Wird bei der Grafikstufe "Kartoffel" ausgeschaltet.
const COUNT = 900;
const BOX = { x: 40, y: 22, z: 40 };
const wrap = (v, h) => v - h * Math.round(v / h); // Abstand zur Kamera in den Kasten zurückholen

export class Rain {
  constructor(scene) {
    this.base = new Float32Array(COUNT * 3); // Weltposition jedes Tropfens
    this.speed = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) this.respawn(i, true);
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(COUNT * 6); // je Tropfen zwei Punkte für einen Strich
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mesh = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({
      color: 0x9fb4c8, transparent: true, opacity: 0.25, depthWrite: false,
    }));
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  respawn(i, anywhere) {
    this.base[i * 3] = (Math.random() - 0.5) * BOX.x;
    this.base[i * 3 + 1] = anywhere ? Math.random() * BOX.y : BOX.y;
    this.base[i * 3 + 2] = (Math.random() - 0.5) * BOX.z;
    this.speed[i] = 14 + Math.random() * 6;
  }

  update(dt, cam) {
    for (let i = 0; i < COUNT; i++) {
      this.base[i * 3 + 1] -= this.speed[i] * dt;
      if (this.base[i * 3 + 1] < 0) this.respawn(i, false);
      // Tropfen bleiben um die Kamera herum
      const x = cam.x + wrap(this.base[i * 3] - cam.x, BOX.x);
      const z = cam.z + wrap(this.base[i * 3 + 2] - cam.z, BOX.z);
      const y = this.base[i * 3 + 1];
      const p = i * 6;
      this.pos[p] = x;
      this.pos[p + 1] = y + 0.6;
      this.pos[p + 2] = z;
      this.pos[p + 3] = x - 0.05; // leichte Schräge
      this.pos[p + 4] = y;
      this.pos[p + 5] = z;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }
}
