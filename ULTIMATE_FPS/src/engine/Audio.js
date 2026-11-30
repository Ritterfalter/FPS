/**
 * Audio.js - Web Audio API sound manager.
 * All sounds are synthesized procedurally so the game works offline with no
 * external audio assets. Spatial 3D audio via PannerNode.
 */

import * as THREE from '../lib/three.module.js';

export class Audio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.listener = null;
    this.enabled = false;
    this.volume = 0.7;
    this.sfxVolume = 0.8;
    this.musicVolume = 0.3;

    this.sounds = {}; // name -> buffer
  }

  init() {
    if (this.enabled) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) {
      console.warn('Web Audio API not supported');
      return;
    }
    this.ctx = new Ctx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.volume;
    this.masterGain.connect(this.ctx.destination);
    this.enabled = true;
    this._generateAllSounds();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setMasterVolume(v) {
    this.volume = v;
    if (this.masterGain) this.masterGain.gain.value = v;
  }

  setSFXVolume(v) {
    this.sfxVolume = v;
  }

  _generateBuffer(duration, fn) {
    if (!this.ctx) return null;
    const sampleRate = this.ctx.sampleRate;
    const frames = Math.ceil(duration * sampleRate);
    const buffer = this.ctx.createBuffer(1, frames, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) {
      const t = i / sampleRate;
      data[i] = fn(t, i, sampleRate);
    }
    return buffer;
  }

  _generateAllSounds() {
    // Gunshots - noise burst with envelope
    this.sounds['shot_rifle'] = this._generateBuffer(0.4, (t) => {
      const env = Math.exp(-t * 20);
      const noise = Math.random() * 2 - 1;
      const body = Math.sin(t * 120) * Math.exp(-t * 15) * 0.3;
      return (noise * 0.7 + body) * env * 0.5;
    });
    this.sounds['shot_smg'] = this._generateBuffer(0.25, (t) => {
      const env = Math.exp(-t * 30);
      return (Math.random() * 2 - 1) * env * 0.45;
    });
    this.sounds['shot_shotgun'] = this._generateBuffer(0.5, (t) => {
      const env = Math.exp(-t * 12);
      const noise = Math.random() * 2 - 1;
      const thump = Math.sin(t * 60) * Math.exp(-t * 8) * 0.6;
      return (noise * 0.6 + thump) * env * 0.6;
    });
    this.sounds['shot_pistol'] = this._generateBuffer(0.3, (t) => {
      const env = Math.exp(-t * 25);
      return (Math.random() * 2 - 1) * env * 0.4 + Math.sin(t * 200) * Math.exp(-t * 10) * 0.2;
    });
    this.sounds['shot_sniper'] = this._generateBuffer(0.6, (t) => {
      const env = Math.exp(-t * 10);
      const crack = Math.sin(t * 300) * Math.exp(-t * 20) * 0.5;
      return (Math.random() * 2 - 1) * env * 0.4 + crack;
    });

    // Reload sounds
    this.sounds['reload_rifle'] = this._generateBuffer(1.2, (t) => {
      const click = Math.sin(t * 800) * Math.exp(-(t % 0.3) * 40) * 0.2;
      const slide = Math.sin(t * 150) * Math.exp(-t * 2) * 0.1;
      return (click + slide) * 0.5;
    });
    this.sounds['reload_pistol'] = this._generateBuffer(0.9, (t) => {
      return Math.sin(t * 1000) * Math.exp(-(t % 0.25) * 50) * 0.15;
    });

    // Footsteps (different materials via filter-ish noise)
    this.sounds['foot_concrete'] = this._generateBuffer(0.3, (t) => {
      const env = Math.exp(-t * 40);
      return (Math.random() * 2 - 1) * env * 0.12 + Math.sin(t * 300) * Math.exp(-t * 10) * 0.05;
    });
    this.sounds['foot_grass'] = this._generateBuffer(0.3, (t) => {
      const env = Math.exp(-t * 35);
      return (Math.random() * 2 - 1) * env * 0.08;
    });
    this.sounds['foot_metal'] = this._generateBuffer(0.3, (t) => {
      const env = Math.exp(-t * 30);
      return Math.sin(t * 800) * env * 0.15 + (Math.random() * 2 - 1) * env * 0.05;
    });
    this.sounds['foot_wood'] = this._generateBuffer(0.3, (t) => {
      const env = Math.exp(-t * 30);
      return Math.sin(t * 400) * Math.exp(-t * 15) * 0.1 + (Math.random() * 2 - 1) * env * 0.07;
    });

    // Impacts
    this.sounds['impact_flesh'] = this._generateBuffer(0.2, (t) => {
      return Math.sin(t * 200) * Math.exp(-t * 30) * 0.25;
    });
    this.sounds['impact_concrete'] = this._generateBuffer(0.2, (t) => {
      return Math.sin(t * 600) * Math.exp(-t * 20) * 0.2;
    });
    this.sounds['impact_metal'] = this._generateBuffer(0.2, (t) => {
      return Math.sin(t * 1200) * Math.exp(-t * 15) * 0.25;
    });
    this.sounds['impact_wood'] = this._generateBuffer(0.2, (t) => {
      return Math.sin(t * 400) * Math.exp(-t * 25) * 0.18;
    });

    // Explosion
    this.sounds['explosion'] = this._generateBuffer(1.5, (t) => {
      const env = Math.exp(-t * 6);
      const rumble = Math.sin(t * 40) * Math.exp(-t * 3) * 0.5;
      const noise = (Math.random() * 2 - 1) * Math.exp(-t * 10) * 0.6;
      return (rumble + noise) * env * 0.5;
    });

    // UI / hover / click
    this.sounds['ui_hover'] = this._generateBuffer(0.1, (t) => {
      return Math.sin(t * 1500) * Math.exp(-t * 30) * 0.08;
    });
    this.sounds['ui_click'] = this._generateBuffer(0.1, (t) => {
      return Math.sin(t * 2000) * Math.exp(-t * 40) * 0.1;
    });

    // Hit marker
    this.sounds['hitmarker'] = this._generateBuffer(0.15, (t) => {
      return Math.sin(t * 3000) * Math.exp(-t * 50) * 0.15;
    });

    // Grenade pin / throw
    this.sounds['grenade_throw'] = this._generateBuffer(0.4, (t) => {
      return Math.sin(t * 500) * Math.exp(-t * 8) * 0.15;
    });

    // Melee swing
    this.sounds['swing_melee'] = this._generateBuffer(0.25, (t) => {
      return Math.sin(t * 900) * Math.exp(-t * 20) * 0.12;
    });
  }

  /**
   * Play a synthesized sound. If pos is provided, spatialize it.
   */
  play(name, opts = {}) {
    if (!this.enabled || !this.ctx || !this.sounds[name]) return null;

    const gain = opts.volume !== undefined ? opts.volume : this.sfxVolume;
    const source = this.ctx.createBufferSource();
    source.buffer = this.sounds[name];

    const gainNode = this.ctx.createGain();
    gainNode.gain.value = gain;

    let node = gainNode;
    if (opts.pos && this.ctx.createPanner) {
      const panner = this.ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 5;
      panner.maxDistance = 100;
      panner.setPosition(opts.pos.x, opts.pos.y, opts.pos.z);
      source.connect(panner);
      panner.connect(gainNode);
      node = panner;
    } else {
      source.connect(gainNode);
    }
    gainNode.connect(this.masterGain);

    if (opts.loop) {
      source.loop = true;
    }
    source.start(0);
    if (opts.loop) {
      source.stop(0); // placeholder, caller handles
    }
    return source;
  }

  playLoop(name, opts = {}) {
    const source = this.play(name, { ...opts, loop: true });
    return source;
  }

  stop(source) {
    if (source && typeof source.stop === 'function') {
      try { source.stop(0); } catch (e) {}
    }
  }

  // 3D listener update (call each frame with camera position/rotation)
  updateListener(position, quaternion) {
    if (!this.ctx || !this.ctx.listener) return;
    const l = this.ctx.listener;
    l.setPosition(position.x, position.y, position.z);
    if (l.forwardX) {
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(quaternion);
      const up = new THREE.Vector3(0, 1, 0);
      l.setOrientation(
        forward.x, forward.y, forward.z,
        up.x, up.y, up.z
      );
    } else {
      // Older API fallback
      l.setPosition(position.x, position.y, position.z);
    }
  }

  destroy() {
    if (this.ctx) {
      try { this.ctx.close(); } catch (e) {}
    }
    this.enabled = false;
  }
}
