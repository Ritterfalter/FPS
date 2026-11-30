/**
 * Conquest.js - Ticket-based large-scale conquest mode with capture points.
 */

import { GameMode } from './GameMode.js';

export class Conquest extends GameMode {
  constructor(world, aiSystem, player) {
    super(world, aiSystem, player);
    this.name = 'Conquest';
    this.ticketsA = 300;
    this.ticketsB = 300;
    this.initialTickets = 300;
    this.ticketDrainRate = 0.6; // tickets per second when losing majority
    this.ticketDrainPerDeath = 5;
    this.timeLimit = 15 * 60; // 15 min
    this.capturePoints = []; // refs to world.captureZones
    this.control = { A: 0, B: 0 }; // count of points held
  }

  start() {
    super.start();
    this.ticketsA = this.initialTickets;
    this.ticketsB = this.initialTickets;
    this.control = { A: 0, B: 0 };
    this.capturePoints = this.world.captureZones.slice();
    // reset zones
    this.capturePoints.forEach(z => { z.team = 'neutral'; z.progress = 0; });
    this._emit('conquest_started', 'info');
  }

  update(dt, player, aiSystem) {
    super.update(dt, player, aiSystem);
    if (!this.active) return;

    // count control
    let cA = 0, cB = 0;
    for (const z of this.capturePoints) {
      if (z.team === 'A') cA++;
      else if (z.team === 'B') cB++;
    }
    this.control.A = cA;
    this.control.B = cB;

    // Ticket drain: team holding fewer points bleeds tickets
    const diff = cA - cB;
    if (diff > 0) {
      // B bleeds
      this.ticketsB = Math.max(0, this.ticketsB - this.ticketDrainRate * diff * dt);
      if (this.ticketsB <= 0) { this.winner = 'A'; this.active = false; this._emit('team_a_wins', 'result'); }
    } else if (diff < 0) {
      this.ticketsA = Math.max(0, this.ticketsA - this.ticketDrainRate * Math.abs(diff) * dt);
      if (this.ticketsA <= 0) { this.winner = 'B'; this.active = false; this._emit('team_b_wins', 'result'); }
    }

    // Capture rewards: award score when a zone flips to your team
    // (handled via progress change tracked outside; here just scoring for kills)

    if (this.timer > 0) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.timer = 0;
        this._finishTime();
      }
    }
  }

  _finishTime() {
    this.active = false;
    if (this.ticketsA > this.ticketsB) this.winner = 'A';
    else if (this.ticketsB > this.ticketsA) this.winner = 'B';
    this._emit(this.winner ? `team_${this.winner}_wins` : 'draw', 'result');
  }

  onPlayerDeath(player, source) {
    if (!this.active) return;
    const penalty = this.ticketDrainPerDeath;
    if (player.team === 'A') {
      this.ticketsA = Math.max(0, this.ticketsA - penalty);
      this.scoreB += 100;
    } else if (player.team === 'B') {
      this.ticketsB = Math.max(0, this.ticketsB - penalty);
      this.scoreA += 100;
    }
    this._checkTicketWin();
  }

  onAIDeath(ai) {
    if (!this.active) return;
    const side = ai.side || ai.team;
    if (side === 'B') {
      // enemy AI died -> team B loses tickets, team A scores
      this.ticketsB = Math.max(0, this.ticketsB - 2);
      this.scoreA += 5;
    } else {
      this.ticketsA = Math.max(0, this.ticketsA - 2);
      this.scoreB += 5;
    }
    this._checkTicketWin();
  }

  onPlayerKill(killer, victim) {
    if (!this.active) return;
    if (killer.team === 'A') this.scoreA += 100;
    else if (killer.team === 'B') this.scoreB += 100;
  }

  _checkTicketWin() {
    if (this.ticketsA <= 0) { this.winner = 'B'; this.active = false; this._emit('team_b_wins', 'result'); }
    else if (this.ticketsB <= 0) { this.winner = 'A'; this.active = false; this._emit('team_a_wins', 'result'); }
  }

  getHUDInfo() {
    return {
      mode: 'Conquest',
      ticketsA: Math.floor(this.ticketsA),
      ticketsB: Math.floor(this.ticketsB),
      controlA: this.control.A,
      controlB: this.control.B,
      totalPoints: this.capturePoints.length,
      time: Math.max(0, Math.floor(this.timer)),
    };
  }
}
