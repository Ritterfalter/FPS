/**
 * GameMode.js - Base game mode with ticket/scoring, spawning, win conditions.
 */

import * as THREE from '../lib/three.module.js';

export class GameMode {
  constructor(world, aiSystem, player) {
    this.world = world;
    this.aiSystem = aiSystem;
    this.player = player;
    this.active = false;
    this.timeLimit = 0; // 0 = unlimited
    this.timer = 0;
    this.scoreA = 0;
    this.scoreB = 0;
    this.winner = null; // 'A', 'B', or null
    this.onEvent = null; // callback(message, type)
  }

  start() {
    this.active = true;
    this.winner = null;
    this.timer = this.timeLimit;
    this._emit('match_started', 'info');
  }

  stop() {
    this.active = false;
  }

  _emit(msg, type = 'info') {
    if (this.onEvent) this.onEvent(msg, type);
  }

  update(dt, player, aiSystem) {
    if (!this.active) return;
    if (this.timeLimit > 0) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.timer = 0;
        this._finish();
      }
    }
  }

  _finish() {
    this.active = false;
    if (this.scoreA > this.scoreB) this.winner = 'A';
    else if (this.scoreB > this.scoreA) this.winner = 'B';
    this._emit(this.winner ? `team_${this.winner}_wins` : 'draw', 'result');
  }

  addScore(team, amount) {
    if (team === 'A') this.scoreA += amount;
    else if (team === 'B') this.scoreB += amount;
    this._checkWin();
  }

  _checkWin() {
    // override
  }

  getSpawnPoint(team) {
    const pts = team === 'A' ? this.world.spawnPoints.teamA : this.world.spawnPoints.teamB;
    if (pts && pts.length) return pts[Math.floor(Math.random() * pts.length)].clone();
    return this.world.spawnPoints.center ? this.world.spawnPoints.center.clone() : new THREE.Vector3(0, 2, 0);
  }

  onPlayerDeath(player, source) {
    // override
  }

  onAIDeath(ai) {
    // override
  }

  onPlayerKill(killer, victim) {
    // override
  }

  // UI text
  getHUDInfo() {
    return {};
  }
}
