/**
 * Game.js - Core game engine: orchestration, game loop, state, input->action,
 * rendering, spawning, and mode switching.
 */

import * as THREE from '../lib/three.module.js';
import { Renderer } from './Renderer.js';
import { Input, KEY } from './Input.js';
import { Audio } from './Audio.js';
import { Player } from '../player/Player.js';
import { World } from '../systems/World.js';
import { AISystem } from '../ai/AISystem.js';
import { MapBuilder } from '../maps/MapBuilder.js';
import { UI } from '../ui/UI.js';
import { Conquest } from '../systems/Conquest.js';
import { TeamDeathmatch } from '../systems/TeamDeathmatch.js';
import { SaveSystem, Progression } from '../systems/Progression.js';
import { WEAPONS, DEFAULT_LOADOUT } from '../weapons/WeaponTypes.js';

const GAME_STATE = {
  MENU: 'menu',
  PLAYING: 'playing',
  DEAD: 'dead',
  PAUSED: 'paused',
  LOADING: 'loading',
};

export class Game {
  constructor(canvasId = 'game-canvas') {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) {
      const c = document.createElement('canvas');
      c.id = 'game-canvas';
      document.body.appendChild(c);
      this.canvas = c;
    }

    this.renderer = new Renderer(this.canvas);
    this.input = new Input(this.canvas);
    this.audio = new Audio();
    this.world = new World(this.renderer.scene, this.audio);
    this.ui = new UI(this);
    this.save = new SaveSystem();
    this.progression = new Progression(this.save);

    this.mapBuilder = new MapBuilder();
    this.aiSystem = null;
    this.player = null;
    this.gameMode = null;

    this.state = GAME_STATE.MENU;
    this.paused = false;
    this.lastTime = performance.now();

    this.frames = 0;
    this.fps = 0;
    this.fpsTime = 0;
    this.perfEl = null;

    this.mouseDown = false;
    this.aiming = false;

    this._onResize = () => this.renderer.onResize();
    window.addEventListener('resize', this._onResize);

    // Canvas click → focus + pointer lock (essential on Mac / file://)
    this._onCanvasClick = () => {
      this.canvas.focus();
      this.input.requestPointerLock();
    };
    this.canvas.addEventListener('click', this._onCanvasClick);
    this.canvas.tabIndex = 0;
    this.canvas.style.outline = 'none';

    // Hide focus overlay when pointer lock is acquired
    this._onPointerLockChange = () => {
      if (document.pointerLockElement === this.canvas) {
        this.ui.showFocusOverlay(false);
      }
    };
    document.addEventListener('pointerlockchange', this._onPointerLockChange);

