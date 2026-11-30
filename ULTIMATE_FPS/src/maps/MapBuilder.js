/**
 * MapBuilder.js - Procedural urban map generation.
 * Builds a European-style urban warfare map: city blocks, streets, buildings
 * (some with accessible interiors), cover objects, capture zones, spawn points.
 * All geometry is generated from Three.js primitives (no external assets).
 */

import * as THREE from '../lib/three.module.js';
import { Utils } from '../engine/Utils.js';

const matConcrete = new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.8, metalness: 0.2 });
const matConcreteDark = new THREE.MeshStandardMaterial({ color: 0x6b6b6b, roughness: 0.8, metalness: 0.2 });
const matGlass = new THREE.MeshStandardMaterial({ color: 0xbbddff, transparent: true, opacity: 0.55, metalness: 0.1, roughness: 0.1 });
const matGlassBroken = new THREE.MeshStandardMaterial({ color: 0x99aabb, transparent: true, opacity: 0.35, metalness: 0.1, roughness: 0.4 });
const matMetal = new THREE.MeshStandardMaterial({ color: 0x5a5a5a, roughness: 0.4, metalness: 0.9 });
const matGrass = new THREE.MeshStandardMaterial({ color: 0x4a6741, roughness: 1, metalness: 0 });
const matBrick = new THREE.MeshStandardMaterial({ color: 0x9c5a44, roughness: 0.9, metalness: 0 });
const matWood = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.9, metalness: 0 });
const matTire = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9, metalness: 0.1 });
const matWindowFrame = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.6, metalness: 0.3 });

export class MapBuilder {
  constructor() {
    this.meshes = [];
    this.colliders = [];
    this.captureZones = [];
    this.spawnPoints = { teamA: [], teamB: [] };
    this.coverObjects = [];
    this.destructibles = []; // {mesh, aabb, health, type}
    this.spawnGrenadePoints = [];
  }

  /* ================= MAIN BUILDER ================= */

  buildUrbanMap(size = 220) {
    const group = new THREE.Group();

    // 1. Ground
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(size * 2, size * 2), matGrass);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    group.add(ground);
    this.meshes.push(ground);
    this.colliders.push({ min: new THREE.Vector3(-size, -0.1, -size), max: new THREE.Vector3(size, 0.1, size), type: 'ground' });

