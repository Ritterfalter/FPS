/**
 * Weapon.js - Individual weapon instance: model, animations, firing, reload, effects.
 * The 3D model is built from Three.js primitives (no external assets required).
 */

import * as THREE from '../lib/three.module.js';
import { MuzzleFlash } from './MuzzleFlash.js';

export class Weapon {
  constructor(def, audio) {
    this.def = def;
    this.audio = audio;
    this.scene = null;

    // State copied from def
    this.id = def.id;
    this.name = def.name;
    this.slot = def.slot;
    this.fireMode = def.fireMode;
    this.rpm = def.rpm;
    this.damage = def.damage;
    this.range = def.range;
    this.accuracy = def.accuracy;
    this.recoil = def.recoil;
    this.magSize = def.magSize;
    this.reloadTime = def.reloadTime;
    this.kickPitch = def.kickPitch;
    this.kickYaw = def.kickYaw;
    this.melee = !!def.melee;
    this.pellets = def.pellets || 1;
    this.reloadShell = !!def.reloadShell;

    // Ammo
    this.mag = def.mag;
    this.reserve = def.reserve;

    // Timers
    this.nextFireTime = 0;
    this.reloading = false;
    this.reloadTimer = 0;
    this.lastFire = 0;

    // Aim
    this.aiming = false;
    this.aimProgress = 0; // 0 hip, 1 aimed

    // Model
    this.model = buildWeaponModel(def.model || 'rifle');
    this.model.visible = false;

    // Muzzle attachment point (in model local space, world updated)
    this.muzzleWorld = new THREE.Vector3();

    // Recoil / spread state
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.spread = 0;
    this.recoilVisual = new THREE.Euler(0, 0, 0);

    // Animation offsets (local to model)
    this.offset = new THREE.Vector3(0.4, -0.25, -0.6); // hip position
    this.rotation = new THREE.Euler(0, 0, 0);
    this.bobTime = 0;

    // Tracers & effects
    this.tracers = [];
    this.muzzleFlash = new MuzzleFlash();

    // Semi-auto trigger reset
    this.triggerHeld = false;

    // Impact decals (simple)
    this.impacts = [];
  }

  equip() {
    this.model.visible = true;
    this.aimProgress = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.model.position.set(this.offset.x, this.offset.y, this.offset.z);
    this.model.rotation.set(0, 0, 0);
    if (this.scene && this.muzzleFlash && !this.muzzleFlash.mesh) {
      this.muzzleFlash.init(this.scene);
    }
  }

  unequip() {
    this.model.visible = false;
    this.reloading = false;
    this.reloadTimer = 0;
    this.triggerHeld = false;
  }

  setAiming(aiming) {
    if (this.reloading && this.melee === false) return;
    this.aiming = aiming;
  }

