/**
 * MuzzleFlash.js - Brief flash at the muzzle when firing
 */

import * as THREE from '../lib/three.module.js';

export class MuzzleFlash {
  constructor() {
    this.mesh = null;
    this.light = null;
    this.life = 0;
    this.active = false;
  }

  init(scene) {
    const geom = new THREE.ConeGeometry(0.04, 0.12, 8);
    geom.translate(0, 0.06, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffaa, transparent: true, opacity: 0.9 });
    this.mesh = new THREE.Mesh(geom, mat);
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);

    this.light = new THREE.PointLight(0xffffaa, 4, 6);
    this.light.visible = false;
    scene.add(this.light);
  }

  trigger(position, quaternion) {
    if (!this.mesh) return;
    this.mesh.position.copy(position);
    // orient flash slightly toward camera (face forward)
    this.mesh.quaternion.copy(quaternion);
    this.mesh.rotateX(Math.PI / 2);
    this.mesh.visible = true;
    this.mesh.material.opacity = 1.0;

    this.light.position.copy(position);
    this.light.visible = true;
    this.life = 0.07;
    this.active = true;
  }

  update(dt) {
    if (!this.active) return;
    this.life -= dt;
    if (this.life <= 0) {
      this.mesh.visible = false;
      this.light.visible = false;
      this.active = false;
    } else {
      const t = this.life / 0.07;
      this.mesh.material.opacity = t * 0.9;
      this.light.intensity = 4 * t;
      // shrink
      this.mesh.scale.setScalar(t);
    }
  }

  dispose() {
    if (this.mesh && this.mesh.parent) this.mesh.parent.remove(this.mesh);
    if (this.light && this.light.parent) this.light.parent.remove(this.light);
  }
}