    // 2. Roads (grid)
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.9, metalness: 0.1 });
    const roadLine = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 });
    const blockSize = 28;
    const roadWidth = 8;
    const half = size / 2;

    const cols = Math.floor(size / blockSize);
    for (let gx = -half; gx < half; gx += blockSize) {
      for (let gz = -half; gz < half; gz += blockSize) {
        // road strips along edges of each block
        const hRoad = new THREE.Mesh(new THREE.PlaneGeometry(blockSize, roadWidth), roadMat);
        hRoad.rotation.x = -Math.PI / 2;
        hRoad.position.set(gx + blockSize / 2, 0.02, gz + blockSize / 2);
        group.add(hRoad); this.meshes.push(hRoad);

        const vRoad = new THREE.Mesh(new THREE.PlaneGeometry(roadWidth, blockSize), roadMat);
        vRoad.rotation.x = -Math.PI / 2;
        vRoad.position.set(gx + blockSize / 2, 0.02, gz + blockSize / 2);
        // vRoad needs rotation 90
        vRoad.rotation.z = Math.PI / 2;
        group.add(vRoad); this.meshes.push(vRoad);

        // road colliders
        this.colliders.push({ min: new THREE.Vector3(gx - blockSize/2 - roadWidth/2, 0, gz - blockSize/2), max: new THREE.Vector3(gx + blockSize/2 + roadWidth/2, 0.05, gz + blockSize/2), type: 'road' });
        this.colliders.push({ min: new THREE.Vector3(gx - blockSize/2, 0, gz - blockSize/2 - roadWidth/2), max: new THREE.Vector3(gx + blockSize/2, 0.05, gz + blockSize/2 + roadWidth/2), type: 'road' });

        // road lane lines
        const line = new THREE.Mesh(new THREE.PlaneGeometry(blockSize - 2, 0.2), roadLine);
        line.rotation.x = -Math.PI / 2;
        line.position.set(gx + blockSize / 2, 0.03, gz + blockSize / 2);
        group.add(line); this.meshes.push(line);
      }
    }

    // 3. Buildings (one per block, some accessible)
    const buildingSpacing = blockSize - roadWidth - 4;
    for (let bx = -half + blockSize/2; bx < half; bx += blockSize) {
      for (let bz = -half + blockSize/2; bz < half; bz += blockSize) {
        const offsetX = (Math.random() - 0.5) * 6;
        const offsetZ = (Math.random() - 0.5) * 6;
        const h = 8 + Math.random() * 16; // 8-24m
        const w = 10 + Math.random() * 8;
        const d = 10 + Math.random() * 8;
        const accessible = Math.random() < 0.35;

        this._addBuilding(group, bx + offsetX, h / 2, bz + offsetZ, w, h, d, accessible);
      }
    }

    // 4. Cover objects scattered on streets & near buildings
    for (let i = 0; i < 45; i++) {
      const x = (Math.random() - 0.5) * size * 0.9;
      const z = (Math.random() - 0.5) * size * 0.9;
      if (Math.abs(x) < 4 && Math.abs(z) < 4) continue; // avoid center
      const type = ['crate', 'barrier', 'sandbag', 'car', 'dumpster'][Math.floor(Math.random() * 5)];
      this._addCover(group, x, z, type);
    }

    // 5. Capture zones (5 points: center + 4 corners-ish)
    const cz = [
      { pos: new THREE.Vector3(0, 0, 0), name: 'City Center' },
      { pos: new THREE.Vector3(-70, 0, -70), name: 'North Block' },
      { pos: new THREE.Vector3(70, 0, -70), name: 'South Block' },
      { pos: new THREE.Vector3(-70, 0, 70), name: 'West Block' },
      { pos: new THREE.Vector3(70, 0, 70), name: 'East Block' },
    ];
    cz.forEach((c, i) => {
      const zone = this._addCaptureMarker(group, c.pos, c.name);
      this.captureZones.push({ id: 'cp' + i, name: c.name, position: c.pos, radius: 14, team: 'neutral', progress: 0 });
    });

    // 6. Spawn points
    this.spawnPoints.teamA = [
      new THREE.Vector3(-85, 2, -85),
      new THREE.Vector3(-90, 2, -75),
      new THREE.Vector3(-80, 2, -90),
    ];
    this.spawnPoints.teamB = [
      new THREE.Vector3(85, 2, 85),
      new THREE.Vector3(90, 2, 75),
      new THREE.Vector3(80, 2, 90),
    ];

    // center spawn (training / ffa)
    this.spawnPoints.center = new THREE.Vector3(0, 2, 0);

    return { group, colliders: this.colliders, captureZones: this.captureZones,
      spawnPoints: this.spawnPoints, cover: this.coverObjects, destructibles: this.destructibles };
  }

  /* ================= BUILDING ================= */

  _addBuilding(group, cx, cy, cz, w, h, d, accessible) {
    const building = new THREE.Group();

    // Main shell
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), matConcrete);
    shell.position.set(0, h / 2, 0);
    shell.receiveShadow = true; shell.castShadow = true;
    building.add(shell);

    // Roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1, 0.6, d + 1), matConcreteDark);
    roof.position.set(0, h + 0.3, 0);
    roof.receiveShadow = true; roof.castShadow = true;
    building.add(roof);

    // Windows (rows)
    const windowCols = Math.max(2, Math.floor(w / 2.5));
    const windowRows = Math.max(2, Math.floor(h / 3));
    for (let r = 0; r < windowRows; r++) {
      const wy = 1.5 + r * 3 + 1;
      if (wy > h - 1.5) break;
      for (let c = 0; c < windowCols; c++) {
        const wx = -w/2 + 1.2 + c * (w - 2.4) / Math.max(1, windowCols - 1);
        // front face
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.6, 0.12), matGlass);
        win.position.set(wx, wy, d/2 + 0.06);
        win.receiveShadow = true;
        building.add(win);
        // store window as destructible
        this.destructibles.push({ mesh: win, aabb: null, health: 8, type: 'window', building: building, wx, wy, side: 'front' });
        this.meshes.push(win);

        // back face
        const winB = win.clone();
        winB.position.set(wx, wy, -d/2 - 0.06);
        winB.rotation.y = Math.PI;
        building.add(winB);
        this.destructibles.push({ mesh: winB, aabb: null, health: 8, type: 'window', building: building, wx, wy, side: 'back' });
        this.meshes.push(winB);

        // side faces (left/right)
        const winL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.6, 0.12), matGlass);
        winL.position.set(w/2 + 0.06, wy, -d/2 + 1.2 + c * (d - 2.4) / Math.max(1, windowCols - 1));
        winL.rotation.y = Math.PI / 2;
        building.add(winL);
        this.destructibles.push({ mesh: winL, aabb: null, health: 8, type: 'window', building: building, wx: winL.position.z, wy, side: 'left' });
        this.meshes.push(winL);

        const winR = winL.clone();
        winR.position.set(-w/2 - 0.06, wy, -d/2 + 1.2 + c * (d - 2.4) / Math.max(1, windowCols - 1));
        winR.rotation.y = -Math.PI / 2;
        building.add(winR);
        this.destructibles.push({ mesh: winR, aabb: null, health: 8, type: 'window', building: building, wx: winR.position.z, wy, side: 'right' });
        this.meshes.push(winR);
      }
    }

    // Door (front center) if accessible
    if (accessible) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.9, 0.12), matWood);
      door.position.set(0, 0.95, d/2 + 0.06);
      door.receiveShadow = true; door.castShadow = true;
      building.add(door);
      this.destructibles.push({ mesh: door, aabb: null, health: 25, type: 'door', building: building });
      this.meshes.push(door);

      // Door frame
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.2), matWindowFrame);
      frame.position.set(0, 0.95, d/2 + 0.12);
      building.add(frame);
      this.meshes.push(frame);

      // Interior: hollow out by adding floor & interior walls (visual only, collider handled separately)
      const interiorFloor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.4, 0.1, d - 0.4), matConcreteDark);
      interiorFloor.position.set(0, 0.05, 0);
      building.add(interiorFloor);
      this.meshes.push(interiorFloor);

      // Accessible building: perimeter wall colliders with a door gap,
      // plus a floor collider so the interior is walkable and shoot-through.
      const wallTh = 0.35;
      const doorW = 1.0;
      const doorX = 0; // door centered on front face (+d/2 side)
      const hw = w / 2, hd = d / 2;

      // Left wall (x = -hw)
      this.colliders.push({
        min: new THREE.Vector3(cx - hw, 0, cz - hd),
        max: new THREE.Vector3(cx - hw + wallTh, h, cz + hd),
        type: 'building-wall',
      });
      // Right wall (x = +hw)
      this.colliders.push({
        min: new THREE.Vector3(cx + hw - wallTh, 0, cz - hd),
        max: new THREE.Vector3(cx + hw, h, cz + hd),
        type: 'building-wall',
      });
      // Back wall (z = -hd)
      this.colliders.push({
        min: new THREE.Vector3(cx - hw + wallTh, 0, cz - hd),
        max: new THREE.Vector3(cx + hw - wallTh, h, cz - hd + wallTh),
        type: 'building-wall',
      });
      // Front wall left of door (z = +hd)
      this.colliders.push({
        min: new THREE.Vector3(cx - hw + wallTh, 0, cz + hd - wallTh),
        max: new THREE.Vector3(cx + doorX - doorW / 2, h, cz + hd),
        type: 'building-wall',
      });
      // Front wall right of door (z = +hd)
      this.colliders.push({
        min: new THREE.Vector3(cx + doorX + doorW / 2, 0, cz + hd - wallTh),
        max: new THREE.Vector3(cx + hw - wallTh, h, cz + hd),
        type: 'building-wall',
      });
      // Interior floor
      this.colliders.push({
        min: new THREE.Vector3(cx - hw + 0.4, 0, cz - hd + 0.4),
        max: new THREE.Vector3(cx + hw - 0.4, 0.12, cz + hd - 0.4),
        type: 'building-floor',
      });
    } else {
      // Solid building collider
      this.colliders.push({
        min: new THREE.Vector3(cx - w/2, 0, cz - d/2),
        max: new THREE.Vector3(cx + w/2, h, cz + d/2),
        type: 'building',
      });
    }

    building.position.set(cx, cy, cz);
    group.add(building);
    this.meshes.push(building);
  }

  /* ================= COVER OBJECTS ================= */

  _addCover(group, x, z, type) {
    const obj = new THREE.Group();
    let aabb = null;
    const yOff = 0;
    let destructible = false;
    let health = 50;

    if (type === 'crate') {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), matWood);
      crate.position.set(0, 0.6, 0);
      crate.castShadow = true; crate.receiveShadow = true;
      obj.add(crate);
      aabb = { min: new THREE.Vector3(x-0.6, 0, z-0.6), max: new THREE.Vector3(x+0.6, 1.2, z+0.6) };
      destructible = true; health = 60;
    } else if (type === 'barrier') {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.4), matConcrete);
      b.position.set(0, 0.45, 0);
      b.castShadow = true; b.receiveShadow = true;
      obj.add(b);
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.3, 0.5), matMetal);
      top.position.set(0, 0.95, 0);
      top.castShadow = true; top.receiveShadow = true;
      obj.add(top);
      aabb = { min: new THREE.Vector3(x-0.9, 0, z-0.25), max: new THREE.Vector3(x+0.9, 1.2, z+0.25) };
      health = 120;
    } else if (type === 'sandbag') {
      const bag = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 1.4), new THREE.MeshStandardMaterial({ color: 0x7a6a4a, roughness: 1, metalness: 0 }));
      bag.position.set(0, 0.25, 0);
      bag.castShadow = true; bag.receiveShadow = true;
      obj.add(bag);
      const bag2 = bag.clone(); bag2.position.set(0, 0.75, 0);
      obj.add(bag2);
      aabb = { min: new THREE.Vector3(x-0.7, 0, z-0.7), max: new THREE.Vector3(x+0.7, 1.0, z+0.7) };
      health = 40;
    } else if (type === 'car') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 4.2), matMetal);
      body.position.set(0, 0.55, 0);
      body.castShadow = true; body.receiveShadow = true;
      obj.add(body);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.7, 1.8), matGlass);
      cabin.position.set(0, 1.0, 0.4);
      obj.add(cabin);
      // wheels
      for (let sx of [-1, 1]) {
        for (let sz of [-1.4, 1.4]) {
          const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.5, 12), matTire);
          wh.rotation.z = Math.PI / 2;
          wh.position.set(sx * 1.05, 0.55, sz);
          obj.add(wh);
        }
      }
      aabb = { min: new THREE.Vector3(x-1.0, 0, z-2.3), max: new THREE.Vector3(x+1.0, 1.5, z+2.3) };
      destructible = true; health = 100;
    } else if (type === 'dumpster') {
      const bin = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 1.8), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.5, metalness: 0.6 }));
      bin.position.set(0, 0.55, 0);
      bin.castShadow = true; bin.receiveShadow = true;
      obj.add(bin);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.1, 1.9), matMetal);
      lid.position.set(0, 1.1, 0);
      obj.add(lid);
      aabb = { min: new THREE.Vector3(x-0.65, 0, z-1.0), max: new THREE.Vector3(x+0.65, 1.6, z+1.0) };
      destructible = true; health = 80;
    }

    obj.position.set(x, 0, z);
    group.add(obj);
    this.meshes.push(obj);

    if (aabb) {
      this.colliders.push({ min: aabb.min, max: aabb.max, type: 'cover' });
      this.coverObjects.push({ mesh: obj, position: obj.position.clone(), type, health });
    }
    if (destructible) {
      this.destructibles.push({ mesh: obj, aabb, health, type, position: obj.position.clone() });
    }
  }

  /* ================= CAPTURE MARKER ================= */

  _addCaptureMarker(group, pos, name) {
    const marker = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.4, 16), new THREE.MeshStandardMaterial({ color: 0xffcc00 }));
    base.position.set(0, 0.2, 0);
    base.receiveShadow = true;
    marker.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3, 8), matMetal);
    pole.position.set(0, 1.7, 0);
    marker.add(pole);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1, 0.1), new THREE.MeshStandardMaterial({ color: 0xff4444 }));
    flag.position.set(0, 3.2, 0.06);
    marker.add(flag);
    marker.position.copy(pos);
    group.add(marker);
    this.meshes.push(marker);
    return marker;
  }

  /* ================= SMALL TDM MAP ================= */

  buildTDMMap() {
    // Reset accumulators
    this.meshes = []; this.colliders = []; this.captureZones = [];
    this.spawnPoints = { teamA: [], teamB: [] };
    this.coverObjects = []; this.destructibles = [];

    const group = new THREE.Group();
    const size = 90;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), matGrass);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    group.add(ground); this.meshes.push(ground);
    this.colliders.push({ min: new THREE.Vector3(-size/2,-0.1,-size/2), max: new THREE.Vector3(size/2,0.1,size/2), type:'ground' });

    // warehouse building center
    const wh = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.BoxGeometry(34, 12, 22), matConcrete);
    shell.position.set(0, 6, 0); shell.receiveShadow=true; shell.castShadow=true;
    wh.add(shell);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(36, 1, 24), matConcreteDark);
    roof.position.set(0, 12.6, 0); roof.receiveShadow=true; roof.castShadow=true;
    wh.add(roof);
    // big doors
    const door = new THREE.Mesh(new THREE.BoxGeometry(6, 5, 0.2), matMetal);
    door.position.set(0, 2.5, 11.1); door.castShadow=true; door.receiveShadow=true;
    wh.add(door);
    const door2 = door.clone(); door2.position.set(0, 2.5, -11.1); door2.rotation.y=Math.PI;
    wh.add(door2);
    wh.position.set(0,0,0);
    group.add(wh); this.meshes.push(wh);
    this.colliders.push({ min: new THREE.Vector3(-17, 0, -11), max: new THREE.Vector3(17, 12, 11), type:'building' });

    // cover
    for (let i = 0; i < 18; i++) {
      const ang = Math.random() * Math.PI * 2;
      const r = 14 + Math.random() * 30;
      const x = Math.sin(ang) * r;
      const z = Math.cos(ang) * r;
      const type = ['crate','barrier','sandbag','dumpster'][Math.floor(Math.random()*4)];
      this._addCover(group, x, z, type);
    }

    // capture points (domination style 3)
    const cz = [
      { pos: new THREE.Vector3(-30,0,0), name:'A' },
      { pos: new THREE.Vector3(0,0,0), name:'B' },
      { pos: new THREE.Vector3(30,0,0), name:'C' },
    ];
    cz.forEach((c,i)=>{
      const zone = this._addCaptureMarker(group, c.pos, c.name);
      this.captureZones.push({ id:'cp'+i, name:c.name, position:c.pos, radius:10, team:'neutral', progress:0 });
    });

    this.spawnPoints.teamA = [new THREE.Vector3(-42,2,-42), new THREE.Vector3(-45,2,20)];
    this.spawnPoints.teamB = [new THREE.Vector3(42,2,42), new THREE.Vector3(45,2,-20)];
    this.spawnPoints.center = new THREE.Vector3(0,2,0);

    return { group, colliders: this.colliders, captureZones: this.captureZones, spawnPoints: this.spawnPoints };
  }

  /* ================= TRAINING RANGE ================= */

  buildTrainingMap() {
    this.meshes = []; this.colliders = []; this.captureZones = [];
    this.spawnPoints = { teamA: [], teamB: [] };
    this.coverObjects = []; this.destructibles = [];

    const group = new THREE.Group();
    const size = 120;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), matGrass);
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
    group.add(ground); this.meshes.push(ground);
    this.colliders.push({ min: new THREE.Vector3(-size/2,-0.1,-size/2), max: new THREE.Vector3(size/2,0.1,size/2), type:'ground' });

    // shooting lane targets downrange
    const start = new THREE.Vector3(0,2,-45);
    for (let i = 0; i < 8; i++) {
      const x = -12 + i * 3.5;
      const z = 35 + i * 0;
      const target = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.6, 0.2), new THREE.MeshStandardMaterial({ color: 0xff4444 }));
      target.position.set(x, 0.8, z); target.castShadow=true; target.receiveShadow=true;
      group.add(target); this.meshes.push(target);
      this.destructibles.push({ mesh: target, health: 30, type: 'target', position: target.position.clone() });
      this.colliders.push({ min: target.position.clone().add(new THREE.Vector3(-0.4,0,-0.1)), max: target.position.clone().add(new THREE.Vector3(0.4,1.6,0.1)), type:'target' });
    }

    // cover obstacles
    for (let i = 0; i < 10; i++) {
      const x = -25 + i * 5;
      const z = 10;
      this._addCover(group, x, z, ['barrier','crate'][i%2]);
    }

    // vehicle test pad
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), matConcrete);
    pad.rotation.x = -Math.PI / 2; pad.position.set(20, 0.02, -20);
    group.add(pad); this.meshes.push(pad);

    this.spawnPoints.center = new THREE.Vector3(0, 2, -45);
    this.spawnPoints.teamA = [new THREE.Vector3(0,2,-45)];
    this.spawnPoints.teamB = [new THREE.Vector3(5,2,-45)];

    return { group, colliders: this.colliders, captureZones: [], spawnPoints: this.spawnPoints };
  }
}
