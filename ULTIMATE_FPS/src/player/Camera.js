/**
 * Camera.js - First-person camera (yaw/pitch) with recoil and sway
 */

import * as THREE from '../lib/three.module.js';

export class Camera {
  constructor() {
    this.yaw = 0;      // horizontal (around Y)
    this.pitch = 0;    // vertical (around X), clamped [-89, 89]
    this.targetYaw = 0;
    this.targetPitch = 0;
    this.position = new THREE.Vector3(0, 1.7, 0);

    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.recoilDecay = 8;

    this.swayTime = 0;
    this.swayAmount = 0.01;

    this.fov = 75;
    this.aimFov = 50;
    this.aiming = false;
    this.aimLerpSpeed = 10;
  }

  setLooking(x, y) {
    this.targetYaw -= x * 0.0025;
    this.targetPitch -= y * 0.0025;
    this.targetPitch = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, this.targetPitch));
  }

  applyRecoil(pitch, yaw = 0) {
    this.recoilPitch += pitch;
    this.recoilYaw += (Math.random() - 0.5) * yaw * 0.5;
  }

  update(dt) {
    // Decay recoil
    this.recoilPitch *= Math.exp(-this.recoilDecay * dt);
    this.recoilYaw *= Math.exp(-this.recoilDecay * dt);

    // Smoothly interpolate toward target look
    this.yaw = THREE.MathUtils.lerp(this.yaw, this.targetYaw, 1 - Math.exp(-20 * dt));
    this.pitch = THREE.MathUtils.lerp(this.pitch, this.targetPitch, 1 - Math.exp(-20 * dt));

    // Sway (breathing/movement) - time based
    this.swayTime += dt;
    const swayX = Math.sin(this.swayTime * 2.5) * this.swayAmount;
    const swayY = Math.cos(this.swayTime * 3.2) * this.swayAmount * 0.6;

    // FOV for aiming
    const targetFov = this.aiming ? this.aimFov : this.fov;
    this.fov = THREE.MathUtils.lerp(this.fov, targetFov, 1 - Math.exp(-this.aimLerpSpeed * dt));

    return { swayX, swayY };
  }

  getViewQuaternion() {
    const q = new THREE.Quaternion();
    q.setFromEuler(new THREE.Euler(this.pitch + this.recoilPitch, this.yaw + this.recoilYaw, 0, 'YXZ'));
    return q;
  }

  getForward() {
    const forward = new THREE.Vector3(0, 0, -1);
    forward.applyQuaternion(this.getViewQuaternion());
    return forward;
  }

  getRight() {
    const right = new THREE.Vector3(1, 0, 0);
    right.applyQuaternion(this.getViewQuaternion());
    return right;
  }
}
