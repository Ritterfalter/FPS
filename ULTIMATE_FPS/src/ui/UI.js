/**
 * UI.js - Premium military-themed HUD, main menu, and on-screen displays.
 * DOM overlay on top of the WebGL canvas.
 */

import * as THREE from '../lib/three.module.js';
import { WEAPONS, DEFAULT_LOADOUT } from '../weapons/WeaponTypes.js';

export class UI {
  constructor(game) {
    this.game = game;
    this.container = null;
    this.elements = {};
    this.visible = true;
    this.menuOpen = false;
    this.currentMenu = 'main'; // main, loadout, classes, vehicles, progression, statistics, settings, training, modes

    this.killFeed = [];
    this.objectiveNotifications = [];
    this.hitMarker = 0;

    this._createStyles();
    this._buildHUD();
    this._buildMenu();
    this._bindEvents();

    this.showMenu(true);
  }

  _createStyles() {
    const style = document.createElement('style');
    style.textContent = `
      * { box-sizing: border-box; }
      body { margin:0; overflow:hidden; background:#000; font-family: 'Segoe UI', 'Roboto', 'Helvetica Neue', Arial, sans-serif; }
      #game-canvas { position:absolute; top:0; left:0; width:100%; height:100%; display:block; z-index:1; }
      #ui-layer { position:absolute; top:0; left:0; width:100%; height:100%; z-index:10; font-family: 'Rajdhani', 'Segoe UI', sans-serif; }
      /* individual HUD elements set pointer-events:none below; menu must remain clickable */
      #main-menu { pointer-events: auto; z-index: 9999; }
      #main-menu button, #main-menu input { pointer-events: auto; }

      /* HUD crosshair - see detailed .crosshair rules below */
      #crosshair { position:fixed; top:50%; left:50%; width:0; height:0; pointer-events:none; z-index:9999; transform:translate(-50%, -50%); }

      /* Hit marker */
      #hitmarker { position:absolute; top:50%; left:50%; width:30px; height:30px; transform:translate(-50%,-50%) scale(0); pointer-events:none; z-index:22; opacity:0; }
      #hitmarker::before, #hitmarker::after { content:''; position:absolute; background:#f00; width:22px; height:2px; top:14px; left:4px; opacity:0; }
      #hitmarker::after { transform:rotate(90deg); }

      /* Crosshair */
      #crosshair {
        position: fixed;
        left: 50%;
        top: 50%;
        width: 0;
        height: 0;
        pointer-events: none;
        z-index: 9999;
        --gap: 7px;
        --length: 9px;
        --thickness: 2px;
        color: rgba(235, 239, 229, 0.9);
        transform: translate(-50%, -50%);
      }
      .crosshair-line {
        position: absolute;
        background: currentColor;
        box-shadow: 0 1px 2px rgba(0,0,0,0.5);
        transition: transform 100ms ease, opacity 100ms ease;
      }
      .crosshair-line.top, .crosshair-line.bottom {
        width: var(--thickness);
        height: var(--length);
        left: calc(var(--thickness) / -2);
      }
      .crosshair-line.top { bottom: var(--gap); }
      .crosshair-line.bottom { top: var(--gap); }
      .crosshair-line.left, .crosshair-line.right {
        width: var(--length);
        height: var(--thickness);
        top: calc(var(--thickness) / -2);
      }
      .crosshair-line.left { right: var(--gap); }
      .crosshair-line.right { left: var(--gap); }
      .crosshair-dot {
        position: absolute;
        width: 2px;
        height: 2px;
        background: currentColor;
        left: -1px;
        top: -1px;
      }
      /* Sprinting */
      #crosshair.sprinting { --gap: 13px; opacity: 0.7; }
      /* Movement */
      #crosshair.moving { --gap: 10px; }
      /* Shooting feedback */
      #crosshair.shooting { --gap: 14px; }
      /* ADS */
      #crosshair.ads { opacity: 0; }
      /* Hit confirmation */
      #crosshair.hit { color: #D8E0CC; }

      /* Ammo */
      #ammo { position:absolute; bottom:60px; right:40px; text-align:right; z-index:20; pointer-events:none; color:#E1E5DA; font-family: Arial, sans-serif; }
      #ammo .reserve { font-size:18px; opacity:0.7; font-weight:600; margin-top:2px; }
      #ammo-label { font-size:10px; font-weight:700; letter-spacing:1.5px; text-transform:uppercase; color:#888; margin-bottom:6px; }
      .ammo-bar { display:flex; gap:2px; margin-top:6px; }
      .ammo-segment { width:6px; height:14px; background:rgba(220,225,215,0.17); border-radius:1px; }
      .ammo-segment.active { background:#C8D1BC; box-shadow:0 0 6px rgba(200,209,188,0.6); }
      .ammo-segment.empty { background:rgba(220,225,215,0.08); }

      /* Weapon name */
      #weapon-name { position:absolute; bottom:150px; right:40px; z-index:20; color:#cfcfcf; font-size:16px; letter-spacing:4px; text-transform:uppercase; text-shadow:0 2px 6px #000; opacity:0.85; }

      /* Health HUD */
      .health-hud {
        position: absolute;
        bottom: 38px;
        left: 38px;
        width: 220px;
        padding: 8px 12px;
        background: rgba(15, 19, 17, 0.38);
        border-left: 2px solid rgba(205, 215, 198, 0.85);
        color: #E1E5DA;
        font-family: Arial, sans-serif;
        backdrop-filter: blur(3px);
        pointer-events: auto;
      }
      /* Header */
      .health-header {
        display: flex;
        align-items: center;
        gap: 9px;
      }
      .health-icon {
        font-size: 19px;
        color: #D4DBCB;
        font-weight: bold;
      }
      .health-info {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .health-title {
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 1.5px;
      }
      .health-subtitle {
        font-size: 8px;
        color: rgba(220,225,215,0.55);
        letter-spacing: 1px;
      }
      /* Health */
      .health-value {
        display: flex;
        align-items: baseline;
        gap: 5px;
        margin-top: 9px;
      }
      #health-number {
        font-size: 27px;
        font-weight: 600;
        letter-spacing: -1px;
      }
      .health-max {
        font-size: 10px;
        color: rgba(220,225,215,0.55);
      }
      /* Bar */
      .health-bar {
        height: 4px;
        margin-top: 7px;
        background: rgba(220,225,215,0.17);
        overflow: hidden;
      }
      .health-fill {
        height: 100%;
        width: 100%;
        background: #C8D1BC;
        transition: width 250ms ease;
      }
      /* Footer */
      .health-footer {
        display: flex;
        justify-content: space-between;
        margin-top: 7px;
        font-size: 8px;
        letter-spacing: 0.8px;
        color: rgba(220,225,215,0.55);
      }

      /* Compass */
      #compass { position:absolute; top:12px; left:50%; transform:translateX(-50%); width:300px; height:20px; border-top:2px solid #fff; z-index:20; pointer-events:none; }
      #compass-ticks { position:absolute; top:-6px; left:0; width:100%; height:24px; display:flex; justify-content:space-between; font-size:10px; color:#fff; opacity:0.7; letter-spacing:1px; text-transform:uppercase; }
      #compass-ticks span { position:relative; }

      /* Minimap */
      #minimap { position:absolute; top:10px; right:10px; width:160px; height:160px; border:2px solid #0a0a0a; background:rgba(10,10,10,0.75); z-index:20; overflow:hidden; box-shadow:0 0 20px rgba(0,0,0,0.8); }
      #minimap canvas { width:100%; height:100%; display:block; }
      #minimap-label { position:absolute; top:2px; left:6px; font-size:10px; letter-spacing:1px; color:#888; text-transform:uppercase; z-index:21; pointer-events:none; }

      /* Capture indicators */
      #capture-panel { position:absolute; top:10px; left:50%; transform:translateX(-50%); display:flex; gap:10px; z-index:20; pointer-events:none; }
      .cp { width:150px; height:34px; background:rgba(0,0,0,0.6); border:1px solid #444; border-top:3px solid #888; border-radius:3px; position:relative; overflow:hidden; }
      .cp .cp-name { position:absolute; top:1px; left:6px; font-size:11px; color:#ccc; text-transform:uppercase; letter-spacing:1px; }
      .cp .cp-bar { position:absolute; bottom:0; left:0; right:0; height:4px; background:#222; }
      .cp .cp-fill { height:100%; width:0%; transition:width 0.2s; }
      .cp.teamA .cp-fill { background:#4a90e2; border-top-color:#4a90e2; }
      .cp.teamB .cp-fill { background:#d0021b; border-top-color:#d0021b; }
      .cp.neutral .cp-fill { background:#ffcc00; border-top-color:#ffcc00; }

      /* Objective notification */
      #objective-notif { position:absolute; top:140px; left:50%; transform:translateX(-50%); background:rgba(0,0,0,0.75); border:1px solid #0f0; color:#0f0; padding:8px 16px; font-size:15px; letter-spacing:2px; text-transform:uppercase; z-index:25; opacity:0; transition:opacity 0.2s; border-radius:3px; pointer-events:none; font-weight:700; box-shadow:0 0 15px rgba(0,255,0,0.2); }
      #objective-notif.active { opacity:1; }

      /* Kill feed */
      #killfeed { position:absolute; bottom:40px; left:10px; width:340px; z-index:20; pointer-events:none; display:flex; flex-direction:column-reverse; gap:4px; }
      .kill-entry { background:rgba(0,0,0,0.6); border-left:3px solid #0f0; padding:4px 8px; font-size:13px; color:#fff; font-weight:600; text-transform:uppercase; letter-spacing:0.5px; animation: slideIn 0.2s ease; }
      .kill-entry .killer { color:#4a90e2; }
      .kill-entry .victim { color:#d0021b; }
      .kill-entry .weapon { color:#aaa; font-size:11px; margin-left:4px; opacity:0.8; }
      @keyframes slideIn { from { transform:translateX(-20px); opacity:0; } to { transform:translateX(0); opacity:1; } }

      /* Squad */
      .squad-hud {
        position: absolute;
        top: 35%;
        left: 30px;
        width: 215px;
        padding: 10px 12px;
        background: rgba(15, 19, 17, 0.34);
        border-left: 2px solid rgba(205, 215, 198, 0.8);
        color: #E1E5DA;
        font-family: Arial, sans-serif;
        backdrop-filter: blur(3px);
        pointer-events: auto;
      }
      .squad-header {
        display: flex;
        justify-content: space-between;
        padding-bottom: 10px;
        margin-bottom: 5px;
        border-bottom: 1px solid rgba(220,225,215,0.15);
        font-size: 9px;
        font-weight: bold;
        letter-spacing: 1.2px;
      }
      .squad-header span:last-child {
        color: rgba(220,225,215,0.5);
      }
      .squad-member {
        display: flex;
        align-items: center;
        gap: 9px;
        padding: 7px 0;
      }
      .squad-avatar {
        width: 29px;
        height: 29px;
        display: grid;
        place-items: center;
        background: rgba(220,225,215,0.12);
        font-size: 11px;
        font-weight: bold;
      }
      .squad-details {
        flex: 1;
        min-width: 0;
      }
      .squad-name-row {
        display: flex;
        justify-content: space-between;
        gap: 4px;
      }
      .squad-name {
        font-size: 9px;
        font-weight: bold;
        letter-spacing: 0.8px;
      }
      .squad-state {
        font-size: 8px;
        color: #AEBBAA;
      }
      .squad-state.downed {
        color: #D18A72;
      }
      .squad-health {
        height: 3px;
        margin-top: 5px;
        background: rgba(220,225,215,0.16);
      }
      .squad-health-fill {
        height: 100%;
        background: #C8D1BC;
        transition: width 250ms ease;
      }
      .squad-member.downed .squad-health-fill {
        background: #BD715F;
      }
      .squad-percent {
        font-size: 9px;
        color: rgba(220,225,215,0.65);
        width: 27px;
        text-align: right;
      }
      .squad-footer {
        display: flex;
        justify-content: space-between;
        border-top: 1px solid rgba(220,225,215,0.15);
        padding-top: 9px;
        margin-top: 5px;
        font-size: 8px;
        letter-spacing: 0.7px;
        color: rgba(220,225,215,0.55);
      }

      /* Spectator / death */
      #death-screen { position:absolute; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.7); z-index:40; display:none; flex-direction:column; align-items:center; justify-content:center; color:#fff; pointer-events:auto; text-align:center; font-size:24px; letter-spacing:3px; text-transform:uppercase; }
      #death-screen h2 { color:#d0021b; font-size:40px; margin-bottom:8px; }
      #death-screen .respawn { margin-top:20px; font-size:16px; color:#aaa; }

      /* Hit damage indicator */
      #damage-indicator { position:absolute; top:50%; left:50%; width:100px; height:100px; transform:translate(-50%,-50%); z-index:18; pointer-events:none; opacity:0; }
      #damage-indicator .wedge { position:absolute; width:0; height:0; border-style: solid; opacity:0.5; }

      /* Focus overlay */
      #focus-overlay {
        position: absolute;
        top: 0; left: 0; width: 100%; height: 100%;
        background: rgba(8, 12, 20, 0.85);
        z-index: 200;
        display: none;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        color: #e8e8e8;
        font-family: 'Rajdhani','Segoe UI',sans-serif;
        text-transform: uppercase;
        letter-spacing: 3px;
        cursor: pointer;
        pointer-events: auto;
      }
      #focus-overlay.visible { display: flex; }
      #focus-overlay h1 {
        font-size: 42px; font-weight: 900; color: #ffcc00;
        margin: 0 0 12px 0; text-shadow: 0 0 30px rgba(255,204,0,0.3);
      }
      #focus-overlay p {
        font-size: 16px; color: #aaa; margin: 0 0 24px 0;
      }
      #focus-btn {
        padding: 14px 32px; font-size: 18px; font-weight: 800;
        letter-spacing: 2px; background: rgba(40,50,70,0.8);
        color: #e8e8e8; border: 1px solid #ffcc00;
        border-top: 1px solid #5a6a8a; border-radius: 4px;
        cursor: pointer;
      }
      #focus-btn:hover { background: rgba(60,75,105,0.95); border-color: #fff; }
      #focus-hint {
        margin-top: 30px; font-size: 12px; color: #666; letter-spacing: 1px;
      }
    `;
    document.head.appendChild(style);
  }

