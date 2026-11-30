/**
 * AI.js - Intelligent enemy AI with state machine, cover usage, detection, and combat.
 * Friendly AI shares the same code with a team flag.
 */

import * as THREE from '../lib/three.module.js';
import { Utils } from '../engine/Utils.js';

export class AISoldier {
  constructor(id, team, position, world, audio, weaponDef) {
    this.id = id;
    this.team = team; // 'enemy' or 'friendly'
    this.world = world;
    this.audio = audio;

    // Visual model
    this.model = buildAIModel(team);
    this.model.position.copy(position);
    this.model.castShadow = true;
    this.model.receiveShadow = true;
    world.scene.add(this.model);

    // Physics-lite position (simple AABB)
    this.position = position.clone();
    this.velocity = new THREE.Vector3();
    this.height = 1.7;
    this.radius = 0.35;
    this.eyeHeight = 1.6;

    // State
    this.state = 'idle'; // idle, patrol, chase, attack, cover, retreat, investigate
    this.stateTimer = 0;
    this.patrolPoint = position.clone();
    this.patrolIndex = 0;
    this.patrolPoints = [];

    // Side for scoring (A/B). Behavior team is 'enemy' or 'friendly'.
    this.side = team === 'enemy' ? 'B' : 'A';

    // Combat
    this.health = 100;
    this.maxHealth = 100;
    this.dead = false;
    this.weaponDef = weaponDef || { damage: 22, rpm: 650, accuracy: 0.03, range: 150, kickPitch: 0.1, kickYaw: 0.06, fireInterval: 60/650 };
    this.nextFire = 0;
    this.recoilPitch = 0;
    this.lastShotTime = 0;
    this.ammo = 60;
    this.mag = 30;
    this.magSize = 30;
    this.reloadTimer = 0;
    this.reloading = false;

    // Detection
    this.detectRange = 90;
    this.detectCone = Math.PI / 2; // 90 deg
    this.lastSeenPlayerPos = null;
    this.lostPlayerTimer = 0;

    // Cover
    this.coverPoint = null;
    this.coverTimer = 0;

    // Timers
    this.idleTimer = 0;
    this.wanderTimer = 0;

    // Aim (where the AI is looking, for shooting)
    this.yaw = 0;
    this.pitch = 0;

    // Friendly behavior
    this.followPlayer = false;
    this.followDistance = 4;
  }

