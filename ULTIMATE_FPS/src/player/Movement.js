/**
 * Movement.js - Character movement physics with collision against world AABBs.
 * States: walk, sprint, tactical sprint, crouch, prone, jump, fall, slide.
 */

import * as THREE from '../lib/three.module.js';
import { KEY } from '../engine/Input.js';

export class Movement {
  constructor(player, world) {
    this.player = player;
    this.world = world; // has getColliders() returning AABB list

    // Physics constants
    this.gravity = 28;
    this.jumpForce = 9.5;
    this.maxSpeed = 5.2;
    this.sprintSpeed = 8.6;
    this.tacticalSpeed = 6.4;
    this.crouchSpeed = 3.0;
    this.proneSpeed = 1.4;
    this.acceleration = 28;
    this.deceleration = 24;
    this.airAcceleration = 10;
    this.friction = 6;

    // Capsule / AABB dims
    this.height = 1.7;
    this.radius = 0.35;
    this.crouchHeight = 1.1;
    this.proneHeight = 0.5;

    // State
    this.velocity = new THREE.Vector3();
    this.position = new THREE.Vector3(0, 1.7, 0);
    this.grounded = false;
    this.groundNormal = new THREE.Vector3(0, 1, 0);
    this.wasGrounded = false;
    this.justJumped = false;

    this.state = 'idle'; // idle, walking, sprinting, tactical, crouching, prone, jumping, falling, sliding
    this.crouching = false;
    this.prone = false;
    this.sprinting = false;
    this.tactical = false;
    this.sliding = false;
    this.slideTimer = 0;
    this.slideDirection = new THREE.Vector3();

    this.stepOffset = 0.35;

    // Input movement vector (world space)
    this.move = new THREE.Vector3();
  }

  // Call each frame with input + dt
  update(dt, input, camera, canSprint = true) {
    this.wasGrounded = this.grounded;
    this.justJumped = false;

    // Read input movement relative to camera
    const forward = camera.getForward();
    forward.y = 0;
    forward.normalize();
    const right = camera.getRight();
    right.y = 0;
    right.normalize();

    this.move.set(0, 0, 0);
    if (input.isPressed(KEY.W)) this.move.add(forward);
    if (input.isPressed(KEY.S)) this.move.sub(forward);
    if (input.isPressed(KEY.D)) this.move.add(right);
    if (input.isPressed(KEY.A)) this.move.sub(right);
    if (this.move.length() > 0) this.move.normalize();

    // State flags
    const wantSprint = canSprint && input.isPressed(KEY.SHIFT) && !this.crouching && !this.prone && this.move.length() > 0.1;
    const wantTactical = input.isPressed(KEY.ALT) && !this.prone && this.move.length() > 0.1;
    const wantCrouch = input.isPressed(KEY.C);
    const wantProne = input.isPressed(KEY.Z);
    const wantJump = input.isPressed(KEY.SPACE) && this.grounded;

    // Toggle crouch/prone on press edge handled by player; here just track held
    // We'll let player set crouching/prone toggles; movement reads them.
    // Sprint/tactical override crouch
    if (wantCrouch || this.crouching) {
      if (this.crouching && wantSprint) {
        // sprint cancels crouch
      } else {
        this.sprinting = false;
        this.tactical = false;
      }
    }

    // Determine target speed
    let targetSpeed = this.maxSpeed;
    let accel = this.acceleration;
    let height = this.height;

    if (this.prone) {
      targetSpeed = this.proneSpeed;
      height = this.proneHeight;
      this.state = 'prone';
    } else if (this.crouching) {
      targetSpeed = this.crouchSpeed;
      height = this.crouchHeight;
      this.state = 'crouching';
    } else if (wantTactical) {
      targetSpeed = this.tacticalSpeed;
      this.tactical = true;
      this.sprinting = false;
      this.state = 'tactical';
    } else if (wantSprint) {
      targetSpeed = this.sprintSpeed;
      this.sprinting = true;
      this.tactical = false;
      this.state = 'sprinting';
    } else {
      this.sprinting = false;
      this.tactical = false;
      this.state = this.move.length() > 0.1 ? 'walking' : 'idle';
    }

    // Slide: sprint + crouch
    if (this.sprinting && wantCrouch && this.grounded && this.move.length() > 0.1 && !this.sliding) {
      this.sliding = true;
      this.slideTimer = 1.0;
      this.crouching = true;
      this.slideDirection.copy(this.move);
    }
    if (this.sliding) {
      this.slideTimer -= dt;
      if (this.slideTimer <= 0) {
        this.sliding = false;
        this.crouching = false;
      }
      targetSpeed = this.sprintSpeed * 1.3;
      this.move.copy(this.slideDirection);
      accel = 40;
    }

    // Jump
    if (wantJump && !this.prone && !this.crouching && !this.sliding) {
      this.velocity.y = this.jumpForce;
      this.grounded = false;
      this.justJumped = true;
      this.state = 'jumping';
      this.crouching = false;
    }

    // Apply gravity
    if (!this.grounded) {
      this.velocity.y -= this.gravity * dt;
      this.state = 'falling';
    } else {
      this.velocity.y = 0; // stick to ground
      // snap to ground slightly
    }

    // Movement acceleration
    const wishSpeed = targetSpeed;
    const wishVel = new THREE.Vector3().copy(this.move).multiplyScalar(wishSpeed);

    // Friction when grounded
    if (this.grounded) {
      // reduce velocity toward wish direction
      const speed = this.velocity.length();
      if (speed > 0.01) {
        const drop = speed * this.friction * dt;
        this.velocity.multiplyScalar(Math.max(0, 1 - drop / Math.max(speed, 0.001)));
      }
      const acc = this.acceleration;
      this.velocity.x += (wishVel.x - this.velocity.x) * Math.min(1, acc * dt);
      this.velocity.z += (wishVel.z - this.velocity.z) * Math.min(1, acc * dt);
    } else {
      // air control
      const acc = this.airAcceleration;
      this.velocity.x += (wishVel.x - this.velocity.x) * Math.min(1, acc * dt);
      this.velocity.z += (wishVel.z - this.velocity.z) * Math.min(1, acc * dt);
      // air speed cap
      const airSpeed = Math.sqrt(this.velocity.x * this.velocity.x + this.velocity.z * this.velocity.z);
      const airCap = this.sprintSpeed * 1.1;
      if (airSpeed > airCap) {
        const scale = airCap / airSpeed;
        this.velocity.x *= scale;
        this.velocity.z *= scale;
      }
    }

    // Integrate position with collision
    this._move(dt, height);

    // Update player height/eye level smoothly
    this.player.eyeHeight = THREE.MathUtils.lerp(this.player.eyeHeight || this.height * 0.88,
      height * 0.88, 1 - Math.exp(-10 * dt));
  }