  _buildHUD() {
    this.container = document.createElement('div');
    this.container.id = 'ui-layer';
    document.body.appendChild(this.container);

    // focus overlay (appears when game needs focus / pointer lock)
    this.elements.focusOverlay = document.createElement('div');
    this.elements.focusOverlay.id = 'focus-overlay';
    this.elements.focusOverlay.innerHTML = `
      <h1>FOCUS GAME</h1>
      <p>Click to capture mouse and enable controls</p>
      <button id="focus-btn">CLICK TO START</button>
      <div id="focus-hint">WASD = Move  ·  Mouse = Look  ·  LMB = Fire  ·  R = Reload</div>
    `;
    this.container.appendChild(this.elements.focusOverlay);
    this.elements.focusBtn = this.elements.focusOverlay.querySelector('#focus-btn');
    this.elements.focusBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this._requestFocus();
    });
    this.elements.focusOverlay.addEventListener('click', () => this._requestFocus());

    // crosshair
    this.elements.crosshair = document.createElement('div');
    this.elements.crosshair.id = 'crosshair';
    this.elements.crosshair.innerHTML = `
      <div class="crosshair-line top"></div>
      <div class="crosshair-line bottom"></div>
      <div class="crosshair-line left"></div>
      <div class="crosshair-line right"></div>
      <div class="crosshair-dot"></div>
    `;
    this.container.appendChild(this.elements.crosshair);

    // hitmarker
    this.elements.hitmarker = document.createElement('div');
    this.elements.hitmarker.id = 'hitmarker';
    this.container.appendChild(this.elements.hitmarker);

    // ammo
    this.elements.ammo = document.createElement('div');
    this.elements.ammo.id = 'ammo';
    this.elements.ammo.innerHTML = `
      <div id="ammo-label">AMMO</div>
      <div id="ammo-current" style="font-size:27px; font-weight:600; letter-spacing:-1px;">30</div>
      <div id="ammo-reserve" style="font-size:18px; opacity:0.7; font-weight:600; margin-top:2px;">120</div>
      <div id="ammo-total" style="font-size:10px; color:rgba(220,225,215,0.55); letter-spacing:1px; margin-top:2px;">150 ROUNDS</div>
      <div class="ammo-bar" id="ammo-bar"></div>
    `;
    this.container.appendChild(this.elements.ammo);

    this.elements.weaponName = document.createElement('div');
    this.elements.weaponName.id = 'weapon-name';
    this.elements.weaponName.textContent = 'M4A1 CARBINE';
    this.container.appendChild(this.elements.weaponName);

    // health HUD
    this.elements.healthHud = document.createElement('div');
    this.elements.healthHud.id = 'health-hud';
    this.elements.healthHud.className = 'health-hud';
    this.elements.healthHud.innerHTML = `
      <div class="health-header">
        <div class="health-icon">&#10084;</div>
        <div class="health-info">
          <div class="health-title">VITALS</div>
          <div class="health-subtitle">BODY CONDITION</div>
        </div>
      </div>
      <div class="health-value">
        <div id="health-number">100</div>
        <div class="health-max">/ 100</div>
      </div>
      <div class="health-bar">
        <div class="health-fill" id="health-fill"></div>
      </div>
      <div class="health-footer">
        <div id="health-status">NOMINAL</div>
        <div id="armor-value">ARM 0</div>
      </div>
    `;
    this.container.appendChild(this.elements.healthHud);

    // compass
    this.elements.compass = document.createElement('div');
    this.elements.compass.id = 'compass';
    const ticks = document.createElement('div');
    ticks.id = 'compass-ticks';
    ['N','NE','E','SE','S','SW','W','NW'].forEach((label,i)=>{
      const s=document.createElement('span'); s.textContent=label; s.style.left=((i/8)*100)+'%'; ticks.appendChild(s);
    });
    this.elements.compass.appendChild(ticks);
    this.container.appendChild(this.elements.compass);

    // minimap
    this.elements.minimap = document.createElement('div');
    this.elements.minimap.id = 'minimap';
    const label = document.createElement('div'); label.id='minimap-label'; label.textContent='MINIMAP';
    this.elements.minimap.appendChild(label);
    this.minimapCanvas = document.createElement('canvas');
    this.elements.minimap.appendChild(this.minimapCanvas);
    this.minimapCtx = this.minimapCanvas.getContext('2d');
    this.container.appendChild(this.elements.minimap);

    // capture panel
    this.elements.capturePanel = document.createElement('div');
    this.elements.capturePanel.id = 'capture-panel';
    this.container.appendChild(this.elements.capturePanel);

    // objective notification
    this.elements.objective = document.createElement('div');
    this.elements.objective.id = 'objective-notif';
    this.container.appendChild(this.elements.objective);

    // kill feed
    this.elements.killfeed = document.createElement('div');
    this.elements.killfeed.id = 'killfeed';
    this.container.appendChild(this.elements.killfeed);

    // squad HUD
    this.elements.squadHud = document.createElement('div');
    this.elements.squadHud.id = 'squad-hud';
    this.elements.squadHud.className = 'squad-hud';
    this.elements.squadHud.innerHTML = `
      <div class="squad-header">
        <span>SQUAD ALPHA</span>
        <span id="squad-count">4/4</span>
      </div>
      <div id="squad-list"></div>
      <div class="squad-footer">
        <span>TACTICAL</span>
        <span id="squad-order">HOLD POSITION</span>
      </div>
    `;
    this.container.appendChild(this.elements.squadHud);

    // death screen
    this.elements.death = document.createElement('div');
    this.elements.death.id = 'death-screen';
    this.elements.death.innerHTML = '<h2>KILLED IN ACTION</h2><div class="respawn">Respawning in <span id="respawn-time">3</span>s</div>';
    this.container.appendChild(this.elements.death);

    // damage indicator
    this.elements.damageIndicator = document.createElement('div');
    this.elements.damageIndicator.id = 'damage-indicator';
    this.container.appendChild(this.elements.damageIndicator);

    // minimap resize
    this.minimapCanvas.width = 160;
    this.minimapCanvas.height = 160;
  }

  _buildMenu() {
    this.menu = document.createElement('div');
    this.menu.id = 'main-menu';
    this.menu.style.position = 'absolute';
    this.menu.style.top = '0'; this.menu.style.left = '0';
    this.menu.style.width = '100%'; this.menu.style.height = '100%';
    this.menu.style.background = 'rgba(8, 12, 20, 0.92)';
    this.menu.style.zIndex = '100';
    this.menu.style.display = 'none';
    this.menu.style.flexDirection = 'column';
    this.menu.style.alignItems = 'center';
    this.menu.style.justifyContent = 'center';
    this.menu.style.color = '#e8e8e8';
    this.menu.style.fontFamily = "'Rajdhani','Segoe UI',sans-serif";
    this.menu.style.pointerEvents = 'auto';
    this.menu.style.textAlign = 'center';
    this.container.appendChild(this.menu);

    this.menu.innerHTML = `
      <div style="font-size:42px; font-weight:900; letter-spacing:8px; margin-bottom:10px; color:#ffcc00; text-transform:uppercase; text-shadow:0 0 20px rgba(255,204,0,0.3);">ULTIMATE FPS</div>
      <div style="font-size:14px; letter-spacing:2px; margin-bottom:30px; color:#888; text-transform:uppercase;">NEXT-GENERATION BROWSER SHOOTER</div>
      <div id="menu-buttons" style="display:flex; flex-direction:column; gap:12px; width:340px; margin-bottom:24px;"></div>
      <div id="menu-content" style="width:340px; color:#e8e8e8; font-size:14px; line-height:1.5; text-align:left;"></div>
      <div id="menu-hint" style="margin-top:26px; font-size:12px; color:#666; letter-spacing:1px;">Press ESC to return to game</div>
    `;
    this.btnContainer = this.menu.querySelector('#menu-buttons');
    this.contentContainer = this.menu.querySelector('#menu-content');

    this._renderMenu();
  }

  _mb(label, onclick, extraStyle = '') {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.width = '100%';
    b.style.padding = '12px 18px';
    b.style.fontSize = '15px';
    b.style.fontWeight = '700';
    b.style.letterSpacing = '1.5px';
    b.style.textTransform = 'uppercase';
    b.style.background = 'rgba(40, 50, 70, 0.85)';
    b.style.color = '#e8e8e8';
    b.style.border = '1px solid #444';
    b.style.borderTop = '1px solid #5a6a8a';
    b.style.borderRadius = '4px';
    b.style.cursor = 'pointer';
    b.style.outline = 'none';
    b.style.textAlign = 'left';
    b.style.pointerEvents = 'auto';
    b.style.cssText += extraStyle;
    b.onmouseenter = () => { this.game.audio?.play('ui_hover'); b.style.borderColor = '#ffcc00'; b.style.background = 'rgba(60, 75, 105, 0.95)'; };
    b.onmouseleave = () => { b.style.borderColor = '#444'; b.style.background = 'rgba(40, 50, 70, 0.85)'; };
    b.onclick = (e) => { e.stopPropagation(); this.game.audio?.play('ui_click'); onclick(); };
    return b;
  }

  _backButton() {
    const b = document.createElement('button');
    b.textContent = 'BACK';
    b.style.width = '100%';
    b.style.padding = '10px 18px';
    b.style.fontSize = '13px';
    b.style.fontWeight = '800';
    b.style.letterSpacing = '2px';
    b.style.textTransform = 'uppercase';
    b.style.background = 'rgba(20, 25, 35, 0.9)';
    b.style.color = '#ffcc00';
    b.style.border = '1px solid #ffcc00';
    b.style.borderRadius = '4px';
    b.style.cursor = 'pointer';
    b.style.marginTop = '18px';
    b.onclick = () => { this.game.audio?.play('ui_click'); this.currentMenu = 'main'; this._renderMenu(); };
    return b;
  }

  _renderMenu() {
    this.btnContainer.innerHTML = '';
    this.contentContainer.innerHTML = '';
    const sections = {
      main: [
        { label: 'Play / AI Battle', action: 'play' },
        { label: 'Game Modes', action: 'modes' },
        { label: 'Loadout', action: 'loadout' },
        { label: 'Classes', action: 'classes' },
        { label: 'Progression', action: 'progression' },
        { label: 'Statistics', action: 'statistics' },
        { label: 'Settings', action: 'settings' },
        { label: 'Training Ground', action: 'training' },
      ],
      modes: [
        { label: 'Conquest', action: 'start_conquest' },
        { label: 'Team Deathmatch', action: 'start_tdm' },
        { label: 'Back', action: 'back_main' },
      ],
    };
    const list = sections[this.currentMenu] || sections.main;
    list.forEach((item) => {
      let action;
      if (item.action === 'play') action = () => { this.currentMenu = 'modes'; this._renderMenu(); };
      else if (item.action === 'modes') action = () => { this.currentMenu = 'modes'; this._renderMenu(); };
      else if (item.action === 'start_conquest') action = () => { this.game.startMode('conquest'); this.showMenu(false); };
      else if (item.action === 'start_tdm') action = () => { this.game.startMode('tdm'); this.showMenu(false); };
      else if (item.action === 'back_main') action = () => { this.currentMenu = 'main'; this._renderMenu(); };
      else if (item.action === 'loadout') action = () => { this.currentMenu = 'loadout'; this._renderMenu(); };
      else if (item.action === 'classes') action = () => { this.currentMenu = 'classes'; this._renderMenu(); };
      else if (item.action === 'progression') action = () => { this.currentMenu = 'progression'; this._renderMenu(); };
      else if (item.action === 'statistics') action = () => { this.currentMenu = 'statistics'; this._renderMenu(); };
      else if (item.action === 'settings') action = () => { this.currentMenu = 'settings'; this._renderMenu(); };
      else if (item.action === 'training') action = () => { this.game.startMode('training'); this.showMenu(false); };
      this.btnContainer.appendChild(this._mb(item.label, action));
    });

    // sub-screens
    if (this.currentMenu === 'loadout') this._renderLoadout();
    else if (this.currentMenu === 'classes') this._renderClasses();
    else if (this.currentMenu === 'progression') this._renderProgression();
    else if (this.currentMenu === 'statistics') this._renderStatistics();
    else if (this.currentMenu === 'settings') this._renderSettings();
  }

  /* ---------- Loadout ---------- */

  _renderLoadout() {
    const c = this.contentContainer;
    c.innerHTML = '';
    const title = document.createElement('div');
    title.textContent = 'LOADOUT';
    title.style.fontSize = '18px';
    title.style.fontWeight = '900';
    title.style.letterSpacing = '3px';
    title.style.color = '#ffcc00';
    title.style.textTransform = 'uppercase';
    title.style.marginBottom = '14px';
    c.appendChild(title);

    const cur = this.game.save.getLoadout() || DEFAULT_LOADOUT;
    const unlocked = this.game.save.profileData.unlocks.weapons || DEFAULT_LOADOUT.slice();

    const slot = (label, key, options) => {
      const box = document.createElement('div');
      box.style.marginBottom = '14px';
      const t = document.createElement('div');
      t.textContent = label;
      t.style.fontSize = '12px';
      t.style.color = '#888';
      t.style.textTransform = 'uppercase';
      t.style.letterSpacing = '1px';
      t.style.marginBottom = '6px';
      box.appendChild(t);
      options.forEach((id) => {
        const def = WEAPONS[id];
        if (!def) return;
        const selected = cur.includes(id);
        const b = document.createElement('button');
        b.textContent = (selected ? '[X] ' : '    ') + def.name;
        b.style.width = '100%';
        b.style.padding = '8px 12px';
        b.style.fontSize = '13px';
        b.style.background = selected ? 'rgba(0,255,100,0.15)' : 'rgba(255,255,255,0.05)';
        b.style.color = selected ? '#0f0' : '#e8e8e8';
        b.style.border = selected ? '1px solid #0f0' : '1px solid #444';
        b.style.borderRadius = '3px';
        b.style.cursor = 'pointer';
        b.style.textAlign = 'left';
        b.style.marginBottom = '5px';
        b.onclick = () => {
          this.game.audio?.play('ui_click');
          const idx = cur.indexOf(id);
          if (idx >= 0) cur.splice(idx, 1);
          else if (cur.length < 3) cur.push(id);
          this.game.save.setLoadout(cur);
          this._renderLoadout();
          // apply to live player
          if (this.game.player && this.game.player.activeWeapon) {
            // rebuild weapons from loadout
          }
        };
        box.appendChild(b);
      });
      c.appendChild(box);
    };

    slot('PRIMARY', 'primary', ['rifle', 'ak', 'smg', 'lmg', 'dmr', 'sniper', 'shotgun'].filter((id) => unlocked.includes(id)));
    slot('SECONDARY', 'secondary', ['pistol'].filter((id) => unlocked.includes(id)));
    slot('MELEE', 'melee', ['knife'].filter((id) => unlocked.includes(id)));

    const note = document.createElement('div');
    note.textContent = 'Changes apply on next spawn. XP unlocks new weapons.';
    note.style.fontSize = '11px';
    note.style.color = '#666';
    note.style.marginTop = '10px';
    c.appendChild(note);
    c.appendChild(this._backButton());
  }

  /* ---------- Classes ---------- */

  _renderClasses() {
    const c = this.contentContainer;
    c.innerHTML = '';
    const title = document.createElement('div');
    title.textContent = 'CLASSES';
    title.style.fontSize = '18px';
    title.style.fontWeight = '900';
    title.style.letterSpacing = '3px';
    title.style.color = '#ffcc00';
    title.style.textTransform = 'uppercase';
    title.style.marginBottom = '14px';
    c.appendChild(title);

    const classes = [
      { id: 'assault', name: 'Assault', desc: 'Frontline combat. Assault rifle, aggressive mobility.', loadout: ['rifle', 'pistol', 'knife'], color: '#d0021b' },
      { id: 'engineer', name: 'Engineer', desc: 'Vehicle support, repair, anti-vehicle equipment.', loadout: ['smg', 'pistol', 'knife'], color: '#4a90e2' },
      { id: 'support', name: 'Support', desc: 'Ammunition resupply, team support, defensive gear.', loadout: ['lmg', 'pistol', 'knife'], color: '#ffcc00' },
      { id: 'recon', name: 'Recon', desc: 'Scouting, observation, intelligence gathering.', loadout: ['dmr', 'pistol', 'knife'], color: '#0f0' },
    ];
    classes.forEach((cls) => {
      const card = document.createElement('div');
      card.style.border = '1px solid #444';
      card.style.borderRadius = '5px';
      card.style.padding = '12px';
      card.style.marginBottom = '10px';
      card.style.background = 'rgba(255,255,255,0.03)';
      const h = document.createElement('div');
      h.textContent = cls.name;
      h.style.fontSize = '15px';
      h.style.fontWeight = '900';
      h.style.color = cls.color;
      h.style.textTransform = 'uppercase';
      h.style.letterSpacing = '1px';
      card.appendChild(h);
      const d = document.createElement('div');
      d.textContent = cls.desc;
      d.style.fontSize = '12px';
      d.style.color = '#aaa';
      d.style.marginTop = '4px';
      card.appendChild(d);
      const l = document.createElement('div');
      l.textContent = 'Loadout: ' + cls.loadout.map((id) => (WEAPONS[id] ? WEAPONS[id].name : id)).join(', ');
      l.style.fontSize = '11px';
      l.style.color = '#888';
      l.style.marginTop = '6px';
      card.appendChild(l);
      const b = document.createElement('button');
      b.textContent = 'SELECT CLASS';
      b.style.width = '100%';
      b.style.padding = '8px';
      b.style.marginTop = '8px';
      b.style.fontSize = '12px';
      b.style.fontWeight = '800';
      b.style.background = 'rgba(20,25,35,0.9)';
      b.style.color = cls.color;
      b.style.border = '1px solid ' + cls.color;
      b.style.borderRadius = '3px';
      b.style.cursor = 'pointer';
      b.onclick = () => {
        this.game.audio?.play('ui_click');
        this.game.save.setLoadout(cls.loadout);
        if (this.game.player) this.game.player.team = 'A';
        this._renderClasses();
      };
      card.appendChild(b);
      c.appendChild(card);
    });
    c.appendChild(this._backButton());
  }

  /* ---------- Progression ---------- */

  _renderProgression() {
    const c = this.contentContainer;
    c.innerHTML = '';
    const p = this.game.save.profileData;
    const info = this.game.progression.getLevelInfo();

    const title = document.createElement('div');
    title.textContent = 'PROGRESSION';
    title.style.fontSize = '18px';
    title.style.fontWeight = '900';
    title.style.letterSpacing = '3px';
    title.style.color = '#ffcc00';
    title.style.textTransform = 'uppercase';
    title.style.marginBottom = '14px';
    c.appendChild(title);

    const lv = document.createElement('div');
    lv.textContent = `RANK ${info.level}`;
    lv.style.fontSize = '20px';
    lv.style.fontWeight = '900';
    lv.style.color = '#e8e8e8';
    lv.style.marginBottom = '6px';
    c.appendChild(lv);

    const bar = document.createElement('div');
    bar.style.width = '100%';
    bar.style.height = '10px';
    bar.style.background = '#222';
    bar.style.border = '1px solid #444';
    bar.style.borderRadius = '4px';
    bar.style.overflow = 'hidden';
    bar.style.marginBottom = '6px';
    const fill = document.createElement('div');
    fill.style.height = '100%';
    fill.style.width = info.pct + '%';
    fill.style.background = '#0f0';
    bar.appendChild(fill);
    c.appendChild(bar);

    const xp = document.createElement('div');
    xp.textContent = `XP ${info.xp} / ${info.xpToNext}  (${info.pct.toFixed(0)}%)`;
    xp.style.fontSize = '12px';
    xp.style.color = '#888';
    xp.style.marginBottom = '16px';
    c.appendChild(xp);

    const unlocks = document.createElement('div');
    unlocks.textContent = 'UNLOCKED WEAPONS';
    unlocks.style.fontSize = '12px';
    unlocks.style.color = '#888';
    unlocks.style.textTransform = 'uppercase';
    unlocks.style.letterSpacing = '1px';
    unlocks.style.marginBottom = '6px';
    c.appendChild(unlocks);
    (p.unlocks.weapons || []).forEach((id) => {
      const def = WEAPONS[id];
      const row = document.createElement('div');
      row.textContent = (def ? def.name : id) + '  ·  unlocked';
      row.style.fontSize = '13px';
      row.style.color = '#e8e8e8';
      row.style.padding = '4px 0';
      row.style.borderBottom = '1px solid #222';
      c.appendChild(row);
    });
    c.appendChild(this._backButton());
  }

  /* ---------- Statistics ---------- */

  _renderStatistics() {
    const c = this.contentContainer;
    c.innerHTML = '';
    const s = this.game.save.profileData.stats || {};

    const title = document.createElement('div');
    title.textContent = 'STATISTICS';
    title.style.fontSize = '18px';
    title.style.fontWeight = '900';
    title.style.letterSpacing = '3px';
    title.style.color = '#ffcc00';
    title.style.textTransform = 'uppercase';
    title.style.marginBottom = '14px';
    c.appendChild(title);

    const rows = [
      ['Kills', s.kills || 0],
      ['Deaths', s.deaths || 0],
      ['Matches', s.matches || 0],
      ['Wins', s.wins || 0],
      ['Captures', s.captures || 0],
      ['Revives', s.revives || 0],
      ['Shots Fired', s.shots || 0],
      ['Hits', s.hits || 0],
    ];
    rows.forEach(([label, val]) => {
      const row = document.createElement('div');
      row.style.display = 'flex';
      row.style.justifyContent = 'space-between';
      row.style.padding = '7px 0';
      row.style.borderBottom = '1px solid #222';
      const l = document.createElement('div');
      l.textContent = label.toUpperCase();
      l.style.fontSize = '13px';
      l.style.color = '#888';
      l.style.letterSpacing = '1px';
      const v = document.createElement('div');
      v.textContent = val;
      v.style.fontSize = '15px';
      v.style.fontWeight = '800';
      v.style.color = '#e8e8e8';
      row.appendChild(l);
      row.appendChild(v);
      c.appendChild(row);
    });
    const acc = s.shots ? ((s.hits / s.shots) * 100).toFixed(1) : 0;
    const kd = s.deaths ? (s.kills / s.deaths).toFixed(2) : (s.kills || 0).toFixed(2);
    const sum = document.createElement('div');
    sum.style.marginTop = '14px';
    sum.style.paddingTop = '10px';
    sum.style.borderTop = '1px solid #444';
    sum.innerHTML = `<div style="font-size:12px;color:#888;text-transform:uppercase;letter-spacing:1px;">Accuracy</div><div style="font-size:15px;font-weight:800;color:#e8e8e8;">${acc}%</div><div style="font-size:12px;color:#888;text-transform:uppercase;letter-spacing:1px;margin-top:6px;">K/D</div><div style="font-size:15px;font-weight:800;color:#e8e8e8;">${kd}</div>`;
    c.appendChild(sum);
    c.appendChild(this._backButton());
  }

  /* ---------- Settings ---------- */

  _renderSettings() {
    const c = this.contentContainer;
    c.innerHTML = '';
    const title = document.createElement('div');
    title.textContent = 'SETTINGS';
    title.style.fontSize = '18px';
    title.style.fontWeight = '900';
    title.style.letterSpacing = '3px';
    title.style.color = '#ffcc00';
    title.style.textTransform = 'uppercase';
    title.style.marginBottom = '16px';
    c.appendChild(title);

    const setting = (label, key, min, max, step, fmt) => {
      const box = document.createElement('div');
      box.style.marginBottom = '16px';
      const t = document.createElement('div');
      t.textContent = label;
      t.style.fontSize = '12px';
      t.style.color = '#888';
      t.style.textTransform = 'uppercase';
      t.style.letterSpacing = '1px';
      t.style.marginBottom = '6px';
      box.appendChild(t);
      const val = document.createElement('div');
      val.style.fontSize = '13px';
      val.style.color = '#0f0';
      val.style.marginBottom = '6px';
      const cur = this.game.save.getSetting(key);
      val.textContent = fmt ? fmt(cur) : cur;
      box.appendChild(val);
      const input = document.createElement('input');
      input.type = 'range';
      input.min = min;
      input.max = max;
      input.step = step;
      input.value = cur;
      input.style.width = '100%';
      input.style.accentColor = '#0f0';
      input.oninput = (e) => {
        const v = e.target.value;
        this.game.save.setSetting(key, v);
        val.textContent = fmt ? fmt(v) : v;
        if (key === 'sensitivity') { /* applied live in Game */ }
        if (key === 'masterVolume') this.game.audio.setMasterVolume(parseFloat(v));
        if (key === 'sfxVolume') this.game.audio.setSFXVolume(parseFloat(v));
      };
      box.appendChild(input);
      c.appendChild(box);
    };

    setting('Mouse Sensitivity', 'sensitivity', 0.2, 3.0, 0.1, (v) => (parseFloat(v) * 100).toFixed(0) + '%');
    setting('Master Volume', 'masterVolume', 0, 1, 0.05, (v) => (parseFloat(v) * 100).toFixed(0) + '%');
    setting('SFX Volume', 'sfxVolume', 0, 1, 0.05, (v) => (parseFloat(v) * 100).toFixed(0) + '%');

    const gfx = document.createElement('div');
    gfx.style.marginBottom = '16px';
    const gt = document.createElement('div');
    gt.textContent = 'GRAPHICS QUALITY';
    gt.style.fontSize = '12px';
    gt.style.color = '#888';
    gt.style.textTransform = 'uppercase';
    gt.style.letterSpacing = '1px';
    gt.style.marginBottom = '6px';
    gfx.appendChild(gt);
    const curGfx = this.game.save.getSetting('graphics') || 'high';
    ['low', 'medium', 'high', 'ultra'].forEach((q) => {
      const b = document.createElement('button');
      b.textContent = q.toUpperCase();
      b.style.padding = '8px 14px';
      b.style.marginRight = '6px';
      b.style.fontSize = '12px';
      b.style.fontWeight = '800';
      b.style.textTransform = 'uppercase';
      b.style.background = q === curGfx ? 'rgba(0,255,100,0.2)' : 'rgba(255,255,255,0.05)';
      b.style.color = q === curGfx ? '#0f0' : '#e8e8e8';
      b.style.border = q === curGfx ? '1px solid #0f0' : '1px solid #444';
      b.style.borderRadius = '3px';
      b.style.cursor = 'pointer';
      b.onclick = () => {
        this.game.audio?.play('ui_click');
        this.game.save.setSetting('graphics', q);
        this._applyGraphics(q);
        this._renderSettings();
      };
      gfx.appendChild(b);
    });
    c.appendChild(gfx);
    c.appendChild(this._backButton());
  }

  _applyGraphics(q) {
    const r = this.game.renderer;
    if (q === 'low') { r.setFog(0.018, 0x4a6a7a); r.renderer.shadowMap.enabled = false; r.setClearColor(0x3a5566); }
    else if (q === 'medium') { r.setFog(0.011, 0x5a8fb8); r.renderer.shadowMap.enabled = true; r.setClearColor(0x5a8fb8); }
    else if (q === 'high') { r.setFog(0.007, 0x5a8fb8); r.renderer.shadowMap.enabled = true; r.setClearColor(0x5a8fb8); }
    else { r.setFog(0.005, 0x6ea8c8); r.renderer.shadowMap.enabled = true; r.setClearColor(0x6ea8c8); }
  }


  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        if (this.menuOpen) this.showMenu(false);
        else this.showMenu(true);
      }
    });
  }

  _requestFocus() {
    // Focus window and canvas so keyboard/mouse events are received
    window.focus();
    this.game.canvas.focus();
    // Try pointer lock (works on http/https; on file:// we still enable input via delta tracking)
    this.game.input.requestPointerLock();
    // Resume audio context if suspended
    this.game.audio.resume();
    // Hide overlay
    this.elements.focusOverlay.classList.remove('visible');
    // Notify game that focus was requested
    this.game._onFocusRequested();
  }

  showFocusOverlay(show) {
    if (show) {
      this.elements.focusOverlay.classList.add('visible');
    } else {
      this.elements.focusOverlay.classList.remove('visible');
    }
  }

  showMenu(open) {
    this.menuOpen = open;
    this.menu.style.display = open ? 'flex' : 'none';
    this.elements.crosshair.style.display = open ? 'none' : '';
    this.elements.ammo.style.display = open ? 'none' : '';
    this.elements.healthHud.style.display = open ? 'none' : '';
    this.elements.compass.style.display = open ? 'none' : '';
    this.elements.minimap.style.display = open ? 'none' : '';
    this.elements.capturePanel.style.display = open ? 'none' : '';
    this.elements.squadHud.style.display = open ? 'none' : '';
    this.elements.death.style.display = 'none';
  }

  _addSquadMember(container, name, state, pct, downed) {
    const row = document.createElement('div');
    row.className = 'squad-member' + (downed ? ' downed' : '');
    const letter = name.charAt(0);
    row.innerHTML = `
      <div class="squad-avatar">${letter}</div>
      <div class="squad-details">
        <div class="squad-name-row">
          <span class="squad-name">${name}</span>
          <span class="squad-percent">${pct}%</span>
        </div>
        <div class="squad-health">
          <div class="squad-health-fill" style="width:${pct}%"></div>
        </div>
      </div>
      <span class="squad-state${downed ? ' downed' : ''}">${state}</span>
    `;
    container.appendChild(row);
  }

  /* ---------- per-frame HUD updates ---------- */

  update(dt, player, gameMode, mouseDown) {
    if (this.menuOpen || player.dead) {
      this.elements.death.style.display = player.dead ? 'flex' : 'none';
      if (player.dead) {
        const rt = document.getElementById('respawn-time');
        if (rt) rt.textContent = Math.ceil(player.respawnTimer);
      }
      // fade killfeed/objectives
      this._updateTimers(dt);
      this.drawMinimap(null, null);
      return;
    }

    // Ammo
    const ammo = player.activeWeapon ? player.activeWeapon.getAmmo() : null;
    const magEl = document.getElementById('ammo-current');
    const resEl = document.getElementById('ammo-reserve');
    const totEl = document.getElementById('ammo-total');
    const barEl = document.getElementById('ammo-bar');
    if (ammo) {
      const magSize = ammo.melee ? 0 : (player.activeWeapon.def ? player.activeWeapon.def.magSize : 30);
      magEl.textContent = ammo.mag;
      resEl.textContent = ammo.reserve;
      totEl.textContent = (ammo.mag + ammo.reserve) + ' ROUNDS';
      this.elements.ammo.style.opacity = ammo.reloading ? '0.5' : '1';
      // rebuild segment bar to match mag size / current count
      barEl.innerHTML = '';
      for (let i = 0; i < magSize; i++) {
        const seg = document.createElement('div');
        seg.className = 'ammo-segment';
        seg.classList.add(i < ammo.mag ? 'active' : 'empty');
        barEl.appendChild(seg);
      }
      const wname = (player.activeWeapon.name || 'WEAPON').toUpperCase();
      this.elements.weaponName.textContent = wname + (ammo.reloading ? '  [RELOADING]' : '');
    } else {
      this.elements.ammo.style.opacity = '0.3';
      this.elements.weaponName.textContent = '';
      barEl.innerHTML = '';
    }

    // Health / armor
    const hp = Math.floor(player.health);
    const maxHp = Math.floor(player.maxHealth);
    const arm = Math.floor(player.armor);
    const pct = maxHp > 0 ? (hp / maxHp * 100) : 0;

    const numEl = document.getElementById('health-number');
    if (numEl) numEl.textContent = hp;
    const maxEl = document.querySelector('.health-max');
    if (maxEl) maxEl.textContent = '/' + maxHp;
    const fillEl = document.getElementById('health-fill');
    if (fillEl) {
      fillEl.style.width = pct + '%';
      fillEl.style.background = hp > 30 ? '#C8D1BC' : (hp > 15 ? '#E8C39A' : '#F28B82');
    }
    const statusEl = document.getElementById('health-status');
    if (statusEl) {
      statusEl.textContent = hp > 70 ? 'NOMINAL' : (hp > 35 ? 'WOUNDED' : 'CRITICAL');
    }
    const armorEl = document.getElementById('armor-value');
    if (armorEl) armorEl.textContent = 'ARM ' + arm;

    // Squad HUD
    const squadList = document.getElementById('squad-list');
    const squadCount = document.getElementById('squad-count');
    if (squadList && gameMode && gameMode.aiSystem) {
      const friendlies = gameMode.aiSystem.getAI().filter(a => a.team === 'friendly' && !a.dead);
      const total = friendlies.length + 1; // include player
      if (squadCount) squadCount.textContent = total + '/4';
      squadList.innerHTML = '';
      // Player (leader) first
      this._addSquadMember(squadList, 'YOU', 'LEADER', 100, false);
      friendlies.forEach((ai, i) => {
        const hp = Math.floor(ai.health);
        const pct = Math.round((hp / ai.maxHealth) * 100);
        const downed = ai.health <= 0;
        const state = downed ? 'DOWNED' : (ai.state === 'attack' ? 'ENGAGED' : ai.state === 'retreat' ? 'RETREAT' : 'HOLD');
        this._addSquadMember(squadList, 'F' + (i + 1), state, pct, downed);
      });
    }

    // Hit marker flash
    if (this.hitMarker > 0) {
      this.hitMarker = Math.max(0, this.hitMarker - dt * 6);
      const el = this.elements.hitmarker;
      el.style.opacity = this.hitMarker;
      const s = 1 + (1 - this.hitMarker) * 0.3;
      el.style.transform = `translate(-50%,-50%) scale(${s})`;
      el.querySelectorAll('::before').forEach(() => {});
    } else {
      this.elements.hitmarker.style.opacity = '0';
    }

    // Compass rotation based on camera yaw
    const yaw = (player.camera ? player.camera.yaw : 0);
    const deg = (THREE.MathUtils.radToDeg(yaw) + 360) % 360;
    this.elements.compass.style.transform = `translateX(-50%) rotate(${deg}deg)`;
    // rotate ticks opposite so labels stay upright
    const ticks = this.elements.compass.querySelector('#compass-ticks');
    if (ticks) ticks.style.transform = `rotate(${-deg}deg)`;

    // Minimap
    this.drawMinimap(player, gameMode);

    // Capture panel
    this._updateCapturePanel(gameMode);

    // Kill feed & notifications
    this._updateTimers(dt);
    this._renderKillFeed();
    this._renderNotifications();

    // Crosshair spread based on weapon spread / movement
    this._updateCrosshair(player, mouseDown);
  }

  _updateCrosshair(player, mouseDown) {
    const el = this.elements.crosshair;
    if (!player || !player.activeWeapon) {
      el.className = '';
      return;
    }
    const m = player.movement;
    const moving = m && m.move.length() > 0.1 && m.grounded;
    const sprinting = m && m.sprinting;
    const ads = this.game.aiming;
    const shooting = mouseDown;

    // class management for gap/opacity states
    el.classList.toggle('sprinting', sprinting);
    el.classList.toggle('moving', moving && !sprinting);
    el.classList.toggle('shooting', shooting);
    el.classList.toggle('ads', ads);
    el.classList.remove('hit'); // cleared by hitmarker()

    // dot size tweak for spread (subtle)
    const dot = el.querySelector('.crosshair-dot');
    if (dot) {
      const spread = 1 + (player.activeWeapon.spread || 0) * 40;
      dot.style.width = (2 * spread) + 'px';
      dot.style.height = (2 * spread) + 'px';
    }
  }

  drawMinimap(player, gameMode) {
    const c = this.minimapCanvas;
    const ctx = this.minimapCtx;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.save();
    ctx.translate(c.width/2, c.height/2);
    const scale = 0.9; // world units per pixel approx
    const yaw = player ? player.camera.yaw : 0;
    ctx.rotate(-yaw);
    // draw capture zones
    if (gameMode && gameMode.capturePoints) {
      gameMode.capturePoints.forEach(z => {
        const dx = z.position.x - (player ? player.position.x : 0);
        const dz = z.position.z - (player ? player.position.z : 0);
        ctx.fillStyle = z.team === 'A' ? '#4a90e2' : (z.team === 'B' ? '#d0021b' : '#ffcc00');
        ctx.globalAlpha = 0.6;
        ctx.beginPath(); ctx.arc(dx*scale, dz*scale, 8, 0, Math.PI*2); ctx.fill();
        ctx.globalAlpha = 1;
      });
    }
    // draw player
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(0,0,5,0,Math.PI*2); ctx.fill();
    ctx.restore();
  }

  _updateCapturePanel(gameMode) {
    const panel = this.elements.capturePanel;
    panel.innerHTML = '';
    if (!gameMode || !gameMode.capturePoints) return;
    gameMode.capturePoints.forEach(z => {
      const cp = document.createElement('div');
      cp.className = 'cp ' + z.team;
      const pct = Math.abs((z.progress||0) * 100).toFixed(0);
      cp.innerHTML = `<div class="cp-name">${z.name}</div><div class="cp-bar"><div class="cp-fill" style="width:${pct}%; ${z.team==='A'?'left': z.team==='B'?'right':''}"></div></div>`;
      panel.appendChild(cp);
    });
  }

  /* ---------- events ---------- */

  hitmarker() {
    this.hitMarker = 1;
  }

  addKillFeed(killer, victim, weapon) {
    this.killFeed.unshift({ killer, victim, weapon, time: 5 });
    if (this.killFeed.length > 6) this.killFeed.pop();
  }

  addObjective(text) {
    this.objectiveNotifications.unshift({ text, time: 4 });
    if (this.objectiveNotifications.length > 3) this.objectiveNotifications.pop();
    const el = this.elements.objective;
    el.textContent = text.toUpperCase();
    el.classList.add('active');
    setTimeout(() => el.classList.remove('active'), 3000);
  }

  _updateTimers(dt) {
    this.killFeed.forEach(k => k.time -= dt);
    this.killFeed = this.killFeed.filter(k => k.time > 0);
    this.objectiveNotifications.forEach(n => n.time -= dt);
    this.objectiveNotifications = this.objectiveNotifications.filter(n => n.time > 0);
  }

  _renderKillFeed() {
    const el = this.elements.killfeed;
    el.innerHTML = '';
    this.killFeed.forEach(k => {
      const e = document.createElement('div');
      e.className = 'kill-entry';
      e.innerHTML = `<span class="killer">${k.killer}</span> <span style="color:#fff">eliminated</span> <span class="victim">${k.victim}</span><span class="weapon">${k.weapon}</span>`;
      el.appendChild(e);
    });
  }

  _renderNotifications() {
    // handled via addObjective DOM directly
  }

  showDeathScreen(show) {
    this.elements.death.style.display = show ? 'flex' : 'none';
  }

  setObjectiveText(text) {
    this.addObjective(text);
  }

  resize() {
    // canvas handled by renderer
  }

  destroy() {
    if (this.container && this.container.parentNode) this.container.parentNode.removeChild(this.container);
  }
}
