/**
 * World.js - Game world state: colliders, raycasting, destruction, grenades,
 * capture-zone progression, and entity management.
 */

import * as THREE from '../lib/three.module.js';
import { Utils } from '../engine/Utils.js';

export class World {
  constructor(scene, audio) {
    this.scene = scene;
    this.audio = audio;

    this.mapGroup = null; // THREE.Group containing the map
    this.colliders = [];  // AABB list
    this.captureZones = []; // {id, name, position, radius, team, progress}
    this.spawnPoints = { teamA: [], teamB: [], center: null };
    this.destructibles = [];
    this.coverObjects = [];

    // Dynamic entities
    this.tracers = [];
    this.grenades = [];
    this.decals = [];
    this.entities = []; // AI + player (for raycast hits)

    // Capture progression speed
    this.captureRate = 0.6; // progress per second per nearby attacker (uncontested)
  }

  load(mapData) {
    this.clear();
    this.mapGroup = mapData.group;
    this.scene.add(this.mapGroup);

    this.colliders = mapData.colliders || [];
    this.captureZones = mapData.captureZones || [];
    this.spawnPoints = mapData.spawnPoints || { teamA: [], teamB: [], center: null };
    this.destructibles = mapData.destructibles || [];
    this.coverObjects = mapData.cover || [];

    // Build AABBs for destructibles that lack them
    this.destructibles.forEach(d => {
      if (!d.aabb && d.mesh) {
        const box = new THREE.Box3().setFromObject(d.mesh);
        d.aabb = { min: box.min.clone(), max: box.max.clone() };
      }
    });

    // Rebuild window AABBs in world space (they were stored local-ish)
    // (simplified: rely on building collider for windows; windows just play sound)
  }

  clear() {
    if (this.mapGroup) {
      this.scene.remove(this.mapGroup);
      this.mapGroup = null;
    }
    this.colliders = [];
    this.captureZones = [];
    this.spawnPoints = { teamA: [], teamB: [], center: null };
    this.destructibles = [];
    this.coverObjects = [];
    this.tracers = [];
    this.grenades = [];
    this.decals = [];
    this.entities = [];
  }

  /* ---------- Collision & Raycast ---------- */

  getColliders() {
    return this.colliders;
  }

  collidesAt(position, radius, height) {
    const halfR = radius;
    for (const c of this.colliders) {
      if (position.x + halfR > c.min.x && position.x - halfR < c.max.x &&
          position.z + halfR > c.min.z && position.z - halfR < c.max.z &&
          0 < c.max.y && height > c.min.y) {
        return true;
      }
    }
    return false;
  }

  // Hitscan raycast against colliders + entities. Returns first hit.
  raycast(origin, direction, maxDistance) {
    let best = null;
    let bestDist = maxDistance;

    // vs colliders (AABB)
    for (const c of this.colliders) {
      const t = Utils.rayAABB(origin, direction, { min: c.min, max: c.max });
      if (t !== null && t > 0 && t < bestDist) {
        bestDist = t;
        best = { point: origin.clone().addScaledVector(direction, t), normal: new THREE.Vector3(0,1,0), distance: t, materialType: c.type || 'concrete' };
        // approximate normal based on largest axis of penetration (simple)
        best.normal = this._aabbNormal(origin, direction, c, t);
      }
    }

    // vs entities (player & AI) - sphere approx
    for (const e of this.entities) {
      if (e.dead) continue;
      const eye = new THREE.Vector3(e.position.x, e.position.y + 1.6, e.position.z);
      const to = new THREE.Vector3().subVectors(eye, origin);
      const dist = to.length();
      if (dist > maxDistance) continue;
      // project origin onto ray closest approach to entity center
      const dirNorm = direction.clone().normalize();
      const t = to.dot(dirNorm);
      if (t < 0.5 || t > maxDistance) continue;
      const closest = origin.clone().addScaledVector(dirNorm, t);
      const closestDist = closest.distanceTo(eye);
      if (closestDist < 0.5) {
        if (t < bestDist) {
          bestDist = t;
          const hitPart = eye.y > origin.y + 1.0 ? 'head' : 'body';
          best = { point: closest, normal: dirNorm.clone().negate(), distance: t, entity: e, hitPart, materialType: 'flesh' };
        }
      }
    }

    return best;
  }

