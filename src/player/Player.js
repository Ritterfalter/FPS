/**
 * Player.js - Player entity: health, weapons, inventory, movement state, camera
 */

import { Camera } from './Camera.js';
import { Movement } from './Movement.js';
import { Weapon } from '../weapons/Weapon.js';
import { KEY } from '../engine/Input.js';

export class Player {
  constructor(world, audio) {
    this.world = world;
    this.audio = audio;

    this.camera = new Camera();
    this.movement = new Movement(this, world);

    this.position = this.movement.position;
    this.velocity = this.movement.velocity;

    // Health
    this.maxHealth = 100;
    this.health = 100;
    this.armor = 0;
    this.maxArmor = 50;
    this.dead = false;
    this.invulnerable = 0;

    // Camera mount height
    this.eyeHeight = 1.65;
    this.cameraOffset = new THREE.Vector3(0, this.eyeHeight, 0);

    // Weapons
    this.weapons = [];
    this.weaponIndex = 0;
    this.activeWeapon = null;
    this.weaponLower = false;

    // Interaction
    this.interactRange = 3.5;
    this.useKeyPressed = false;

    // Scene (set by Game) for FX init
    this.scene = null;

    // Death / respawn state
    this.respawnTimer = 0;
    this.respawnDelay = 3.0;

    // Stats (session)
    this.stats = {
      kills: 0, deaths: 0, shotsFired: 0, hits: 0, damageDealt: 0,
      captures: 0, revives: 0, repairs: 0, ammoResupplied: 0,
    };

    // Bindings
    this._onKeyDown = (e) => this._onKey(e, true);
    this._onKeyUp = (e) => this._onKey(e, false);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
  }

  _onKey(e, pressed) {
    if (this.dead) return;
    if (e.code === KEY.F && pressed) {
      this._attemptUse();
    }
    if (e.code === KEY.R && pressed) {
      this._reload();
    }
    if (e.code === KEY.C && pressed) {
      this.movement.crouching = !this.movement.crouching;
      if (this.movement.crouching) this.movement.prone = false;
    }
    if (e.code === KEY.Z && pressed) {
      this.movement.prone = !this.movement.prone;
      if (this.movement.prone) this.movement.crouching = false;
    }
    if (e.code === KEY.V && pressed) {
      this._throwGrenade();
    }
    // Weapon slots
    if (e.code === KEY.ONE && pressed) this._switchWeapon(0);
    if (e.code === KEY.TWO && pressed) this._switchWeapon(1);
    if (e.code === KEY.THREE && pressed) this._switchWeapon(2);
    if (e.code === KEY.FOUR && pressed) this._switchWeapon(3);
  }

  giveWeapon(weaponDef) {
    const w = new Weapon(weaponDef, this.audio);
    if (this.scene) w.scene = this.scene;
    this.weapons.push(w);
    if (!this.activeWeapon) {
      this.activeWeapon = w;
      this.weaponIndex = this.weapons.length - 1;
      w.equip();
    }
    return w;
  }

  _switchWeapon(index) {
    if (this.dead || this.activeWeapon && this.activeWeapon.reloading) return;
    index = ((index % this.weapons.length) + this.weapons.length) % this.weapons.length;
    if (index === this.weaponIndex) return;
    if (this.activeWeapon) this.activeWeapon.unequip();
    this.weaponIndex = index;
    this.activeWeapon = this.weapons[index];
    this.activeWeapon.equip();
  }

  _reload() {
    if (!this.activeWeapon || this.dead || this.activeWeapon.reloading) return;
    this.activeWeapon.reload();
  }

  _attemptUse() {
    // Interact with world / objectives / vehicles / revive
    if (this.world.interact) {
      this.world.interact(this);
    }
  }

  _throwGrenade() {
    if (this.dead) return;
    const world = this.world;
    if (world.spawnGrenade) {
      world.spawnGrenade(this.camera.position ? null : this.position,
        this.camera.getForward());
    }
  }

  takeDamage(amount, source, hitPart = 'body') {
    if (this.dead || this.invulnerable > 0) return false;
    let dmg = amount;
    if (this.armor > 0) {
      const absorb = Math.min(dmg, this.armor * 0.6);
      this.armor -= absorb;
      dmg -= absorb;
    }
    // limb multipliers
    const mult = { head: 2.0, chest: 1.0, stomach: 1.0, limb: 0.8 }[hitPart] || 1.0;
    dmg *= mult;
    this.health = Math.max(0, this.health - dmg);
    this.invulnerable = 0.35;

    if (this.health <= 0) {
      this.die(source);
      return true;
    }
    return true;
  }

  die(source) {
    if (this.dead) return;
    this.dead = true;
    this.stats.deaths++;
    if (this.activeWeapon) this.activeWeapon.unequip();
    this.respawnTimer = this.respawnDelay;
    if (this.world.onPlayerDeath) this.world.onPlayerDeath(this, source);
  }

  respawn(position) {
    this.dead = false;
    this.health = this.maxHealth;
    this.armor = 0;
    this.invulnerable = 2.0;
    this.respawnTimer = 0;
    this.position.copy(position || new THREE.Vector3(0, 2, 0));
    this.velocity.set(0, 0, 0);
    this.camera.yaw = 0;
    this.camera.pitch = 0;
    this.camera.targetYaw = 0;
    this.camera.targetPitch = 0;
    if (this.activeWeapon) this.activeWeapon.equip();
  }

  update(dt, input) {
    if (this.dead) {
      this.respawnTimer -= dt;
      // keep camera looking slightly
      return;
    }

    this.invulnerable = Math.max(0, this.invulnerable - dt);

    // Movement (camera supplies view direction)
    this.movement.update(dt, input, this.camera);

    // Sync camera position to player eye
    this.camera.position = new THREE.Vector3(this.position.x, this.position.y + this.eyeHeight, this.position.z);

    // Weapon update
    if (this.activeWeapon) {
      this.activeWeapon.update(dt, this.camera, this.movement);
    }
  }

  // For renderer: returns camera object with position/quaternion/fov
  getCameraState() {
    return {
      position: this.camera.position,
      quaternion: this.camera.getViewQuaternion(),
      fov: this.camera.fov,
    };
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
  }
}