  _move(dt, height) {
    // Step 1: horizontal movement
    const nextX = this.position.x + this.velocity.x * dt;
    const nextZ = this.position.z + this.velocity.z * dt;

    const colliders = this.world.getColliders ? this.world.getColliders() : [];
    const halfR = this.radius;

    // Try X
    let moveX = this.velocity.x * dt;
    if (moveX !== 0) {
      const testBox = { min: new THREE.Vector3(nextX - halfR, this.position.y, this.position.z - halfR),
                        max: new THREE.Vector3(nextX + halfR, this.position.y + height, this.position.z + halfR) };
      if (!this._boxCollides(testBox, colliders)) {
        this.position.x = nextX;
      } else {
        this.velocity.x = 0;
      }
    }

    // Try Z
    let moveZ = this.velocity.z * dt;
    if (moveZ !== 0) {
      const testBox = { min: new THREE.Vector3(this.position.x - halfR, this.position.y, nextZ - halfR),
                        max: new THREE.Vector3(this.position.x + halfR, this.position.y + height, nextZ + halfR) };
      if (!this._boxCollides(testBox, colliders)) {
        this.position.z = nextZ;
      } else {
        this.velocity.z = 0;
      }
    }

    // Step 2: vertical movement + ground detection
    const nextY = this.position.y + this.velocity.y * dt;
    // Check standing on ground: cast a small box downward
    const footY = this.position.y + 0.02;
    const standBox = { min: new THREE.Vector3(this.position.x - halfR, footY - 0.05, this.position.z - halfR),
                       max: new THREE.Vector3(this.position.x + halfR, footY + 0.02, this.position.z + halfR) };
    const hit = this._rayDown(footY, colliders);

    if (this.velocity.y <= 0 && hit && hit.t <= 0.45) {
      // Snap to ground
      const groundY = footY + hit.t;
      this.position.y = groundY;
      this.velocity.y = 0;
      this.grounded = true;
      this.groundNormal.copy(hit.normal);
    } else {
      this.position.y = nextY;
      this.grounded = false;
    }

    // Ceiling check (crouch/prone under low ceiling)
    // keep height clamp simple
  }

  _boxCollides(box, colliders) {
    for (const c of colliders) {
      if (box.min.x <= c.max.x && box.max.x >= c.min.x &&
          box.min.y <= c.max.y && box.max.y >= c.min.y &&
          box.min.z <= c.max.z && box.max.z >= c.min.z) {
        return true;
      }
    }
    return false;
  }

  _rayDown(startY, colliders) {
    // Find nearest collider top surface directly below (simplified AABB check)
    let best = null;
    const cx = this.position.x;
    const cz = this.position.z;
    for (const c of colliders) {
      if (cx >= c.min.x - this.radius && cx <= c.max.x + this.radius &&
          cz >= c.min.z - this.radius && cz <= c.max.z + this.radius) {
        // candidate top surface
        const top = c.min.y;
        const t = top - startY; // distance down to top
        if (t >= -0.05 && t <= 0.6) {
          if (!best || t < best.t) {
            best = { t, normal: new THREE.Vector3(0, 1, 0) };
          }
        }
      }
    }
    return best;
  }
}
