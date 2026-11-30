/**
 * TeamDeathmatch.js - Fast infantry combat, score limit, respawn.
 */

import { GameMode } from './GameMode.js';

export class TeamDeathmatch extends GameMode {
  constructor(world, aiSystem, player) {
    super(world, aiSystem, player);
    this.name = 'Team Deathmatch';
    this.scoreLimit = 75;
    this.timeLimit = 10 * 60;
    this.respawnDelay = 3.0;
    this.killsA = 0;
    this.killsB = 0;
  }

  start() {
    super.start();
    this.killsA = 0;
    this.killsB = 0;
    this.scoreA = 0;
    this.scoreB = 0;
    this._emit('tdm_started', 'info');
  }

  sideFor(entity) {
    return entity && (entity.team || entity.side);
  }

  onPlayerKill(killer, victim) {
    if (!this.active) return;
    const side = this.sideFor(killer);
    if (side === 'A') { this.killsA++; this.scoreA++; }
    else if (side === 'B') { this.killsB++; this.scoreB++; }
    if (side) this._emit(`team_${side}_kill`, 'kill');
    this._checkWin();
  }

  onPlayerDeath(player, source) {
    if (!this.active) return;
    // award the killer if source is a player or AI
    if (source) {
      const side = this.sideFor(source);
      if (side === 'A') { this.killsA++; this.scoreA++; }
      else if (side === 'B') { this.killsB++; this.scoreB++; }
      if (side) this._emit(`team_${side}_kill`, 'kill');
      this._checkWin();
    }
    // respawn handled by Game after respawnDelay
  }

  onAIDeath(ai) {
    if (!this.active) return;
    const side = this.sideFor(ai);
    if (side === 'B') { this.killsA++; this.scoreA++; }   // enemy AI down
    else { this.killsB++; this.scoreB++; }                 // friendly AI down
    this._checkWin();
  }

  _checkWin() {
    if (this.killsA >= this.scoreLimit) { this.winner = 'A'; this.active = false; this._emit('team_a_wins', 'result'); }
    else if (this.killsB >= this.scoreLimit) { this.winner = 'B'; this.active = false; this._emit('team_b_wins', 'result'); }
  }

  getHUDInfo() {
    return {
      mode: 'Team Deathmatch',
      scoreA: this.scoreA,
      scoreB: this.scoreB,
      limit: this.scoreLimit,
      time: Math.max(0, Math.floor(this.timer)),
    };
  }
}
