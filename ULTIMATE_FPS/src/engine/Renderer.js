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

    // Lights — without them MeshStandardMaterial renders black
    const ambient = new THREE.AmbientLight(0xffffff, 0.5);
    this.scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
    dirLight.position.set(50, 80, 40);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 200;
    dirLight.shadow.camera.left = -80;
    dirLight.shadow.camera.right = 80;
    dirLight.shadow.camera.top = 80;
    dirLight.shadow.camera.bottom = -80;
    this.scene.add(dirLight);

    // Fill light from opposite side for softer shadows
    const fill = new THREE.DirectionalLight(0xffffff, 0.35);
    fill.position.set(-40, 30, -60);
    this.scene.add(fill);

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
