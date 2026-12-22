import * as THREE from "three";
import { WORLD, buildTracks } from "./tracks.js";
import { clamp, lerp, lerpAngle, wrapAngle } from "./utils.js";

const blocks = 6;
const block = 34;
const road = 18;
const cell = block + road;

export const CITY = { blocks, block, road, cell };

const PALETTE = [0xe7d7c3, 0xd06a52, 0x8ea2b5, 0xf0d7a2, 0x8aa37a, 0xc4a898, 0x6f8194, 0xd4874e, 0xb9c4ce, 0xa3846c];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function bounds() {
  const min = -road / 2;
  const span = blocks * cell + road;
  return { min, max: min + span, span };
}

export function createCity(scene, renderer) {
  /**
   * Create the city environment with roads, buildings, trees, and track segments.
   * Generates a procedural city layout with varying building heights, road markings,
   * street lamps, and two race tracks (Race and Drift).
   * @param {THREE.Scene} scene - The Three.js scene to add city objects to
   * @param {THREE.WebGLRenderer} renderer - The renderer for texture creation
   * @returns {Object} City instance with colliders, road segments, routes, and venues
   */
  const rng = mulberry32(42);
  const { min, max, span } = bounds();
  const colliders = [];
  const blockRects = [];
  const roadSegments = [];

  for (let k = 0; k <= blocks; k++) {
    roadSegments.push({ ax: min, az: k * cell, bx: max, bz: k * cell });
  }
  for (let i = 0; i <= blocks; i++) {
    roadSegments.push({ ax: i * cell, az: min, bx: i * cell, bz: max });
  }

  const ground = buildGround(renderer, min, span);
  scene.add(ground);

  const markings = [];
  const stripes = [];
  for (let k = 0; k <= blocks; k++) {
    for (let i = 0; i < blocks; i++) {
      const x0 = i * cell + road / 2;
      const x1 = (i + 1) * cell - road / 2;
      const z = k * cell;
      addEdge(markings, x0, z, x1, z);
      addDashes(markings, x0, z, x1, z, 0, "yellow");
      addDashes(markings, x0, z, x1, z, 4.8, "white");
      addDashes(markings, x0, z, x1, z, -4.8, "white");
      addCrosswalk(stripes, x0 + 2.05, z, true);
      addCrosswalk(stripes, x1 - 2.05, z, true);
    }
  }
  for (let i = 0; i <= blocks; i++) {
    for (let k = 0; k < blocks; k++) {
      const z0 = k * cell + road / 2;
      const z1 = (k + 1) * cell - road / 2;
      const x = i * cell;
      addEdge(markings, x, z0, x, z1);
      addDashes(markings, x, z0, x, z1, 0, "yellow");
      addDashes(markings, x, z0, x, z1, 4.8, "white");
      addDashes(markings, x, z0, x, z1, -4.8, "white");
      addCrosswalk(stripes, x, z0 + 2.05, false);
      addCrosswalk(stripes, x, z1 - 2.05, false);
    }
  }
  scene.add(buildMarkings(markings.filter((m) => m.kind === "white"), 0xf4f4f4));
  scene.add(buildMarkings(markings.filter((m) => m.kind === "yellow"), 0xe2b43a));
  scene.add(buildMarkings(stripes, 0xf7f7f5));

  const buildingSpots = [];
  for (let k = 0; k < blocks; k++) {
    for (let i = 0; i < blocks; i++) {
      const x0 = i * cell + road / 2 + 1.7;
      const x1 = (i + 1) * cell - road / 2 - 1.7;
      const z0 = k * cell + road / 2 + 1.7;
      const z1 = (k + 1) * cell - road / 2 - 1.7;
      blockRects.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0 + 3.4, d: z1 - z0 + 3.4 });
      placeLot(rng, x0, z0, x1, z1, buildingSpots);
    }
  }

  scene.add(buildBuildings(buildingSpots, colliders));
  scene.add(buildShopFronts(buildingSpots));
  scene.add(buildTrees(rng, blockRects, colliders));
  scene.add(buildStreetLamps());

  const tracks = buildTracks(scene, colliders);
  const driveSegments = roadSegments.map((seg) => ({ ...seg, half: road / 2, surface: "Road" }));
  for (const seg of tracks.segments) driveSegments.push(seg);
  const pinSegments = driveSegments.map((seg) => ({
    seg,
    len: Math.hypot(seg.bx - seg.ax, seg.bz - seg.az),
  }));
  const pinTotal = pinSegments.reduce((sum, item) => sum + item.len, 0);

  const pad = 36;
  colliders.push(
    { minX: WORLD.minX - pad, maxX: WORLD.minX, minZ: WORLD.minZ - pad, maxZ: WORLD.maxZ + pad },
    { minX: WORLD.maxX, maxX: WORLD.maxX + pad, minZ: WORLD.minZ - pad, maxZ: WORLD.maxZ + pad },
    { minX: WORLD.minX, maxX: WORLD.maxX, minZ: WORLD.minZ - pad, maxZ: WORLD.minZ },
    { minX: WORLD.minX, maxX: WORLD.maxX, minZ: WORLD.maxZ, maxZ: WORLD.maxZ + pad },
  );

  return {
    colliders,
    blockRects,
    roadSegments,
    routes: tracks.routes,
    venues: tracks.venues,
    road,
    spawn: { x: 3 * cell, z: 3 * cell },
    min,
    max,
    closestRoad(x, z) {
      let best = null;
      let bestD = Infinity;
      for (const seg of driveSegments) {
        const sx = seg.bx - seg.ax;
        const sz = seg.bz - seg.az;
        const len2 = sx * sx + sz * sz || 1;
        let t = ((x - seg.ax) * sx + (z - seg.az) * sz) / len2;
        t = Math.max(0, Math.min(1, t));
        const px = seg.ax + sx * t;
        const pz = seg.az + sz * t;
        const d = (px - x) ** 2 + (pz - z) ** 2;
        if (d < bestD) {
          bestD = d;
          best = { x: px, z: pz, sx, sz, dist: Math.sqrt(d), half: seg.half, surface: seg.surface };
        }
      }
      return best;
    },
    distanceToRoad(x, z) {
      return this.closestRoad(x, z).dist;
    },
    nearestRoadPoint(x, z, vx = 0, vz = 0) {
      const best = this.closestRoad(x, z);
      let yaw = Math.atan2(best.sx, best.sz);
      if (vx * vx + vz * vz > 1) {
        const facing = Math.atan2(vx, vz);
        if (Math.abs(wrapAngle(facing - yaw)) > Math.PI / 2) yaw = wrapAngle(yaw + Math.PI);
      }
      return { x: best.x, z: best.z, yaw };
    },
    randomRoadPoint(avoidX, avoidZ, minDist) {
      for (let n = 0; n < 40; n++) {
        let pick = Math.random() * pinTotal;
        let seg = pinSegments[0].seg;
        for (const item of pinSegments) {
          pick -= item.len;
          if (pick <= 0) {
            seg = item.seg;
            break;
          }
        }
        const t = 0.15 + Math.random() * 0.7;
        const x = seg.ax + (seg.bx - seg.ax) * t;
        const z = seg.az + (seg.bz - seg.az) * t;
        if (Math.hypot(x - avoidX, z - avoidZ) >= minDist) return { x, z };
      }
      const seg = pinSegments[0].seg;
      return { x: (seg.ax + seg.bx) / 2, z: (seg.az + seg.bz) / 2 };
    },
  };
}

