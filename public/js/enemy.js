import * as THREE from 'three';
import { pushOut } from './player.js';
import { MIC_YELLOW, MIC_RED } from './mic.js';

const HEAR_RANGE = 22;   // Hörweite in Metern bei Lautstärke 1
const VOICE_RED_RANGE = 16;     // Versteckt, laut: der Wächter hört dich genau
const VOICE_YELLOW_RANGE = 12;  // Versteckt, leise: er ahnt ungefähr, wo du bist
// Prüft, ob zwischen zwei Punkten ein Hindernis liegt (Abtasten entlang der Strecke)
function sightBlocked(ax, az, bx, bz, colliders) {
  if (!colliders) return false;
  const d = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(1, Math.ceil(d / 0.5));
  for (let i = 1; i < steps; i++) {
    const t = i / steps, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    for (const c of colliders) {
      if (c.type === 'circle') {
        if (Math.hypot(x - c.x, z - c.z) < c.r) return true;
      } else if (x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ) {
        return true;
      }
    }
  }
  return false;
}

const SEE_RANGE = 7;     // Sichtweite aus der Nähe (nicht geduckt)
const FLASH_RANGE = 22;  // Im Lichtkegel der Taschenlampe wird man auch aus der Ferne gesehen
const CATCH_RANGE = 1.3; // Abstand, ab dem man gefunden wird

