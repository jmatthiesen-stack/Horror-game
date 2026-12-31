import * as THREE from 'three';

export const PLAYER_RADIUS = 0.3;

// Schiebt einen Punkt (x, z) aus allen Hindernissen heraus.
export function pushOut(p, colliders, r) {
  for (const c of colliders) {
    if (c.type === 'circle') {
      const dx = p.x - c.x, dz = p.z - c.z;
      const d = Math.hypot(dx, dz), min = c.r + r;
      if (d < min && d > 1e-6) {
        p.x = c.x + (dx / d) * min;
        p.z = c.z + (dz / d) * min;
      }
    } else {
      const cx = Math.min(Math.max(p.x, c.minX), c.maxX);
      const cz = Math.min(Math.max(p.z, c.minZ), c.maxZ);
      const dx = p.x - cx, dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        p.x = cx + (dx / d) * r;
        p.z = cz + (dz / d) * r;
      } else {
        // Punkt steckt im Rechteck: an der nächsten Kante herausschieben
        const l = p.x - c.minX, rt = c.maxX - p.x, b = p.z - c.minZ, f = c.maxZ - p.z;
        const m = Math.min(l, rt, b, f);
        if (m === l) p.x = c.minX - r;
        else if (m === rt) p.x = c.maxX + r;
        else if (m === b) p.z = c.minZ - r;
        else p.z = c.maxZ + r;
      }
    }
  }
}

export class Player {
  constructor(camera) {
    this.camera = camera;
    this.pos = new THREE.Vector3();
    this.preHide = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.eyeY = 1.65;

    this.crouch = false;
    this.moving = false;
    this.sprint = false;
    this.stamina = 1;      // Ausdauer 0..1
    this.exhausted = false; // außer Atem: erst wieder rennen, wenn Ausdauer über 30 %
    this.hidden = false;
    this.carryingBag = false;

    this.flashOn = false;
    this.battery = 1;
    this.spareBatteries = 1;
    this.hasKey = false;

    this.phoneOpen = false;
    this.phoneBattery = 0.7;

    this.noise = 0;      // 0..1, wie laut man gerade ist (Gegner hören das)
    this.mic = 0;        // 0..1, Stimme über das Mikrofon – nur im Versteck wirksam
    this.invuln = 0;     // kurze Schutzzeit nach einem Fund

    // Taschenlampe: hängt an der Kamera
    this.light = new THREE.SpotLight(0xffe2b0, 0, 35, Math.PI / 7, 0.5, 1.4);
    this.light.position.set(0.12, -0.1, 0);
    this.light.target.position.set(0, 0, -10);
    camera.add(this.light, this.light.target);
  }

  reset(spawn) {
    this.pos.set(spawn.x, 0, spawn.z);
    this.yaw = spawn.yaw;
    this.pitch = 0;
    this.crouch = false;
    this.hidden = false;
    this.carryingBag = false;
    this.flashOn = false;
    this.battery = 1;
    this.spareBatteries = 1;
    this.hasKey = false;
    this.phoneOpen = false;
    this.phoneBattery = 0.7;
    this.noise = 0;
    this.invuln = 0;
  }

  respawn(spawn) {
    this.pos.set(spawn.x, 0, spawn.z);
    this.hidden = false;
    this.flashOn = false;
    this.invuln = 3;
  }

  look(dx, dy) {
    if (this.phoneOpen) return;
    this.yaw -= dx * 0.0022;
    this.pitch = Math.max(-1.3, Math.min(1.3, this.pitch - dy * 0.0022));
  }

  fwd() {
    return { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) };
  }

  hideAt(spot) {
    this.preHide.copy(this.pos);
    this.hidden = true;
    this.crouch = false;
    this.flashOn = false;
    this.pos.set(spot.x, 0, spot.z);
    if (spot.yaw !== undefined) this.yaw = spot.yaw;
  }

  unhide() {
    this.hidden = false;
    this.pos.copy(this.preHide);
  }

  update(dt, input, colliders, micLevel) {
    this.invuln = Math.max(0, this.invuln - dt);
    const wantSprint = input.sprint && !this.crouch;
    this.sprint = wantSprint && !this.exhausted && this.stamina > 0;
    if (this.sprint) {
      this.stamina = Math.max(0, this.stamina - dt * 0.22);
      if (this.stamina <= 0) this.exhausted = true;
    } else {
      this.stamina = Math.min(1, this.stamina + dt * 0.14);
    }
    if (this.exhausted && this.stamina > 0.3) this.exhausted = false;

    let mx = 0, mz = 0;
    if (!this.hidden && !this.phoneOpen) {
      if (input.forward) mz -= 1;
      if (input.back) mz += 1;
      if (input.left) mx -= 1;
      if (input.right) mx += 1;
    }
    this.moving = mx !== 0 || mz !== 0;

    if (this.moving) {
      const len = Math.hypot(mx, mz);
      mx /= len;
      mz /= len;
      let speed = this.crouch ? 1.3 : this.sprint ? 4.4 : 2.5;
      if (this.carryingBag) speed *= 0.75;
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
      const dx = mx * c + mz * s;
      const dz = -mx * s + mz * c;
      this.pos.x += dx * speed * dt;
      pushOut(this.pos, colliders, PLAYER_RADIUS);
      this.pos.x = Math.max(-90, Math.min(90, this.pos.x));
      this.pos.z = Math.max(-90, Math.min(90, this.pos.z));
      this.pos.z += dz * speed * dt;
      pushOut(this.pos, colliders, PLAYER_RADIUS);
      this.pos.x = Math.max(-90, Math.min(90, this.pos.x));
      this.pos.z = Math.max(-90, Math.min(90, this.pos.z));
    }

    // Lärm: Schritte, Rennen, Gepäck – und Stimme (Mikrofon oder Taste V)
    let footsteps = 0;
    if (this.moving && !this.hidden) {
      if (this.crouch) footsteps = 0.12;
      else if (this.sprint) footsteps = this.carryingBag ? 0.6 : 0.9;
      else footsteps = this.carryingBag ? 0.5 : 0.35;
    }
    // Die Stimme zählt nur im Versteck: dort hört der Wächter das Mikrofon. Sonst ist es aus.
    this.noise = footsteps;
    this.mic = this.hidden ? (input.voice ? 0.85 : micLevel) : 0;

    // Augenhöhe
    const eyeTarget = this.hidden ? 1.0 : this.crouch ? 0.95 : 1.65;
    this.eyeY += (eyeTarget - this.eyeY) * Math.min(1, dt * 10);
  }

  updateLight(dt) {
    if (this.flashOn) {
      this.battery = Math.max(0, this.battery - dt / 150);
      if (this.battery <= 0) this.flashOn = false;
    }
    const flicker = this.flashOn && this.battery < 0.15 && Math.random() < 0.15 ? 0 : 1;
    this.light.intensity = this.flashOn ? 40 * flicker : 0;
    if (this.phoneOpen) this.phoneBattery = Math.max(0, this.phoneBattery - dt / 1200);
  }

  applyCamera(cam) {
    cam.position.set(this.pos.x, this.eyeY, this.pos.z);
    cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}