const SHOP_COLORS = [0xc4554a, 0xd7a441, 0x3d6e8a, 0x6a8f62, 0x8a5a78, 0xc47a4a];

function buildShopFronts(spots) {
  const shops = spots.filter((spot) => !spot.roof);
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.04 });
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, shops.length));
  mesh.count = shops.length;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  shops.forEach((spot, index) => {
    const h = Math.min(3.3, spot.h * 0.42);
    dummy.position.set(spot.x, h / 2 + 0.04, spot.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(spot.w * 1.03, h, spot.d * 1.03);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
    color.set(SHOP_COLORS[index % SHOP_COLORS.length]);
    mesh.setColorAt(index, color);
  });
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

function buildStreetLamps() {
  const points = [];
  const edge = road / 2 + 0.65;
  for (let k = 0; k <= blocks; k++) {
    const sides = k === 0 ? [1] : k === blocks ? [-1] : [1, -1];
    for (let i = 0; i < blocks; i++) {
      const x = i * cell + cell / 2;
      for (const side of sides) points.push({ x, z: k * cell + side * edge });
    }
  }
  for (let i = 0; i <= blocks; i++) {
    const sides = i === 0 ? [1] : i === blocks ? [-1] : [1, -1];
    for (let k = 0; k < blocks; k++) {
      const z = k * cell + cell / 2;
      for (const side of sides) points.push({ x: i * cell + side * edge, z });
    }
  }
  const group = new THREE.Group();
  const poleGeo = new THREE.CylinderGeometry(0.07, 0.09, 4.4, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2c3138, roughness: 0.7, metalness: 0.35 });
  const poles = new THREE.InstancedMesh(poleGeo, poleMat, points.length);
  const headGeo = new THREE.SphereGeometry(0.16, 8, 6);
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff1cc,
    emissive: 0xffc56a,
    emissiveIntensity: 1.4,
    roughness: 0.35,
  });
  const heads = new THREE.InstancedMesh(headGeo, headMat, points.length);
  const dummy = new THREE.Object3D();
  points.forEach((point, index) => {
    dummy.position.set(point.x, 2.2, point.z);
    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    poles.setMatrixAt(index, dummy.matrix);
    dummy.position.set(point.x, 4.45, point.z);
    dummy.updateMatrix();
    heads.setMatrixAt(index, dummy.matrix);
  });
  group.add(poles, heads);
  return group;
}