    this.audio.init();
    this.save.init().then(() => this._initGame());
  }

  async _initGame() {
    this._createPerfDisplay();
    this._startLoop();
  }

  _createPerfDisplay() {
    this.perfEl = document.createElement('div');
    this.perfEl.style.position = 'absolute';
    this.perfEl.style.top = '10px';
    this.perfEl.style.left = '10px';
    this.perfEl.style.color = '#0f0';
    this.perfEl.style.fontFamily = 'monospace';
    this.perfEl.style.fontSize = '12px';
    this.perfEl.style.background = 'rgba(0,0,0,0.5)';
    this.perfEl.style.padding = '4px 8px';
    this.perfEl.style.borderRadius = '3px';
    this.perfEl.style.zIndex = '50';
    this.perfEl.style.pointerEvents = 'none';
    this.renderer.canvas.parentNode.appendChild(this.perfEl);
  }

  /* ---------- Mode / Map loading ---------- */

  startMode(modeKey) {
    if (this.state === 'loading') return;
    this.state = GAME_STATE.LOADING;
    this.ui.showMenu(false);

    const mb = new MapBuilder();
    let mapData;
    if (modeKey === 'tdm') mapData = mb.buildTDMMap();
    else if (modeKey === 'training') mapData = mb.buildTrainingMap();
    else mapData = mb.buildUrbanMap();

    this.world.load(mapData);

    const spawn = this._pickSpawn('A', mapData);
    spawn.y = 32; // start above the map, fall onto the ground
    this.player = new Player(this.world, this.audio);
    this.player.scene = this.renderer.scene;

    const loadout = this.save.getLoadout() || DEFAULT_LOADOUT;
    loadout.forEach((id) => {
      const def = WEAPONS[id];
      if (def) {
        const w = this.player.giveWeapon(def);
        w.scene = this.renderer.scene;
      }
    });
    if (!this.player.activeWeapon) {
      DEFAULT_LOADOUT.forEach((id) => {
        const def = WEAPONS[id];
        if (def) this.player.giveWeapon(def);
      });
    }

    this.player.position.copy(spawn);
    this.player.movement.position.copy(spawn);
    this.player.camera.position.set(spawn.x, spawn.y + 1.65, spawn.z);
    this.player.respawn(spawn);

    // Attach viewmodel weapon to the Three.js camera so it stays in view
    if (this.player.activeWeapon) {
      this.renderer.camera.add(this.player.activeWeapon.model);
    }

    this.aiSystem = new AISystem(this.world, this.audio, WEAPONS);
    this.world.entities.push(this.player);

    if (modeKey === 'tdm') {
      this.gameMode = new TeamDeathmatch(this.world, this.aiSystem, this.player);
    } else if (modeKey === 'training') {
      this.gameMode = null;
      this.aiSystem.ai = [];
      this.aiSystem.enemyCount = 0;
    } else {
      this.gameMode = new Conquest(this.world, this.aiSystem, this.player);
    }

    this.player.team = 'A';

    if (this.aiSystem && this.gameMode) {
      for (let i = 0; i < 8; i++) this.aiSystem.spawnEnemy(this.player);
      for (let i = 0; i < 4; i++) this.aiSystem.spawnFriendly(this.player);
    }

    if (this.gameMode) {
      this.gameMode.onEvent = (msg, type) => this._onGameEvent(msg, type);
      this.gameMode.start();
    }

    this.state = GAME_STATE.PLAYING;
    this.paused = false;
    this.input.requestPointerLock();
    try { this.audio.resume(); } catch (e) { /* resumed on focus click */ }
    this.ui.showDeathScreen(false);
    this._startFocusOverlay();
    const goal = modeKey === 'conquest' ? 'Secure the city center' : modeKey === 'tdm' ? 'Eliminate the enemy team' : 'Training Ground';
    this.ui.setObjectiveText(goal);
  }

  _pickSpawn(team, mapData) {
    const pts = team === 'A' ? mapData.spawnPoints.teamA : mapData.spawnPoints.teamB;
    if (pts && pts.length) return pts[Math.floor(Math.random() * pts.length)].clone();
    return mapData.spawnPoints.center ? mapData.spawnPoints.center.clone() : new THREE.Vector3(0, 2, 0);
  }

  _respawnPlayer() {
    if (!this.player || !this.player.dead) return;
    const team = this.player.team || 'A';
    const spawn = this._pickSpawn(team, { spawnPoints: this.world.spawnPoints });
    this.player.respawn(spawn);
    if (!this.world.entities.includes(this.player)) this.world.entities.push(this.player);
    this.input.requestPointerLock();
    this.ui.showDeathScreen(false);
    this.state = GAME_STATE.PLAYING;
    this.ui.setObjectiveText('Back in the fight');
  }

  _onGameEvent(msg, type) {
    if (type === 'result') {
      this.state = GAME_STATE.MENU;
      this.paused = true;
      this.input.exitPointerLock();
      this.ui.showMenu(true);
      this.ui.setObjectiveText(msg.replace(/_/g, ' ').toUpperCase());
    } else if (type === 'info') {
      this.ui.setObjectiveText(msg.replace(/_/g, ' ').toUpperCase());
    }
  }

  _onFocusRequested() {
    // Hide focus overlay once the user has clicked to focus
    this.ui.showFocusOverlay(false);
    this._dismissFocusOverlay();
    // Re-request pointer lock (may now work after user gesture)
    this.input.requestPointerLock();
  }

  _startFocusOverlay() {
    // Simple, reliable click-to-start overlay independent of the UI system
    if (this._focusOverlayEl) return;
    const el = document.createElement('div');
    el.id = 'start-overlay';
    el.style.cssText = `
      position:fixed; top:0; left:0; width:100%; height:100%;
      background: rgba(8,12,20,0.9); z-index: 10000;
      display:flex; flex-direction:column; align-items:center; justify-content:center;
      color:#e8e8e8; font-family:'Rajdhani','Segoe UI',sans-serif;
      text-transform:uppercase; cursor:pointer; pointer-events:auto;
    `;
    el.innerHTML = `
      <div style="font-size:48px;font-weight:900;color:#ffcc00;margin-bottom:16px;text-shadow:0 0 40px rgba(255,204,0,0.4);">ULTIMATE FPS</div>
      <div style="font-size:16px;color:#aaa;margin-bottom:32px;">Click to capture mouse and start</div>
      <button id="start-btn" style="padding:14px 36px;font-size:18px;font-weight:800;letter-spacing:2px;background:rgba(40,50,70,0.85);color:#e8e8e8;border:1px solid #ffcc00;border-radius:4px;cursor:pointer;">CLICK TO START</button>
      <div style="margin-top:30px;font-size:12px;color:#666;letter-spacing:1px;">WASD = Move  ·  Mouse = Look  ·  LMB = Fire  ·  R = Reload</div>
    `;
    const btn = el.querySelector('#start-btn');
    const start = (e) => {
      if (e) e.stopPropagation();
      this.canvas.focus();
      this.input.requestPointerLock();
      try { this.audio.resume(); } catch (_) {}
      this._dismissFocusOverlay();
      // Auto-start Conquest mode
      this.startMode('conquest');
    };
    btn.addEventListener('click', start);
    el.addEventListener('click', start);
    document.body.appendChild(el);
    this._focusOverlayEl = el;
  }

  _dismissFocusOverlay() {
    if (this._focusOverlayEl) {
      this._focusOverlayEl.remove();
      this._focusOverlayEl = null;
    }
    this.ui.showFocusOverlay(false);
  }

  /* ---------- input ---------- */

  _handleInput(dt) {
    const { input, player } = this;
    if (!player || player.dead) return;

    const wantAim = input.isPressed(KEY.MOUSE2);
    if (wantAim !== this.aiming) {
      this.aiming = wantAim;
      player.activeWeapon.setAiming(wantAim);
    }

    const mouse = input.takeDelta();
    const sens = this.save.getSetting('sensitivity') || 1.0;
    player.camera.setLooking(mouse.dx * sens * 0.5, mouse.dy * sens * 0.5);

    const shooting = input.isPressed(KEY.MOUSE1);
    if (shooting && !this.mouseDown) {
      this._fireWeapon();
    }
    this.mouseDown = shooting;

    if (shooting && player.activeWeapon && player.activeWeapon.def.fireMode === 'auto') {
      const now = performance.now() / 1000;
      if (now >= player.activeWeapon.nextFireTime && player.activeWeapon.mag > 0) {
        this._fireWeapon();
      }
    }
  }

  _fireWeapon() {
    const player = this.player;
    const w = player.activeWeapon;
    if (!w || player.dead || this.paused) return;
    const now = performance.now() / 1000;

    const cam = player.camera;
    const forward = cam.getForward();

    if (w.melee) {
      w.fire(now, cam, this.world);
      return;
    }
    if (w.mag <= 0) {
      if (w.reserve > 0) w.reload();
      else if (this.audio) this.audio.play('shot_pistol', { volume: 0.15 });
      return;
    }
    w.fire(now, cam, this.world);

    this.save.incStat('shots');

    // tracer visual (mesh)
    this._spawnTracer(w.muzzleWorld.clone(), forward.clone());
  }

  _spawnTracer(pos, dir) {
    const geom = new THREE.BoxGeometry(0.015, 0.015, 0.55);
    const mat = new THREE.MeshBasicMaterial({ color: 0x00ff44 });
    const m = new THREE.Mesh(geom, mat);
    m.position.copy(pos);
    m.lookAt(pos.clone().add(dir));
    m.rotateX(Math.PI / 2);
    this.renderer.scene.add(m);
    this.world.tracers.push({ mesh: m, dir, pos: pos.clone(), life: 0.05, speed: 1200 });
  }

  /* ---------- main loop ---------- */

  _startLoop() {
    const loop = (now) => {
      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;
      this._update(dt);
      this._render();
      this.frames++;
      this.fpsTime += dt;
      if (this.fpsTime >= 0.5) {
        this.fps = Math.round(this.frames / this.fpsTime);
        this.frames = 0;
        this.fpsTime = 0;
        this._updatePerf();
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  _update(dt) {
    if (this.paused || this.state === GAME_STATE.MENU) {
      this.input.takeDelta();
      return;
    }

    const cam = this.renderer.camera;
    this.audio.updateListener(cam.position, cam.quaternion);

    if (this.player && this.state === GAME_STATE.PLAYING) {
      this._handleInput(dt);
      this.player.update(dt, this.input);
      const cs = this.player.getCameraState();
      cam.position.copy(cs.position);
      cam.quaternion.copy(cs.quaternion);
      cam.fov = cs.fov;
      cam.updateProjectionMatrix();
    }

    this.world.updateGrenades(dt, this.world.entities, this.player);
    this.world.updateDebris(dt);
    this.world.updateTracers(dt);

    if (this.aiSystem && this.state === GAME_STATE.PLAYING) {
      this.aiSystem.update(dt, this.player, performance.now() / 1000);
    }

    if (this.gameMode && this.gameMode.capturePoints) {
      const players = [{ position: this.player.position, team: this.player.team, dead: this.player.dead }];
      this.world.updateCaptureZones(dt, players, this.aiSystem.getAI());
    }

    if (this.gameMode) {
      this.gameMode.update(dt, this.player, this.aiSystem);
    }

    if (this.player && this.player.dead && this.player.respawnTimer <= 0 && this.state === GAME_STATE.PLAYING) {
      this._respawnPlayer();
    }

    this.ui.update(dt, this.player, this.gameMode, this.mouseDown);
  }

  _updatePerf() {
    if (!this.perfEl) return;
    const aiCount = this.aiSystem ? this.aiSystem.getAI().length : 0;
    this.perfEl.textContent = `FPS: ${this.fps}  AI: ${aiCount}`;
    this.perfEl.style.color = this.fps < 35 ? '#f00' : '#0f0';
  }

  _render() {
    this.renderer.render();
  }

  destroy() {
    window.removeEventListener('resize', this._onResize);
    this.canvas.removeEventListener('click', this._onCanvasClick);
    document.removeEventListener('pointerlockchange', this._onPointerLockChange);
    this.input.destroy();
    this.player && this.player.destroy();
    this.audio.destroy();
    this.renderer.dispose();
    this.ui.destroy();
  }
}