  _aabbNormal(origin, dir, box, t) {
    // crude normal: check which face was hit
    const point = origin.clone().addScaledVector(dir, t);
    const eps = 0.01;
    let normal = new THREE.Vector3(0, 1, 0);
    const dx = Math.abs(point.x - box.min.x);
    const dx2 = Math.abs(point.x - box.max.x);
    const dy = Math.abs(point.y - box.min.y);
    const dy2 = Math.abs(point.y - box.max.y);
    const dz = Math.abs(point.z - box.min.z);
    const dz2 = Math.abs(point.z - box.max.z);
    const minD = Math.min(dx, dx2, dy, dy2, dz, dz2);
    if (minD === dx) normal.set(-1, 0, 0);
    else if (minD === dx2) normal.set(1, 0, 0);
    else if (minD === dy) normal.set(0, -1, 0);
    else if (minD === dy2) normal.set(0, 1, 0);
    else if (minD === dz) normal.set(0, 0, -1);
    else normal.set(0, 0, 1);
    return normal;
  }

  addTracer(position, direction) {
    this.tracers.push({ pos: position.clone(), dir: direction.clone().normalize(), life: 0.06, speed: 900 });
  }

  /* ---------- Grenades ---------- */

  spawnGrenade(position, direction) {
    const g = {
      position: position ? position.clone() : new THREE.Vector3(0, 1.6, 0),
      velocity: direction ? direction.clone().multiplyScalar(18) : new THREE.Vector3(0, 0, -18),
      velocityY: 6,
      life: 3.5,
      timer: 3.5,
      exploded: false,
      mesh: null,
    };
    // visual
    const geo = new THREE.SphereGeometry(0.12, 8);
    const mat = new THREE.MeshStandardMaterial({ color: 0x4a4a00 });
    g.mesh = new THREE.Mesh(geo, mat);
    g.mesh.position.copy(g.position);
    this.scene.add(g.mesh);
    this.grenades.push(g);
    if (this.audio) this.audio.play('grenade_throw', { pos: g.position, volume: 0.4 });
    return g;
  }