function placeLot(rng, x0, z0, x1, z1, spots) {
  const bw = x1 - x0;
  const bd = z1 - z0;
  const gap = 1.6;
  const leftW = bw * (0.4 + rng() * 0.18);
  const rightW = bw - leftW - gap;
  const leftD = bd * (0.68 + rng() * 0.28);
  const rightD = bd * (0.52 + rng() * 0.4);
  const leftZ = z0 + (bd - leftD) * rng() + leftD / 2;
  const rightZ = z0 + (bd - rightD) * rng() + rightD / 2;
  const colorA = PALETTE[(rng() * PALETTE.length) | 0];
  const colorB = PALETTE[(rng() * PALETTE.length) | 0];
  pushBuilding(spots, x0 + leftW / 2, leftZ, leftW, leftD, heightFor(rng), colorA);
  pushBuilding(spots, x0 + leftW + gap + rightW / 2, rightZ, rightW, rightD, heightFor(rng), colorB);
}

function heightFor(rng) {
  if (rng() > 0.84) return 22 + rng() * 16;
  return 5 + rng() * 18;
}

function pushBuilding(spots, x, z, w, d, h, color) {
  spots.push({ x, z, w, d, h, color, roof: false });
  if (h > 16) {
    spots.push({
      x,
      z,
      w: w * 0.62,
      d: d * 0.62,
      h: h * 0.28,
      color,
      roof: true,
      base: h,
    });
  }
}

function buildBuildings(spots, colliders) {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({
    map: windowTexture(),
    roughness: 0.86,
    metalness: 0.02,
  });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <uv_vertex>",
      `#include <uv_vertex>
      #ifdef USE_INSTANCING
        vMapUv *= vec2(max(instanceMatrix[0][0], instanceMatrix[2][2]) / 8.0, instanceMatrix[1][1] / 6.0);
      #endif`,
    );
  };
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  spots.forEach((spot, index) => {
    const y = spot.roof ? spot.base + spot.h / 2 : spot.h / 2 + 0.02;
    dummy.position.set(spot.x, y, spot.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(spot.w, spot.h, spot.d);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
    color.set(spot.color);
    if (spot.roof) color.multiplyScalar(0.8);
    mesh.setColorAt(index, color);
    if (!spot.roof) {
      colliders.push({
        minX: spot.x - spot.w / 2,
        maxX: spot.x + spot.w / 2,
        minZ: spot.z - spot.d / 2,
        maxZ: spot.z + spot.d / 2,
      });
    }
  });
  mesh.instanceColor.needsUpdate = true;
  return mesh;
}

function buildTrees(rng, blockRects, colliders) {
  const trunks = [];
  const crowns = [];
  for (const lot of blockRects) {
    for (let n = 0; n < 3; n++) {
      const x = lot.x + (rng() - 0.5) * lot.w * 0.72;
      const z = lot.z + (rng() - 0.5) * lot.d * 0.72;
      const blocked = colliders.some(
        (box) => x > box.minX - 1.1 && x < box.maxX + 1.1 && z > box.minZ - 1.1 && z < box.maxZ + 1.1,
      );
      if (blocked) continue;
      const s = 0.75 + rng() * 0.7;
      trunks.push({ x, z, s });
      crowns.push({ x, z, s, h: 1.5 + rng() * 0.8 });
    }
  }
  const group = new THREE.Group();
  group.add(instancedColumns(trunks, 0.18, 1.35, 0x6d5138, (t) => t.s * 1.35 / 2));
  group.add(instancedCones(crowns));
  return group;
}

function instancedColumns(items, radius, height, color, yAt) {
  const geo = new THREE.CylinderGeometry(radius, radius, height, 6);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  mesh.count = items.length;
  mesh.castShadow = true;
  const dummy = new THREE.Object3D();
  items.forEach((item, index) => {
    dummy.position.set(item.x, yAt(item), item.z);
    dummy.scale.set(item.s, item.s, item.s);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  });
  return mesh;
}