  // Called by AISystem each frame
  update(dt, player, aiList, time) {
    if (this.dead) {
      this.model.visible = false;
      return;
    }

    this.recoilPitch = Math.max(0, this.recoilPitch - dt * 8);
    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloading = false;
        const needed = this.magSize - this.mag;
        const take = Math.min(needed, this.ammo);
        this.mag += take;
        this.ammo -= take;
      }
    }

    // Detection
    const visible = this._canSeePlayer(player);
    if (visible) {
      this.lastSeenPlayerPos = player.position.clone();
      this.lostPlayerTimer = 0;
    } else if (this.lastSeenPlayerPos) {
      this.lostPlayerTimer += dt;
    }

    // State machine
    if (this.dead) return;

    const distToPlayer = this.lastSeenPlayerPos ? this.position.distanceTo(this.lastSeenPlayerPos) : 999;
    const inCombatRange = distToPlayer < this.weaponDef.range;
    const hasLOS = visible;

    // Decide state
    if (this.team === 'enemy') {
      this._updateEnemyState(dt, player, distToPlayer, inCombatRange, hasLOS);
    } else {
      this._updateFriendlyState(dt, player, distToPlayer, inCombatRange, hasLOS);
    }

    // Execute movement
    this._move(dt);
    this._snapToGround();

    // Shooting
    this._tryShoot(dt, player, time);

    // Update model transform
    this.model.position.copy(this.position);
    this.model.position.y += this.height / 2;
    this.model.rotation.y = this.yaw;
    // recoil visual
    this.model.rotation.x = -this.recoilPitch * 0.5;
  }

  _updateEnemyState(dt, player, dist, inRange, hasLOS) {
    // Retreat when low health
    if (this.health < 30 && dist < 40 && Math.random() < 0.02) {
      this.state = 'retreat';
      this.stateTimer = 4;
    }

    switch (this.state) {
      case 'idle':
      case 'patrol':
        this._patrol(dt);
        if (hasLOS && inRange) {
          this.state = 'attack';
        } else if (hasLOS) {
          this.state = 'chase';
        } else if (this.lastSeenPlayerPos && this.lostPlayerTimer < 3) {
          this.state = 'investigate';
        }
        break;
      case 'chase':
        this._moveToward(dt, this.lastSeenPlayerPos, 1.0);
        if (hasLOS && inRange) this.state = 'attack';
        else if (!this.lastSeenPlayerPos || this.lostPlayerTimer > 5) this.state = 'patrol';
        break;
      case 'attack':
        this._faceTarget(this.lastSeenPlayerPos);
        // strafe a bit
        if (Math.random() < 0.01) {
          const cover = this.world.findCover ? this.world.findCover(this.position, this.lastSeenPlayerPos) : null;
          if (cover) { this.coverPoint = cover; this.state = 'cover'; }
        }
        if (!hasLOS || !inRange) {
          this.state = 'chase';
        }
        break;
      case 'cover':
        if (this.coverPoint) this._moveToward(dt, this.coverPoint, 0.9);
        this._faceTarget(this.lastSeenPlayerPos);
        this.stateTimer += dt;
        if (this.stateTimer > 2.5 || !this.lastSeenPlayerPos) {
          this.state = 'chase';
          this.stateTimer = 0;
          this.coverPoint = null;
        }
        break;
      case 'retreat':
        const away = this.position.clone().sub(this.lastSeenPlayerPos || player.position).normalize();
        this._moveToward(dt, this.position.clone().addScaledVector(away, 15), 1.2);
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.state = 'patrol';
          this.health = Math.min(this.maxHealth, this.health + 10); // regen slightly
        }
        break;
      case 'investigate':
        this._moveToward(dt, this.lastSeenPlayerPos, 0.7);
        this.idleTimer += dt;
        if (this.idleTimer > 4) { this.state = 'patrol'; this.idleTimer = 0; this.lastSeenPlayerPos = null; }
        break;
    }
  }

  _updateFriendlyState(dt, player, dist, inRange, hasLOS) {
    // Friendlies follow the player and patrol; they never fire on the player.
    const distToPlayer = this.position.distanceTo(player.position);
    if (!this.followPlayer && distToPlayer > 10) this.followPlayer = true;

    if (this.health < 40) {
      // retreat behind player when hurt
      const away = this.position.clone().sub(player.position).normalize();
      this._moveToward(dt, this.position.clone().addScaledVector(away, 8), 1.0);
      this.state = 'retreat';
    } else if (this.followPlayer && distToPlayer > this.followDistance) {
      this.state = 'chase';
      this._moveToward(dt, player.position, 0.8);
    } else {
      this.state = 'patrol';
      this._patrol(dt);
    }
  }

  _patrol(dt) {
    this.wanderTimer += dt;
    if (this.wanderTimer > 5 || this.position.distanceTo(this.patrolPoint) < 1) {
      // pick new wander point near origin
      const r = 12;
      this.patrolPoint.set(
        this.patrolPoint.x + (Math.random() - 0.5) * r * 2,
        this.position.y,
        this.patrolPoint.z + (Math.random() - 0.5) * r * 2
      );
      this.wanderTimer = 0;
    }
    this._moveToward(dt, this.patrolPoint, 0.55);
  }

  _moveToward(dt, target, speedMult) {
    const dir = new THREE.Vector3().subVectors(target, this.position);
    dir.y = 0;
    const dist = dir.length();
    if (dist > 0.5) {
      dir.normalize();
      const speed = 3.4 * speedMult;
      // Simple collision: don't walk into walls (slide along)
      const next = this.position.clone().addScaledVector(dir, speed * dt);
      if (!this.world.collidesAt(next, this.radius, this.height)) {
        this.position.copy(next);
      } else {
        // slide: try moving along x or z only
        const nx = this.position.clone().addScaledVector(dir.set(dir.x, 0, 0), speed * dt);
        const nz = this.position.clone().addScaledVector(dir.set(0, 0, dir.z), speed * dt);
        if (!this.world.collidesAt(nx, this.radius, this.height)) this.position.copy(nx);
        else if (!this.world.collidesAt(nz, this.radius, this.height)) this.position.copy(nz);
      }
    }
    this._faceTarget(target);
  }

  _snapToGround() {
    const colliders = this.world.colliders || [];
    const halfR = this.radius;
    let groundY = null;
    for (const c of colliders) {
      if (this.position.x >= c.min.x - halfR && this.position.x <= c.max.x + halfR &&
          this.position.z >= c.min.z - halfR && this.position.z <= c.max.z + halfR) {
        // candidate surface below
        if (c.min.y < this.position.y && c.max.y >= this.position.y - 0.1) {
          const surf = c.max.y;
          if (groundY === null || surf > groundY) groundY = surf;
        }
      }
    }
    if (groundY !== null) {
      this.position.y = Math.max(this.position.y, groundY);
    }
  }

  _faceTarget(target) {
    const dir = new THREE.Vector3().subVectors(target, this.position);
    dir.y = 0;
    if (dir.length() > 0.01) {
      this.yaw = Math.atan2(dir.x, -dir.z);
    }
  }

  _canSeePlayer(player) {
    if (player.dead) return false;
    const eye = new THREE.Vector3(this.position.x, this.position.y + this.eyeHeight, this.position.z);
    const toPlayer = new THREE.Vector3().subVectors(player.position, eye);
    const dist = toPlayer.length();
    if (dist > this.detectRange) return false;
    toPlayer.normalize();
    // facing cone
    const forward = new THREE.Vector3(Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const dot = forward.dot(toPlayer);
    if (dot < Math.cos(this.detectCone / 2)) return false;
    // line of sight raycast (ignore the AI itself and player)
    const hit = this.world.raycast(eye, toPlayer, dist);
    return !hit || hit.entity === player || hit.distance >= dist * 0.98;
  }

  _tryShoot(dt, player, time) {
    if (this.dead || this.reloading || this.mag <= 0) return;
    if (this.lastSeenPlayerPos && time >= this.nextFire) {
      const dist = this.position.distanceTo(this.lastSeenPlayerPos);
      const canSee = this._canSeePlayer({ position: this.lastSeenPlayerPos, dead: false });
      if (canSee && dist < this.weaponDef.range && Math.random() < 0.7) {
        this._shoot(dt, player, time);
      } else if (this.ammo === 0 || this.mag === 0) {
        this._startReload();
      }
    } else if (this.mag === 0 || (this.ammo === 0 && this.mag === 0)) {
      this._startReload();
    }
  }

  _shoot(dt, player, time) {
    this.nextFire = time + this.weaponDef.fireInterval;
    this.mag--;
    this.recoilPitch = 0.4;
    // Muzzle position (approx)
    const muzzle = new THREE.Vector3(this.position.x, this.position.y + this.eyeHeight - 0.1, this.position.z);
    const dir = new THREE.Vector3().subVectors(this.lastSeenPlayerPos, muzzle);
    dir.y += 0.05; // slight aim up
    dir.normalize();

    // spread
    const spread = this.weaponDef.accuracy;
    const r1 = Math.random() * Math.PI * 2;
    const r2 = Math.sqrt(Math.random());
    const right = new THREE.Vector3(Math.cos(r1), 0, Math.sin(r1)).multiplyScalar(r2 * spread);
    const up = new THREE.Vector3(0, r2 * spread, 0);
    dir.add(right).add(up).normalize();

    // tracer visual
    this.world.addTracer ? this.world.addTracer(muzzle, dir) : null;

    // sound
    if (this.audio) this.audio.play('shot_rifle', { pos: muzzle, volume: 0.5 });

    // raycast hit player?
    const hit = this.world.raycast(muzzle, dir, this.weaponDef.range);
    if (hit && hit.entity === player) {
      const dmg = this.weaponDef.damage;
      player.takeDamage(dmg, this, 'body');
      if (this.audio) this.audio.play('hitmarker', { volume: 0.4 });
    }

    if (this.mag <= 0) this._startReload();
  }

  _startReload() {
    if (this.reloading || this.ammo === 0) return;
    this.reloading = true;
    this.reloadTimer = 2.0;
  }

  takeDamage(amount, source, hitPart) {
    if (this.dead) return false;
    const mult = { head: 2.0, body: 1.0, limb: 0.8 }[hitPart] || 1.0;
    this.health = Math.max(0, this.health - amount * mult);
    // react
    this.recoilPitch = 0.3;
    if (this.health <= 0) {
      this.die();
      return true;
    }
    // if enemy and taking damage, become aggressive
    if (this.team === 'enemy') {
      this.state = 'attack';
      this.lastSeenPlayerPos = source ? source.position : this.lastSeenPlayerPos;
    }
    return true;
  }

  die() {
    this.dead = true;
    this.world.onAIDeath ? this.world.onAIDeath(this) : null;
  }

  dispose() {
    if (this.model && this.model.parent) this.model.parent.remove(this.model);
  }
}

