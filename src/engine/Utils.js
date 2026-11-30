/**
 * Utils.js - Shared math and helper utilities
 */

export const Utils = {
  // Clamp a value between min and max
  clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  },

  // Linear interpolate
  lerp(a, b, t) {
    return a + (b - a) * t;
  },

  // Smoothstep interpolation
  smoothstep(a, b, t) {
    t = this.clamp(t, 0, 1);
    return a + (b - a) * t * t * (3 - 2 * t);
  },

  // Map a value from one range to another
  map(v, aMin, aMax, bMin, bMax) {
    return bMin + ((v - aMin) / (aMax - aMin)) * (bMax - bMin);
  },

  // Degrees to radians
  degToRad(d) {
    return d * (Math.PI / 180);
  },

  // Radians to degrees
  radToDeg(r) {
    return r * (180 / Math.PI);
  },

  // Wrap angle to [-PI, PI]
  wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  },

  // Distance squared between two points (2D or 3D)
  distSq(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const dz = a.z !== undefined ? a.z - b.z : 0;
    return dx * dx + dy * dy + dz * dz;
  },

  dist(a, b) {
    return Math.sqrt(this.distSq(a, b));
  },

  // Generate a seeded pseudo-random number (simple xorshift)
  createRNG(seed) {
    let s = seed >>> 0;
    return () => {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return (s >>> 0) / 0xffffffff;
    };
  },

  // Random in range [min, max]
  randomRange(min, max, rng = Math) {
    return min + (rng.random ? rng.random() : Math.random()) * (max - min);
  },

  // Create a canvas texture with a colored pattern (procedural, no external assets)
  makeColorTexture(width, height, color1, color2, pattern = 'checker') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = color1;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = color2;
    const cell = Math.max(1, Math.floor(width / 8));
    if (pattern === 'checker') {
      for (let y = 0; y < height; y += cell) {
        for (let x = 0; x < width; x += cell) {
          if (((x / cell) + (y / cell)) % 2 === 0) {
            ctx.fillRect(x, y, cell, cell);
          }
        }
      }
    } else if (pattern === 'noise') {
      for (let y = 0; y < height; y += 2) {
        for (let x = 0; x < width; x += 2) {
          if (Math.random() > 0.5) {
            ctx.fillRect(x, y, 2, 2);
          }
        }
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  },

  // Make a concrete-looking texture
  makeConcreteTexture(size = 256) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    // Base concrete gray
    ctx.fillStyle = '#8c8c8c';
    ctx.fillRect(0, 0, size, size);

    // Add darker speckles
    ctx.fillStyle = '#6b6b6b';
    for (let i = 0; i < 400; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 1 + Math.random() * 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Add lighter speckles
    ctx.fillStyle = '#adadad';
    for (let i = 0; i < 200; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 0.5 + Math.random() * 1.5;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  },

  // Make a grass texture
  makeGrassTexture(size = 256) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#4a6741';
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = '#3d5233';
    for (let i = 0; i < 600; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 0.5 + Math.random() * 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  },

  // Make a metal texture
  makeMetalTexture(size = 256) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, size, 0);
    grad.addColorStop(0, '#7a7a7a');
    grad.addColorStop(0.5, '#b0b0b0');
    grad.addColorStop(1, '#7a7a7a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = '#4a4a4a';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(0, Math.random() * size);
      ctx.lineTo(size, Math.random() * size);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  },

  // Make a wood texture
  makeWoodTexture(size = 256) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#8b5a2b';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = '#5d3a1a';
    ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const y = Math.random() * size;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.3, y + 20, size * 0.7, y - 20, size, y);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  },

  // Build an AABB {min, max} from a Three.js Object3D
  getAABB(obj) {
    const box = new THREE.Box3().setFromObject(obj);
    return { min: box.min.clone(), max: box.max.clone() };
  },

  // AABB vs AABB intersection
  aabbIntersect(a, b) {
    return (
      a.min.x <= b.max.x && a.max.x >= b.min.x &&
      a.min.y <= b.max.y && a.max.y >= b.min.y &&
      a.min.z <= b.max.z && a.max.z >= b.min.z
    );
  },

  // Ray vs AABB intersection (returns distance or null)
  rayAABB(origin, dir, box) {
    let tmin = -Infinity, tmax = Infinity;
    const invDir = new THREE.Vector3(
      dir.x !== 0 ? 1 / dir.x : Infinity,
      dir.y !== 0 ? 1 / dir.y : Infinity,
      dir.z !== 0 ? 1 / dir.z : Infinity
    );

    for (const axis of ['x', 'y', 'z']) {
      let t1 = (box.min[axis] - origin[axis]) * invDir[axis];
      let t2 = (box.max[axis] - origin[axis]) * invDir[axis];
      if (invDir[axis] < 0) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmax < tmin) return null;
    }
    return tmin < 0 ? (tmax > 0 ? 0 : null) : tmin;
  },
};

// Expose THREE globally for convenience in this module (set by engine)
Utils.THREE = null;