  update(dt, camera, movement) {
    // Timers
    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.finishReload();
      }
    }

    // Aim progress
    const targetAim = this.aiming ? 1 : 0;
    const speed = this.def.adsSpeed * dt;
    this.aimProgress = THREE.MathUtils.lerp(this.aimProgress, targetAim, speed);
    if (Math.abs(this.aimProgress - targetAim) < 0.001) this.aimProgress = targetAim;

    // Recoil decay
    this.recoilPitch = THREE.MathUtils.lerp(this.recoilPitch, 0, 1 - Math.exp(-this.def.recoilRecovery * dt));
    this.recoilYaw = THREE.MathUtils.lerp(this.recoilYaw, 0, 1 - Math.exp(-this.def.recoilRecovery * dt));
    this.spread = Math.max(0, this.spread - this.def.spreadDecay * dt);

    // Bobbing while moving
    const moving = movement.move.length() > 0.1 && movement.grounded;
    const speedMult = movement.sprinting ? 1.6 : movement.tactical ? 1.0 : movement.crouching ? 0.6 : 1.0;
    if (moving && this.aimProgress < 0.5) {
      this.bobTime += dt * 8 * speedMult;
    } else {
      this.bobTime = THREE.MathUtils.lerp(this.bobTime, 0, 1 - Math.exp(-10 * dt));
    }

    // Compute model transform
    this._buildTransform(camera, movement);

    // Update tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      t.pos.addScaledVector(t.dir, t.speed * dt);
      if (t.life <= 0) this.tracers.splice(i, 1);
    }

    // Impacts fade
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      this.impacts[i].life -= dt;
      if (this.impacts[i].life <= 0) this.impacts.splice(i, 1);
    }
  }

  _buildTransform(camera, movement) {
    const m = this.model;
    const aim = this.aimProgress;

    // Position: blend hip -> aim (center of view)
    const hipPos = this.offset.clone();
    const aimPos = new THREE.Vector3(0, -0.05, -0.35); // centered in view
    const pos = hipPos.clone().lerp(aimPos, aim);

    // Bobbing
    if (this.bobTime > 0.001 && aim < 0.6) {
      pos.x += Math.sin(this.bobTime) * 0.015 * (1 - aim);
      pos.y += Math.abs(Math.cos(this.bobTime * 2)) * 0.012 * (1 - aim);
    }

    // Recoil visual offset (kick gun up/back)
    pos.z += this.recoilPitch * 0.3;

    m.position.copy(pos);

    // Rotation
    const rot = new THREE.Euler();
    // Base idle angle
    rot.x = -0.2 + this.recoilPitch * 1.5;
    rot.y = this.recoilYaw * 1.0 + (aim > 0.5 ? 0 : Math.sin(this.recoilYaw) * 0.1);
    rot.z = this.recoilYaw * 0.5;

    // Lean with movement strafe
    if (movement.move.length() > 0.1) {
      rot.z += movement.move.x * 0.05 * (1 - aim);
    }

    m.rotation.copy(rot);
    m.rotation.x += this.recoilVisual.x;
    m.rotation.y += this.recoilVisual.y;

    // Update muzzle world position
    m.updateMatrixWorld();
    const muzzleLocal = new THREE.Vector3(0, 0.05, 0.18); // tip of barrel approx
    this.muzzleWorld.copy(muzzleLocal).applyMatrix4(m.matrixWorld);
  }

  canFire(time) {
    if (this.deadOrReloading()) return false;
    return time >= this.nextFireTime;
  }

  deadOrReloading() {
    return this.reloading || this.mag <= 0;
  }

  startTrigger() {
    this.triggerHeld = true;
  }

  endTrigger() {
    this.triggerHeld = false;
  }

  fire(time, camera, world) {
    if (this.melee) {
      this._meleeAttack(camera, world);
      return;
    }
    if (!this.canFire(time) || this.reloading || this.mag <= 0) return;
    if (this.reserve === 0 && this.mag === 0) return; // dry

    const interval = this.def.fireInterval;
    this.nextFireTime = time + interval;
    this.mag--;

    // Recoil
    const kick = this.kickPitch * (this.aiming ? 0.6 : 1.0);
    this.recoilPitch += kick;
    this.recoilYaw += (Math.random() - 0.5) * this.kickYaw;
    this.recoilVisual.set(kick * 2, (Math.random() - 0.5) * this.kickYaw * 2, 0);
    this.spread = Math.min(this.def.spreadMax, this.spread + this.def.spreadIncrease);

    // Camera kick
    camera.applyRecoil(kick * 1.2, this.kickYaw * (Math.random() - 0.5));

    // Muzzle flash
    this.muzzleFlash.trigger(this.muzzleWorld, camera.getViewQuaternion());

    // Sound
    if (this.audio) this.audio.play(this.def.fireSound, { pos: this.muzzleWorld, volume: 0.6 });

    // Tracer + hitscan
    const forward = camera.getForward();
    const right = camera.getRight();
    const up = new THREE.Vector3(0, 1, 0);

    const spread = this.accuracy + this.spread;
    const hipMult = this.aiming ? this.def.adsSpreadMultiplier : this.def.hipSpreadMultiplier;

    for (let p = 0; p < this.pellets; p++) {
      const dir = this._spreadDirection(forward, right, up, spread * hipMult);
      this._shootRay(dir, camera.position, world);
    }

    // Tracer
    if (this.def.tracer) {
      this.tracers.push({
        pos: this.muzzleWorld.clone(),
        dir: forward.clone(),
        speed: this.def.bulletSpeed,
        life: 0.06,
      });
    }

    this.lastFire = time;
  }

  _spreadDirection(forward, right, up, spread) {
    const r1 = Math.random() * Math.PI * 2;
    const r2 = Math.sqrt(Math.random());
    const offset = new THREE.Vector3(
      Math.cos(r1) * r2 * spread,
      Math.sin(r1) * r2 * spread,
      0
    );
    const dir = forward.clone()
      .add(right.clone().multiplyScalar(offset.x))
      .add(up.clone().multiplyScalar(offset.y))
      .normalize();
    return dir;
  }

  _shootRay(dir, origin, world) {
    // Hitscan raycast against world colliders + AI
    const hit = world.raycast(origin, dir, this.range);
    if (hit) {
      // Impact effect
      this._addImpact(hit.point, hit.normal, hit.materialType || 'concrete');

      // Damage entity
      if (hit.entity && hit.entity.takeDamage) {
        const dmg = this._damageAtDistance(hit.distance);
        hit.entity.takeDamage(dmg, this, hit.hitPart || 'body');
      }
    }
  }

  _damageAtDistance(distance) {
    // Damage falloff
    const falloffStart = this.range * 0.5;
    if (distance > falloffStart) {
      const t = (distance - falloffStart) / (this.range - falloffStart);
      return this.damage * (1 - t * 0.5);
    }
    return this.damage;
  }

  _addImpact(point, normal, type) {
    this.impacts.push({ point: point.clone(), normal: normal.clone(), type, life: 1.0 });
    if (this.audio) {
      const s = { concrete: 'impact_concrete', metal: 'impact_metal', wood: 'impact_wood', flesh: 'impact_flesh' }[type] || 'impact_concrete';
      this.audio.play(s, { pos: point, volume: 0.35 });
    }
  }

  _meleeAttack(camera, world) {
    const nextFire = this.def.fireInterval;
    this.nextFireTime = time + nextFire;
    const forward = camera.getForward();
    const dir = forward;
    const hit = world.raycast(this._ownerPosition(), dir, this.range);
    if (hit && hit.entity && hit.entity.takeDamage) {
      hit.entity.takeDamage(this.damage, this, 'body');
    }
    // swing animation
    this.recoilVisual.set(0.2, 0, 0);
    if (this.audio) this.audio.play('swing_melee', { volume: 0.4 });
  }

  reload() {
    if (this.reloading || this.mag >= this.magSize || this.reserve === 0) return;
    if (this.melee) return;
    this.reloading = true;
    this.reloadTimer = this.reloadTime;
    this.aiming = false;
    this.aimProgress = 0;
    if (this.audio) this.audio.play(this.def.reloadSound, { volume: 0.5 });
  }

  finishReload() {
    this.reloading = false;
    const needed = this.magSize - this.mag;
    const take = Math.min(needed, this.reserve);
    this.mag += take;
    this.reserve -= take;
  }

  // For melee: owner position from player (set externally)
  setOwnerPosition(pos) {
    this._ownerPos = pos;
  }
  _ownerPosition() {
    return this._ownerPos || new THREE.Vector3(0, 1.6, 0);
  }

  // Render: return list of meshes to add to scene (caller manages)
  getRenderObjects() {
    const objs = [this.model];
    this.tracers.forEach(t => { /* drawn separately by renderer */ });
    return objs;
  }

  getAmmo() {
    return { mag: this.mag, reserve: this.reserve, reloading: this.reloading, melee: this.melee };
  }

  // Attachment points (stub for attachment system)
  getAttachments() {
    return [];
  }
}