  updateGrenades(dt, entities, player) {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      if (g.exploded) {
        g.life -= dt;
        if (g.mesh) { this.scene.remove(g.mesh); g.mesh = null; }
        if (g.life <= 0) this.grenades.splice(i, 1);
        continue;
      }
      g.timer -= dt;
      g.position.y += g.velocityY * dt;
      g.velocityY -= 28 * dt;
      g.position.addScaledVector(g.velocity, dt);
      // bounce
      if (g.position.y < 0.12) {
        g.position.y = 0.12;
        g.velocityY = Math.abs(g.velocityY) * 0.4;
        g.velocity.multiplyScalar(0.5);
      }
      g.mesh.position.copy(g.position);

      if (g.timer <= 0 && !g.exploded) {
        this._explode(g.position, entities, player);
        g.exploded = true;
      }
    }
  }

  _explode(pos, entities, player) {
    const radius = 12;
    const dmg = 80;
    if (this.audio) this.audio.play('explosion', { pos, volume: 1.0 });

    // damage entities
    for (const e of entities) {
      if (e.dead) continue;
      const d = e.position.distanceTo(pos);
      if (d < radius) {
        const mult = 1 - d / radius;
        e.takeDamage(dmg * mult, null, 'body');
      }
    }
    if (player && !player.dead) {
      const d = player.position.distanceTo(pos);
      if (d < radius) player.takeDamage(dmg * (1 - d / radius), null, 'body');
    }

    // destruction
    this.damageArea(pos, radius, 60);

    // visual flash
    const light = new THREE.PointLight(0xffaa00, 8, radius * 2);
    light.position.copy(pos);
    this.scene.add(light);
    setTimeout(() => { this.scene.remove(light); }, 400);
  }

  /* ---------- Destruction ---------- */

  damageArea(center, radius, damage) {
    // damage cover & destructibles
    for (let i = this.destructibles.length - 1; i >= 0; i--) {
      const d = this.destructibles[i];
      if (d.health <= 0) continue;
      let dist;
      if (d.position) dist = d.position.distanceTo(center);
      else if (d.mesh) dist = d.mesh.position.distanceTo(center);
      else continue;
      if (dist < radius) {
        d.health -= damage * (1 - dist / radius);
        if (d.health <= 0) this._destroy(d);
      }
    }
  }

  damageObject(damageAmount, point) {
    // called from weapon impacts
    for (const d of this.destructibles) {
      if (d.health <= 0) continue;
      let dist;
      if (d.position) dist = d.position.distanceTo(point);
      else if (d.mesh) dist = d.mesh.position.distanceTo(point);
      else continue;
      if (dist < 0.7) {
        d.health -= damageAmount;
        if (this.audio) this.audio.play('impact_concrete', { pos: point, volume: 0.2 });
        if (d.health <= 0) this._destroy(d);
        return true;
      }
    }
    return false;
  }

  _destroy(d) {
    // visual: spawn debris particles, hide mesh
    if (d.mesh && d.mesh.parent) {
      d.mesh.visible = false;
    }
    // debris
    const debrisCount = d.type === 'window' ? 3 : 8;
    for (let i = 0; i < debrisCount; i++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshStandardMaterial({ color: 0x777777 }));
      p.position.copy(d.position || (d.mesh ? d.mesh.position : new THREE.Vector3()));
      const vel = new THREE.Vector3((Math.random()-0.5)*6, (Math.random())*4, (Math.random()-0.5)*6);
      this.debris.push({ mesh: p, position: p.position.clone(), velocity: vel, life: 2 });
      this.scene.add(p);
    }
    d.health = 0;
    if (this.audio) {
      const snd = d.type === 'window' ? 'impact_concrete' : 'impact_metal';
      this.audio.play(snd, { pos: d.position || new THREE.Vector3(), volume: 0.5 });
    }
  }

  /* note: debris array lazily created */
  get debris() {
    if (!this._debris) this._debris = [];
    return this._debris;
  }

  updateDebris(dt) {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.position.y += d.velocity.y * dt;
      d.velocity.y -= 24 * dt;
      d.position.addScaledVector(d.velocity, dt);
      d.velocity.multiplyScalar(1 - dt * 4);
      d.mesh.position.copy(d.position);
      d.life -= dt;
      if (d.life <= 0) { this.scene.remove(d.mesh); this.debris.splice(i, 1); }
    }
  }

  /* ---------- Capture Zones ---------- */

  updateCaptureZones(dt, players, aiList) {
    // players: array of {position, team, dead}
    for (const zone of this.captureZones) {
      let attackA = 0, attackB = 0;
      const present = [];
      for (const p of players) {
        if (p.dead) continue;
        const d = p.position.distanceTo(zone.position);
        if (d < zone.radius) {
          present.push(p);
          if (p.team === 'A') attackA += 1;
          else if (p.team === 'B') attackB += 1;
        }
      }
      // AI contribution (simplified)
      for (const a of aiList) {
        if (a.dead) continue;
        const d = a.position.distanceTo(zone.position);
        if (d < zone.radius) {
          if (a.team === 'enemy') attackB += 0.5;
          else attackA += 0.5;
        }
      }

      const contested = attackA > 0 && attackB > 0;
      let delta = 0;
      if (!contested) {
        if (attackA > 0) delta += this.captureRate * attackA;
        if (attackB > 0) delta -= this.captureRate * attackB;
      }
      const prev = zone.team;
      zone.progress = Utils.clamp(zone.progress + delta * dt, -1, 1);

      // team flip thresholds
      if (zone.progress >= 1) zone.team = 'A';
      else if (zone.progress <= -1) zone.team = 'B';
      else if (zone.progress === 0) zone.team = 'neutral';
      else if (Math.abs(zone.progress) < 0.05) zone.team = 'neutral';

      // neutralize decay when no one present
      if (present.length === 0 && zone.team !== 'neutral') {
        zone.progress = THREE.MathUtils.lerp(zone.progress, 0, dt * 0.2);
        if (Math.abs(zone.progress) < 0.05) { zone.progress = 0; zone.team = 'neutral'; }
      }
    }
  }

  /* ---------- Interaction ---------- */

  interact(player) {
    // Try to pick up a nearby capture point notification (no-op beyond zone system),
    // enter vehicle, revive friendly, etc. Hook for game modes.
    return false;
  }

  /* ---------- Tracer rendering ---------- */

  updateTracers(dt) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.pos.addScaledVector(t.dir, t.speed * dt);
      if (t.mesh) t.mesh.position.copy(t.pos);
      t.life -= dt;
      if (t.life <= 0) {
        if (t.mesh && t.mesh.parent) t.mesh.parent.remove(t.mesh);
        this.tracers.splice(i, 1);
      }
    }
  }

  addTracer(position, direction, speed = 900) {
    this.tracers.push({ pos: position.clone(), dir: direction.clone().normalize(), life: 0.06, speed });
  }

  dispose() {
    this.clear();
  }
}
