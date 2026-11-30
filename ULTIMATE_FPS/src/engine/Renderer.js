/**
 * Renderer.js - Three.js renderer setup, scene, camera, resize handling
 */

import * as THREE from '../lib/three.module.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x5a8fb8); // sky
    this.scene.fog = new THREE.FogExp2(0x5a8fb8, 0.007);

    // Perspective camera (FPS)
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    this.camera.position.set(0, 1.7, 0);

    this._resizeHandler = () => this.onResize();
    window.addEventListener('resize', this._resizeHandler);
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.onResizeCallback) this.onResizeCallback(w, h);
  }

  setSize(w, h) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  setClearColor(color) {
    this.renderer.setColorSpace ? this.renderer.setColorSpace('srgb') : null;
    this.scene.background = new THREE.Color(color);
    if (this.scene.fog) this.scene.fog.color = new THREE.Color(color);
  }

  setFog(density, color) {
    if (this.scene.fog) {
      this.scene.fog.color = new THREE.Color(color || 0x5a8fb8);
      this.scene.fog.density = density;
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', this._resizeHandler);
    this.renderer.dispose();
  }
}