function instancedCones(items) {
  const geo = new THREE.ConeGeometry(1.15, 2.6, 7);
  const mat = new THREE.MeshStandardMaterial({ color: 0x3f6b45, roughness: 0.85 });
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  mesh.count = items.length;
  mesh.castShadow = true;
  const dummy = new THREE.Object3D();
  items.forEach((item, index) => {
    dummy.position.set(item.x, 2.65 * item.s, item.z);
    dummy.scale.set(item.s, item.s, item.s);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  });
  return mesh;
}

function addEdge(records, x0, z0, x1, z1) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 1) return;
  const ux = dx / len;
  const uz = dz / len;
  const rx = uz;
  const rz = -ux;
  const off = road / 2 - 0.55;
  const yaw = Math.atan2(ux, uz);
  for (const side of [off, -off]) {
    records.push({
      kind: "white",
      x: (x0 + x1) / 2 + rx * side,
      z: (z0 + z1) / 2 + rz * side,
      yaw,
      len,
      width: 0.16,
    });
  }
}

function addDashes(records, x0, z0, x1, z1, offset, kind) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  const ux = dx / len;
  const uz = dz / len;
  const rx = uz;
  const rz = -ux;
  const yaw = Math.atan2(ux, uz);
  const dashLen = 2.15;
  const period = 6.5;
  for (let d = 1.4; d + dashLen < len - 0.4; d += period) {
    const mid = d + dashLen / 2;
    records.push({
      kind,
      x: x0 + ux * mid + rx * offset,
      z: z0 + uz * mid + rz * offset,
      yaw,
      len: dashLen,
      width: kind === "yellow" ? 0.18 : 0.14,
    });
  }
}

function addCrosswalk(records, x, z, alongX) {
  const across = road - 2.4;
  for (let s = 0; s < 5; s++) {
    const shift = (s - 2) * 0.86;
    records.push({
      kind: "white",
      x: alongX ? x + shift : x,
      z: alongX ? z : z + shift,
      yaw: alongX ? 0 : Math.PI / 2,
      len: across,
      width: 0.42,
    });
  }
}

function buildMarkings(records, color) {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.78,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, records.length));
  mesh.count = records.length;
  mesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  records.forEach((rec, index) => {
    dummy.position.set(rec.x, 0.045, rec.z);
    dummy.rotation.set(0, rec.yaw, 0);
    dummy.scale.set(rec.width, 0.02, rec.len);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  });
  return mesh;
}

function buildGround(renderer, min, span) {
  const size = 2048;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const xOf = (x) => ((x - min) / span) * size;
  const yOf = (z) => ((z - min) / span) * size;

  ctx.fillStyle = "#c9bfb2";
  ctx.fillRect(0, 0, size, size);

  for (let k = 0; k < blocks; k++) {
    for (let i = 0; i < blocks; i++) {
      const x0 = i * cell + road / 2;
      const z0 = k * cell + road / 2;
      ctx.fillStyle = (i + k) % 2 === 0 ? "#b7b1a6" : "#c2b8ab";
      ctx.fillRect(xOf(x0), yOf(z0), xOf(x0 + block) - xOf(x0), yOf(z0 + block) - yOf(z0));
    }
  }

  ctx.fillStyle = "#b7aea2";
  paintRoads(ctx, xOf, yOf, road + 2.2);
  ctx.fillStyle = "#2c3138";
  paintRoads(ctx, xOf, yOf, road);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const geo = new THREE.PlaneGeometry(span, span);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.96, metalness: 0 }),
  );
  mesh.position.set(min + span / 2, 0, min + span / 2);
  mesh.receiveShadow = true;
  return mesh;
}

function paintRoads(ctx, xOf, yOf, width) {
  const { min, max } = bounds();
  const half = width / 2;
  for (let i = 0; i <= blocks; i++) {
    const x = i * cell;
    ctx.fillRect(xOf(x - half), yOf(min), xOf(x + half) - xOf(x - half), yOf(max) - yOf(min));
  }
  for (let k = 0; k <= blocks; k++) {
    const z = k * cell;
    ctx.fillRect(xOf(min), yOf(z - half), xOf(max) - xOf(min), yOf(z + half) - yOf(z - half));
  }
}

function windowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 6; y < 64; y += 14) {
    for (let x = 6; x < 64; x += 14) {
      const lit = ((x * 3 + y * 5) % 17) > 11;
      ctx.fillStyle = lit ? "#ffe1a8" : "#24303a";
      ctx.fillRect(x, y, 8, 10);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export function resolveCapsule(x, z, yaw, vx, vz, colliders, radius = 0.95, halfLen = 1.45) {
  let kick = 0;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  for (let pass = 0; pass < 3; pass++) {
    for (const end of [halfLen, -halfLen]) {
      const hit = deepestHit(x + fx * end, z + fz * end, radius, colliders);
      if (!hit) continue;
      x += hit.nx * hit.pen;
      z += hit.nz * hit.pen;
      const vn = vx * hit.nx + vz * hit.nz;
      if (vn < 0) {
        vx -= vn * hit.nx;
        vz -= vn * hit.nz;
        kick = Math.max(kick, -vn);
      }
    }
  }
  return { x, z, vx, vz, kick };
}

function deepestHit(px, pz, radius, colliders) {
  let best = null;
  for (const box of colliders) {
    const hit = circleHit(px, pz, radius, box);
    if (hit && (!best || hit.pen > best.pen)) best = hit;
  }
  return best;
}

function circleHit(px, pz, radius, box) {
  if (box.hx != null) return circleHitObb(px, pz, radius, box);
  const cx = Math.min(Math.max(px, box.minX), box.maxX);
  const cz = Math.min(Math.max(pz, box.minZ), box.maxZ);
  const dx = px - cx;
  const dz = pz - cz;
  const distSq = dx * dx + dz * dz;
  if (distSq >= radius * radius) return null;
  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    return { nx: dx / dist, nz: dz / dist, pen: radius - dist };
  }
  const left = px - box.minX;
  const right = box.maxX - px;
  const down = pz - box.minZ;
  const up = box.maxZ - pz;
  const minPen = Math.min(left, right, down, up);
  if (minPen === left) return { nx: -1, nz: 0, pen: left + radius };
  if (minPen === right) return { nx: 1, nz: 0, pen: right + radius };
  if (minPen === down) return { nx: 0, nz: -1, pen: down + radius };
  return { nx: 0, nz: 1, pen: up + radius };
}

export function segmentCast(ax, az, bx, bz, colliders, pad = 0.55) {
  let best = null;
  for (const box of colliders) {
    const t = segmentAabb(ax, az, bx, bz, box, pad);
    if (t === null) continue;
    if (best === null || t < best) best = t;
  }
  return best;
}

function circleHitObb(px, pz, radius, box) {
  const dx = px - box.cx;
  const dz = pz - box.cz;
  const rightX = Math.cos(box.yaw);
  const rightZ = -Math.sin(box.yaw);
  const fwdX = Math.sin(box.yaw);
  const fwdZ = Math.cos(box.yaw);
  const localX = dx * rightX + dz * rightZ;
  const localZ = dx * fwdX + dz * fwdZ;
  const hit = circleHit(localX, localZ, radius, { minX: -box.hx, maxX: box.hx, minZ: -box.hz, maxZ: box.hz });
  if (!hit) return null;
  return {
    nx: rightX * hit.nx + fwdX * hit.nz,
    nz: rightZ * hit.nx + fwdZ * hit.nz,
    pen: hit.pen,
  };
}

function segmentAabb(ax, az, bx, bz, box, pad) {
  if (box.hx != null) {
    const dx = ax - box.cx;
    const dz = az - box.cz;
    const ex = bx - box.cx;
    const ez = bz - box.cz;
    const rightX = Math.cos(box.yaw);
    const rightZ = -Math.sin(box.yaw);
    const fwdX = Math.sin(box.yaw);
    const fwdZ = Math.cos(box.yaw);
    return segmentAabb(
      dx * rightX + dz * rightZ,
      dx * fwdX + dz * fwdZ,
      ex * rightX + ez * rightZ,
      ex * fwdX + ez * fwdZ,
      { minX: -box.hx, maxX: box.hx, minZ: -box.hz, maxZ: box.hz },
      pad,
    );
  }
  const minX = box.minX - pad;
  const maxX = box.maxX + pad;
  const minZ = box.minZ - pad;
  const maxZ = box.maxZ + pad;
  const dx = bx - ax;
  const dz = bz - az;
  let t0 = 0;
  let t1 = 1;
  const slabs = [
    [dx, ax, minX, maxX],
    [dz, az, minZ, maxZ],
  ];
  for (const [delta, origin, minV, maxV] of slabs) {
    if (Math.abs(delta) < 1e-8) {
      if (origin < minV || origin > maxV) return null;
      continue;
    }
    let ta = (minV - origin) / delta;
    let tb = (maxV - origin) / delta;
    if (ta > tb) {
      const swap = ta;
      ta = tb;
      tb = swap;
    }
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
    if (t0 > t1) return null;
  }
  return t0;
}