/* ---------- Model builders (primitive-based gun models) ---------- */

function buildWeaponModel(type) {
  const group = new THREE.Group();
  const dark = 0x2a2a2a;
  const metal = 0x4a4a4a;
  const black = 0x111111;
  const matBody = new THREE.MeshStandardMaterial({ color: dark, roughness: 0.6, metalness: 0.4 });
  const matMetal = new THREE.MeshStandardMaterial({ color: metal, roughness: 0.3, metalness: 0.8 });
  const matBlack = new THREE.MeshStandardMaterial({ color: black, roughness: 0.5, metalness: 0.2 });

  const box = (w, h, d, mat, x, y, z, rx, ry, rz) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    group.add(m);
    return m;
  };
  const cyl = (r, h, mat, x, y, z, rx, ry, rz) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    group.add(m);
    return m;
  };

  if (type === 'knife') {
    // Blade
    box(0.02, 0.35, 0.03, matMetal, 0, 0.18, 0, 0, 0, 0);
    // Handle
    box(0.02, 0.14, 0.05, matBlack, 0, 0.02, 0, 0, 0, 0);
    // Guard
    box(0.07, 0.02, 0.06, matMetal, 0, 0.11, 0, 0, 0, 0);
  } else if (type === 'pistol') {
    // Slide
    box(0.05, 0.09, 0.22, matMetal, 0.03, 0.04, 0, 0, 0, 0);
    // Frame / grip
    box(0.05, 0.16, 0.13, matBlack, -0.01, -0.03, -0.06, 0, 0, 0);
    // Barrel
    cyl(0.012, 0.14, matMetal, 0.03, 0.04, 0.18, 0, 0, 0);
    // Trigger
    box(0.015, 0.03, 0.02, matBlack, -0.025, -0.02, -0.02, 0, 0, 0);
    // Hammer
    box(0.015, 0.04, 0.015, matMetal, 0.045, 0.07, -0.04, 0, 0, 0);
  } else if (type === 'shotgun') {
    // Receiver
    box(0.06, 0.11, 0.18, matMetal, 0.02, 0.05, 0, 0, 0, 0);
    // Barrel
    cyl(0.02, 0.45, matMetal, 0.02, 0.05, 0.35, 0, 0, 0);
    // Stock
    box(0.05, 0.14, 0.22, matBlack, 0.02, -0.03, -0.22, 0, 0, 0);
    // Pump
    box(0.065, 0.08, 0.16, matMetal, 0.02, 0.05, 0.14, 0, 0, 0);
  } else if (type === 'sniper') {
    box(0.04, 0.1, 0.24, matMetal, 0.01, 0.05, 0, 0, 0, 0);
    cyl(0.014, 0.55, matMetal, 0.01, 0.05, 0.42, 0, 0, 0);
    box(0.05, 0.16, 0.28, matBlack, 0.01, -0.02, -0.3, 0, 0, 0);
    // Scope
    box(0.045, 0.05, 0.14, matBlack, 0.02, 0.11, 0.08, 0, 0, 0);
    box(0.035, 0.04, 0.07, matMetal, 0.02, 0.11, 0.16, 0, 0, 0);
  } else if (type === 'lmg') {
    box(0.07, 0.12, 0.3, matMetal, 0.03, 0.06, 0, 0, 0, 0);
    cyl(0.022, 0.6, matMetal, 0.03, 0.06, 0.45, 0, 0, 0);
    box(0.06, 0.16, 0.3, matBlack, 0.02, -0.03, -0.32, 0, 0, 0);
    // ammo box
    box(0.075, 0.09, 0.2, matMetal, 0.03, 0.06, 0.14, 0, 0, 0);
  } else if (type === 'smg') {
    box(0.05, 0.1, 0.18, matMetal, 0.02, 0.05, 0, 0, 0, 0);
    cyl(0.015, 0.26, matMetal, 0.02, 0.05, 0.22, 0, 0, 0);
    box(0.05, 0.14, 0.16, matBlack, 0.01, -0.03, -0.14, 0, 0, 0);
    box(0.055, 0.07, 0.09, matMetal, 0.02, 0.05, 0.12, 0, 0, 0);
  } else {
    // rifle default
    box(0.05, 0.11, 0.22, matMetal, 0.02, 0.05, 0, 0, 0, 0);
    cyl(0.016, 0.36, matMetal, 0.02, 0.05, 0.28, 0, 0, 0);
    box(0.05, 0.15, 0.28, matBlack, 0.01, -0.03, -0.3, 0, 0, 0);
    box(0.055, 0.08, 0.1, matMetal, 0.02, 0.05, 0.18, 0, 0, 0);
    // magazine
    box(0.035, 0.1, 0.05, matBlack, -0.025, -0.05, 0, 0, 0, 0);
  }

  group.traverse((c) => {
    c.castShadow = true;
    c.receiveShadow = true;
  });
  return group;
}
