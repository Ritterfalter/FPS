/**
 * AISystem.js - Manages the AI population, spawning, and team balance.
 */

import { AISoldier } from './AI.js';
import { Utils } from '../engine/Utils.js';

export class AISystem {
  constructor(world, audio, weaponDefs) {
    this.world = world;
    this.audio = audio;
    this.weaponDefs = weaponDefs;
    this.ai = [];
    this.nextId = 0;

    // Spawn settings
    this.spawnTimer = 0;
    this.spawnInterval = 6;
    this.maxEnemies = 14;
    this.maxFriendlies = 6;
    this.enemyCount = 0;
    this.friendlyCount = 0;
    this.wave = 1;
    this.difficulty = 1;
  }

  update(dt, player, time) {
    for (let i = this.ai.length - 1; i >= 0; i--) {
      const a = this.ai[i];
      if (a.dead) {
        // remove after a moment
        if (!a.removeTime) a.removeTime = 5;
        a.removeTime -= dt;
        if (a.removeTime <= 0) {
          a.dispose();
          const eIdx = this.world.entities.indexOf(a);
          if (eIdx >= 0) this.world.entities.splice(eIdx, 1);
          if (a.team === 'enemy') this.enemyCount--;
          else this.friendlyCount--;
          this.ai.splice(i, 1);
        }
        continue;
      }
      a.update(dt, player, this.ai, time);
    }

    // Spawn maintenance
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this._maintainPopulation(player);
      this.spawnTimer = this.spawnInterval;
    }
  }

  _maintainPopulation(player) {
    // Spawn enemies near player but out of sight
    if (this.enemyCount < this.maxEnemies) {
      const count = this.maxEnemies - this.enemyCount;
      for (let i = 0; i < count; i++) {
        this.spawnEnemy(player);
      }
    }
    if (this.friendlyCount < this.maxFriendlies) {
      this.spawnFriendly(player);
    }
  }

  spawnEnemy(player) {
    const pos = this._spawnPositionNear(player, 25, 70);
    if (!pos) return;
    const def = this.weaponDefs['ak'] || { damage: 22, rpm: 650, accuracy: 0.03, range: 150, kickPitch: 0.1, kickYaw: 0.06, fireInterval: 60/650 };
    const ai = new AISoldier('e' + this.nextId++, 'enemy', pos, this.world, this.audio, def);
    this.ai.push(ai);
    this.enemyCount++;
    this.world.entities.push(ai);
  }

  spawnFriendly(player) {
    const pos = this._spawnPositionNear(player, 10, 30);
    if (!pos) return;
    const def = this.weaponDefs['rifle'] || { damage: 28, rpm: 750, accuracy: 0.02, range: 160, kickPitch: 0.11, kickYaw: 0.05, fireInterval: 60/750 };
    const ai = new AISoldier('f' + this.nextId++, 'friendly', pos, this.world, this.audio, def);
    ai.followPlayer = true;
    this.ai.push(ai);
    this.friendlyCount++;
    this.world.entities.push(ai);
  }

  spawnAt(position, team, def) {
    const ai = new AISoldier((team === 'enemy' ? 'e' : 'f') + this.nextId++, team, position, this.world, this.audio, def);
    this.ai.push(ai);
    if (team === 'enemy') this.enemyCount++;
    else this.friendlyCount++;
    return ai;
  }

  _spawnPositionNear(player, minDist, maxDist) {
    const colliders = this.world.getColliders ? this.world.getColliders() : [];
    const attempts = 30;
    for (let i = 0; i < attempts; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = minDist + Math.random() * (maxDist - minDist);
      const x = player.position.x + Math.sin(angle) * dist;
      const z = player.position.z + Math.cos(angle) * dist;
      const y = 0.1;
      const pos = new THREE.Vector3(x, y, z);
      // check not colliding
      let ok = true;
      for (const c of colliders) {
        if (x >= c.min.x - 0.5 && x <= c.max.x + 0.5 &&
            z >= c.min.z - 0.5 && z <= c.max.z + 0.5 &&
            y < c.max.y && y + 1.7 > c.min.y) { ok = false; break; }
      }
      if (ok) return pos;
    }
    return null;
  }

  getAI() {
    return this.ai.filter(a => !a.dead);
  }

  getEnemies() {
    return this.ai.filter(a => !a.dead && a.team === 'enemy');
  }

  disposeAll() {
    this.ai.forEach(a => a.dispose());
    this.ai = [];
    this.enemyCount = 0;
    this.friendlyCount = 0;
  }
}