/* ---------- AI model builder ---------- */

function buildAIModel(team) {
  const group = new THREE.Group();
  const uniform = team === 'enemy' ? 0x5a2a2a : 0x2a4a5a;
  const skin = 0xe0ac69;
  const gear = 0x333333;

  const matBody = new THREE.MeshStandardMaterial({ color: uniform, roughness: 0.7, metalness: 0.2 });
  const matSkin = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.8, metalness: 0.1 });
  const matGear = new THREE.MeshStandardMaterial({ color: gear, roughness: 0.6, metalness: 0.3 });

  // Body
  group.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.7, 0.3), matBody));
  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), matSkin);
  head.position.set(0, 0.5, 0);
  group.add(head);
  // Helmet
  const helm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.3), matGear);
  helm.position.set(0, 0.62, 0);
  group.add(helm);
  // Legs
  group.add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.55, 0.28), matBody));
  group.children[group.children.length-1].position.set(0, 0.1, 0);
  // Arms
  group.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.14), matSkin));
  group.children[group.children.length-1].position.set(-0.28, 0.3, 0);
  group.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.14), matSkin));
  group.children[group.children.length-1].position.set(0.28, 0.3, 0);

  group.traverse((c) => { c.castShadow = true; c.receiveShadow = true; });
  return group;
}