// Der Gegner läuft auf dem Host-Rechner. Andere Spieler bekommen nur seine Position.
export class Stalker {
  constructor(parent, x, z, home) {
    this.group = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 1 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 2.1, 8), dark);
    body.position.y = 1.05;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), dark);
    head.position.set(0, 2.25, 0.04);
    // Geweih: zwei Stangen mit Enden, aus Rinde-Braun
    const bark = new THREE.MeshStandardMaterial({ color: 0x2a2117, roughness: 1 });
    for (const side of [-1, 1]) {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 0.95, 6), bark);
      beam.position.set(side * 0.2, 0.5, 0);
      beam.rotation.z = -side * 0.4;
      head.add(beam);
      for (const [y, x] of [[0.25, 0.42], [0.5, 0.5]]) {
        const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.4, 5), bark);
        tine.position.set(side * x, y, 0);
        tine.rotation.z = side * 0.9;
        head.add(tine);
      }
    }
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
    for (const ex of [-0.07, 0.07]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), eyeMat);
      eye.position.set(ex, 0.02, 0.16);
      head.add(eye);
    }
    this.group.add(body, head);
    parent.add(this.group);

    this.x = x;
    this.z = z;
    this.yaw = 0;
    this.home = home;
    this.state = 'wander';   // wander | investigate | hunt
    this.goal = null;
    this.lastSeen = null;
    this.lostT = 0;
    this.wanderGoal = null;
    this.wanderT = 0;
    this.pickWander();
    this.sync();
  }

  pickWander() {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * 28;
    this.wanderGoal = { x: this.home.x + Math.cos(a) * r, z: this.home.z + Math.sin(a) * r };
    this.wanderT = 4 + Math.random() * 6;
  }

  sync() {
    this.group.position.set(this.x, 0, this.z);
    this.group.rotation.y = this.yaw;
  }

  // humans: [{ id, x, z, hidden, crouch, noise, flashOn, fx, fz }]
  // Rückgabe: IDs der Spieler, die in diesem Frame gefunden wurden
  update(dt, humans, colliders) {
    const caught = [];
    let seen = null, seenD = Infinity, heard = null, near = null;

    // Ungefähre Position für „halb bemerkt“: wechselt alle 1,5 s, nicht jeden Frame
    this.approxT = (this.approxT || 0) - dt;
    if (this.approxT <= 0 || !this.approxOff) {
      this.approxT = 1.5;
      const a = Math.random() * Math.PI * 2, r = 2.5 + Math.random() * 1.5;
      this.approxOff = { x: Math.cos(a) * r, z: Math.sin(a) * r };
    }

    for (const h of humans) {
      const dx = h.x - this.x, dz = h.z - this.z;
      const d = Math.hypot(dx, dz);
      if (!h.hidden && d < CATCH_RANGE) caught.push(h.id);
      if (h.hidden) {
        // Versteckt: nur die Stimme über das Mikrofon kann verraten
        if (h.mic >= MIC_RED && d < VOICE_RED_RANGE && !heard) heard = h;
        else if (h.mic >= MIC_YELLOW && d < VOICE_YELLOW_RANGE && !near) near = h;
        continue;
      }
      if (d < 0.01) continue;

      // Richtung vom Spieler zum Gegner
      const toMeX = -dx / d, toMeZ = -dz / d;
      const walled = sightBlocked(this.x, this.z, h.x, h.z, colliders);
      let spotted = d < SEE_RANGE && !h.crouch && !walled;
      if (!spotted && !walled && h.flashOn && d < FLASH_RANGE && toMeX * h.fx + toMeZ * h.fz > 0.985) {
        spotted = true; // im Lichtkegel
      }
      if (spotted) {
        if (d < seenD) { seen = h; seenD = d; }
      } else if (h.noise > 0 && d < h.noise * HEAR_RANGE && !heard) {
        heard = h;
      }
    }

    // Zustandswechsel
    if (seen) {
      this.state = 'hunt';
      this.lastSeen = { x: seen.x, z: seen.z };
      this.lostT = 0;
    } else if (this.state === 'hunt') {
      this.lostT += dt;
      if (this.lostT > 4) {
        this.state = 'investigate';
        this.goal = this.lastSeen;
      }
    }
    if (heard && this.state !== 'hunt') {
      this.state = 'investigate';
      this.goal = { x: heard.x, z: heard.z };
    } else if (near && this.state !== 'hunt') {
      this.state = 'investigate';
      this.goal = { x: near.x + this.approxOff.x, z: near.z + this.approxOff.z };
    }

    // Untersuchen-Zähler nur während des Untersuchens laufen lassen
    if (this.state !== 'investigate') this.investT = 0;

    // Bewegung
    let goal = null, speed = 1.0;
    if (this.state === 'hunt') {
      goal = this.lastSeen;
      speed = 3.4;
    } else if (this.state === 'investigate') {
      goal = this.goal;
      speed = 2.0;
      // Kommt er nicht an (z. B. Ziel hinter einer Wand), gibt er nach 12 s auf
      this.investT = (this.investT || 0) + dt;
      if (this.investT > 12) {
        this.investT = 0;
        this.state = 'wander';
        this.pickWander();
        goal = this.wanderGoal;
      }
      if (!goal || Math.hypot(goal.x - this.x, goal.z - this.z) < 1.2) {
        this.state = 'wander';
        this.pickWander();
      }
    } else {
      goal = this.wanderGoal;
      speed = 1.0;
      this.wanderT -= dt;
      if (this.wanderT <= 0 || Math.hypot(goal.x - this.x, goal.z - this.z) < 1) {
        this.pickWander();
        goal = this.wanderGoal;
      }
    }

    if (goal) {
      const dx = goal.x - this.x, dz = goal.z - this.z, d = Math.hypot(dx, dz);
      if (d > 0.05) {
        const step = Math.min(d, speed * dt);
        this.x += (dx / d) * step;
        this.z += (dz / d) * step;
        this.yaw = Math.atan2(dx, dz);
      }
    }

    const p = { x: this.x, z: this.z };
    pushOut(p, colliders, 0.35);
    this.x = p.x;
    this.z = p.z;
    this.sync();
    return caught;
  }

  snapshot() {
    return { x: this.x, z: this.z, yaw: this.yaw, state: this.state };
  }

  applySnapshot(d) {
    this.x = d.x;
    this.z = d.z;
    this.yaw = d.yaw;
    this.state = d.state;
    this.sync();
  }
}
