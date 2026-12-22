import * as THREE from "three";

export const WORLD = { minX: -480, maxX: 780, minZ: -80, maxZ: 420 };

const RACE = [
  { x: -110, z: 52 },
  { x: -55, z: 52 },
  { x: 0, z: 52 },
  { x: 55, z: 52 },
  { x: 110, z: 52 },
  { x: 142, z: 30 },
  { x: 154, z: -8 },
  { x: 136, z: -40 },
  { x: 96, z: -54 },
  { x: 50, z: -50 },
  { x: 18, z: -34 },
  { x: -16, z: -50 },
  { x: -62, z: -52 },
  { x: -108, z: -36 },
  { x: -136, z: -4 },
  { x: -128, z: 30 },
];

const DRIFT = [
  { x: -70, z: -48 },
  { x: -70, z: 0 },
  { x: -70, z: 48 },
  { x: -36, z: 78 },
  { x: 16, z: 92 },
  { x: 68, z: 80 },
  { x: 108, z: 46 },
  { x: 122, z: 4 },
  { x: 104, z: -38 },
  { x: 62, z: -68 },
  { x: 12, z: -80 },
  { x: -32, z: -68 },
];

export function buildTracks(scene, colliders) {
  const group = new THREE.Group();
  const segments = [];
  const routes = [];

  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD.maxX - WORLD.minX, WORLD.maxZ - WORLD.minZ),
    new THREE.MeshStandardMaterial({ color: 0x87936c, roughness: 1, metalness: 0 }),
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.set((WORLD.minX + WORLD.maxX) / 2, -0.02, (WORLD.minZ + WORLD.maxZ) / 2);
  apron.receiveShadow = true;
  scene.add(apron);

  const race = placeLoop(group, colliders, segments, routes, {
    name: "Race",
    mapColor: "#e15b48",
    asphalt: 0x2a2e33,
    curbA: 0xd24b3c,
    curbB: 0xf4f4f4,
    barrier: 0xd7dbe0,
    half: 8,
    ox: -200,
    oz: 104,
    points: RACE,
    gateLocal: { x: 110, z: 52 },
    centerLine: true,
  });
  const drift = placeLoop(group, colliders, segments, routes, {
    name: "Drift",
    mapColor: "#f0a03a",
    asphalt: 0x3a342c,
    curbA: 0xe07a2f,
    curbB: 0xf4f4f4,
    barrier: 0xd86a28,
    half: 12,
    ox: 558,
    oz: 156,
    points: DRIFT,
    gateLocal: { x: -70, z: 0 },
    centerLine: false,
    cones: true,
  });

  addDriftPad(group, segments, routes, {
    x: 424,
    z: 156,
    w: 146,
    d: 124,
    asphalt: 0x3a342c,
    mapColor: "#f0a03a",
  });

  addAccess(group, segments, routes, {
    name: "Race",
    mapColor: "#e15b48",
    half: 8,
    from: { x: 0, z: 156 },
    gate: race.gate,
  });
  addAccess(group, segments, routes, {
    name: "Drift",
    mapColor: "#f0a03a",
    half: 9,
    from: { x: 312, z: 156 },
    gate: drift.gate,
  });

  addSign(group, "RACE", "#c4473a", -36, 176, -Math.PI / 2);
  addSign(group, "DRIFT", "#d86a28", 336, 176, Math.PI / 2);
  addGrandstand(group, colliders, -240, 174);

  scene.add(group);
  return {
    segments,
    routes,
    venues: {
      race: { x: race.gate.x, z: race.gate.z, yaw: race.yaw },
      drift: { x: drift.gate.x, z: drift.gate.z, yaw: drift.yaw },
    },
  };
}

function placeLoop(group, colliders, segments, routes, spec) {
  const points = smoothClosed(spec.points, 5).map((point) => ({
    x: point.x + spec.ox,
    z: point.z + spec.oz,
  }));
  const dense = dedupe(points, 2.4);
  const gate = nearest(dense, spec.gateLocal.x + spec.ox, spec.gateLocal.z + spec.oz);
  const yaw = tangentYaw(dense, gate.index);

  addRibbon(group, dense, spec.half, 0.035, spec.asphalt, true);
  addCurbs(group, dense, spec.half + 0.08, spec.half + 1.15, 0.05, spec.curbA, spec.curbB, true);
  addLines(group, dense, spec.half - 0.7, 0.16, false, true);
  if (spec.centerLine) addLines(group, dense, 0, 0.16, true, true);
  addBarriers(group, colliders, dense, spec.half, gate.point, spec.barrier, true);
  addTrees(group, dense, spec.half, gate.point);
  if (spec.cones) addCones(group, dense, spec.half);
  const alongX = Math.sin(yaw);
  const alongZ = Math.cos(yaw);
  const startX = gate.point.x + alongX * 24;
  const startZ = gate.point.z + alongZ * 24;
  addGantry(group, startX, startZ, yaw, spec.half, spec.name.toUpperCase(), spec.curbA);
  addStartLine(group, startX, startZ, yaw, spec.half * 2 - 0.8);

  pushSegments(segments, dense, spec.half, spec.name, true);
  routes.push({ color: spec.mapColor, half: spec.half, points: dense, closed: true });
  return { gate: gate.point, yaw };
}

function addDriftPad(group, segments, routes, spec) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.w, spec.d),
    new THREE.MeshStandardMaterial({
      color: spec.asphalt,
      roughness: 0.93,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(spec.x, 0.045, spec.z);
  mesh.receiveShadow = true;
  group.add(mesh);

  segments.push(
    { ax: spec.x - spec.w / 2, az: spec.z, bx: spec.x + spec.w / 2, bz: spec.z, half: spec.d / 2, surface: "Drift" },
    { ax: spec.x, az: spec.z - spec.d / 2, bx: spec.x, bz: spec.z + spec.d / 2, half: spec.w / 2, surface: "Drift" },
  );
  routes.push({
    color: spec.mapColor,
    half: 5,
    closed: true,
    points: [
      { x: spec.x - spec.w / 2, z: spec.z - spec.d / 2 },
      { x: spec.x + spec.w / 2, z: spec.z - spec.d / 2 },
      { x: spec.x + spec.w / 2, z: spec.z + spec.d / 2 },
      { x: spec.x - spec.w / 2, z: spec.z + spec.d / 2 },
    ],
  });

  const spots = [];
  const ring = Math.min(spec.w, spec.d) * 0.28;
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    spots.push({ x: spec.x + Math.cos(angle) * ring, z: spec.z + Math.sin(angle) * ring });
  }
  const geo = new THREE.ConeGeometry(0.32, 0.78, 7);
  const mat = new THREE.MeshStandardMaterial({ color: 0xf08a24, roughness: 0.62 });
  const cones = new THREE.InstancedMesh(geo, mat, spots.length);
  cones.castShadow = true;
  const dummy = new THREE.Object3D();
  spots.forEach((spot, index) => {
    dummy.position.set(spot.x, 0.39, spot.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    cones.setMatrixAt(index, dummy.matrix);
  });
  group.add(cones);
}

function addAccess(group, segments, routes, spec) {
  const dirx = spec.gate.x - spec.from.x;
  const dirz = spec.gate.z - spec.from.z;
  const len = Math.hypot(dirx, dirz) || 1;
  const end = {
    x: spec.gate.x - (dirx / len) * 5,
    z: spec.gate.z - (dirz / len) * 5,
  };
  const visual = [spec.from, end];
  addRibbon(group, visual, spec.half, 0.035, 0x2a2e33, false);
  addLines(group, visual, spec.half - 0.55, 0.16, false, false);
  addChevrons(group, visual, spec.name === "Drift" ? 0xf0a03a : 0xe15b48);
  segments.push({
    ax: spec.from.x,
    az: spec.from.z,
    bx: spec.gate.x,
    bz: spec.gate.z,
    half: spec.half,
    surface: spec.name,
  });
  routes.push({ color: spec.mapColor, half: spec.half, points: [spec.from, spec.gate], closed: false });
}

function addGrandstand(group, colliders, x, z) {
  const seat = new THREE.MeshStandardMaterial({ color: 0x4e5964, roughness: 0.8 });
  const stripe = new THREE.MeshStandardMaterial({ color: 0xc4473a, roughness: 0.7 });
  [1.3, 2.2, 3.1].forEach((height, index) => {
    const depth = 3.4;
    const zz = z + index * 3.15;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(18, height, depth), index === 2 ? stripe : seat);
    mesh.position.set(x, height / 2, zz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    colliders.push({ minX: x - 9, maxX: x + 9, minZ: zz - depth / 2, maxZ: zz + depth / 2 });
  });
}

function addSign(group, text, color, x, z, yaw) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 512, 160);
  ctx.fillStyle = "#fff8ef";
  ctx.font = "700 78px Bahnschrift, Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 256, 82);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(8.2, 2.55),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.62 }),
  );
  board.position.set(x, 3.5, z);
  board.rotation.y = yaw;
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2c3138, roughness: 0.7, metalness: 0.3 });
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.1, 3.5, 6);
  const left = new THREE.Mesh(poleGeo, poleMat);
  const right = new THREE.Mesh(poleGeo, poleMat);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  left.position.set(x - rightX * 3.4, 1.75, z - rightZ * 3.4);
  right.position.set(x + rightX * 3.4, 1.75, z + rightZ * 3.4);
  group.add(board, left, right);
}

function addGantry(group, x, z, yaw, half, text, accent) {
  const span = half * 2 + 0.6;
  const metal = new THREE.MeshStandardMaterial({ color: 0x23272c, roughness: 0.45, metalness: 0.55 });
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.42, 5.6, 0.42), metal);
    post.position.set(x + rightX * side * (half + 0.15), 2.8, z + rightZ * side * (half + 0.15));
    post.castShadow = true;
    group.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(span, 0.38, 0.55), metal);
  beam.position.set(x, 5.45, z);
  beam.rotation.y = yaw;
  beam.castShadow = true;
  group.add(beam);

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#" + new THREE.Color(accent).getHexString();
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = "#fff8ef";
  ctx.font = "700 72px Bahnschrift, Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 256, 66);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(span * 0.62, 1.35),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.55 }),
  );
  sign.position.set(x - Math.sin(yaw) * 0.42, 5.45, z - Math.cos(yaw) * 0.42);
  sign.rotation.y = yaw + Math.PI;
  group.add(sign);
}

function addStartLine(group, x, z, yaw, width) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 32;
  const ctx = canvas.getContext("2d");
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#f7f7f7" : "#9aa3ad";
    ctx.fillRect(i * 16, 0, 16, 32);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(width, 2.4),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
  );
  line.rotation.x = -Math.PI / 2;
  line.receiveShadow = true;
  const holder = new THREE.Group();
  holder.add(line);
  holder.position.set(x, 0.08, z);
  holder.rotation.y = yaw;
  group.add(holder);
}

function addRibbon(parent, points, half, y, color, closed) {
  const positions = ribbonPositions(points, half, y, closed);
  if (!positions.length) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.94,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  mesh.receiveShadow = true;
  parent.add(mesh);
}

function addCurbs(parent, points, inner, outer, y, colorA, colorB, closed) {
  const positions = [];
  const colors = [];
  const count = spanCount(points, closed);
  const paintA = new THREE.Color(colorA);
  const paintB = new THREE.Color(colorB);
  for (const side of [1, -1]) {
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % points.length;
      const paint = ((i / 3) | 0) % 2 === 0 ? paintA : paintB;
      const a = sidePoint(points, i, closed, side * inner);
      const b = sidePoint(points, i, closed, side * outer);
      const c = sidePoint(points, j, closed, side * inner);
      const d = sidePoint(points, j, closed, side * outer);
      pushTri(positions, colors, a, c, b, y, paint);
      pushTri(positions, colors, b, c, d, y, paint);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  );
  mesh.receiveShadow = true;
  parent.add(mesh);
}

function addLines(parent, points, offset, width, dash, closed) {
  const marks = [];
  const count = spanCount(points, closed);
  for (let i = 0; i < count; i++) {
    if (dash && i % 2 === 1) continue;
    const j = (i + 1) % points.length;
    const dx = points[j].x - points[i].x;
    const dz = points[j].z - points[i].z;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) continue;
    const lx = -dz / len;
    const lz = dx / len;
    marks.push({
      x: (points[i].x + points[j].x) / 2 + lx * offset,
      z: (points[i].z + points[j].z) / 2 + lz * offset,
      yaw: Math.atan2(dx, dz),
      len: dash ? Math.min(len * 0.62, 3.2) : len + 0.2,
      width,
    });
  }
  if (!marks.length) return;
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xf4f4f4,
    roughness: 0.75,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, marks.length);
  mesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  marks.forEach((mark, index) => {
    dummy.position.set(mark.x, 0.075, mark.z);
    dummy.rotation.set(0, mark.yaw, 0);
    dummy.scale.set(mark.width, 0.02, mark.len);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  });
  parent.add(mesh);
}

function addChevrons(parent, points, color) {
  const a = points[0];
  const b = points[1];
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  const yaw = Math.atan2(dx, dz);
  const count = Math.max(2, Math.floor(len / 16));
  const geo = new THREE.BoxGeometry(1.1, 0.04, 0.28);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const t = (i + 1) / (count + 1);
    dummy.position.set(a.x + dx * t, 0.08, a.z + dz * t);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  parent.add(mesh);
}

function addBarriers(parent, colliders, points, half, gate, color, closed) {
  const boxes = [];
  const count = spanCount(points, closed);
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % points.length;
    const dx = points[j].x - points[i].x;
    const dz = points[j].z - points[i].z;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) continue;
    const tx = dx / len;
    const tz = dz / len;
    const lx = -tz;
    const lz = tx;
    const mx = (points[i].x + points[j].x) / 2;
    const mz = (points[i].z + points[j].z) / 2;
    const yaw = Math.atan2(tx, tz);
    for (const side of [1, -1]) {
      const dist = half + 1.35;
      const x = mx + lx * side * dist;
      const z = mz + lz * side * dist;
      if (Math.hypot(mx - gate.x, mz - gate.z) < 22) continue;
      boxes.push({ x, z, yaw, hx: 0.42, hz: len * 0.5 + 0.45 });
    }
  }
  if (!boxes.length) return;
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.48, metalness: 0.28 });
  const mesh = new THREE.InstancedMesh(geo, mat, boxes.length);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  boxes.forEach((box, index) => {
    dummy.position.set(box.x, 0.48, box.z);
    dummy.rotation.set(0, box.yaw, 0);
    dummy.scale.set(box.hx * 2, 0.9, box.hz * 2);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
    colliders.push({ cx: box.x, cz: box.z, hx: box.hx, hz: box.hz, yaw: box.yaw });
  });
  parent.add(mesh);
}

function addCones(parent, points, half) {
  const center = centroid(points);
  const spots = [];
  for (let i = 0; i < points.length; i += 3) {
    const point = points[i];
    const dx = center.x - point.x;
    const dz = center.z - point.z;
    const dist = Math.hypot(dx, dz);
    if (dist < half + 4) continue;
    spots.push({ x: point.x + (dx / dist) * (half - 1.5), z: point.z + (dz / dist) * (half - 1.5) });
  }
  if (!spots.length) return;
  const geo = new THREE.ConeGeometry(0.28, 0.72, 7);
  const mat = new THREE.MeshStandardMaterial({ color: 0xf08a24, roughness: 0.62 });
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  mesh.castShadow = true;
  const dummy = new THREE.Object3D();
  spots.forEach((spot, index) => {
    dummy.position.set(spot.x, 0.36, spot.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  });
  parent.add(mesh);
}

function addTrees(parent, points, half, gate) {
  const center = centroid(points);
  const trunks = [];
  const crowns = [];
  for (let i = 0; i < points.length; i += 5) {
    const point = points[i];
    if (Math.hypot(point.x - gate.x, point.z - gate.z) < 22) continue;
    const dx = point.x - center.x;
    const dz = point.z - center.z;
    const dist = Math.hypot(dx, dz) || 1;
    const x = point.x + (dx / dist) * (half + 8);
    const z = point.z + (dz / dist) * (half + 8);
    trunks.push({ x, z });
    crowns.push({ x, z });
  }
  if (!trunks.length) return;
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.2, 1.5, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6d5138, roughness: 0.9 });
  const crownGeo = new THREE.ConeGeometry(1.15, 2.5, 7);
  const crownMat = new THREE.MeshStandardMaterial({ color: 0x3f6b45, roughness: 0.86 });
  const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, trunks.length);
  const crownMesh = new THREE.InstancedMesh(crownGeo, crownMat, crowns.length);
  trunkMesh.castShadow = true;
  crownMesh.castShadow = true;
  const dummy = new THREE.Object3D();
  trunks.forEach((spot, index) => {
    dummy.position.set(spot.x, 0.75, spot.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(index, dummy.matrix);
    dummy.position.set(crowns[index].x, 2.4, crowns[index].z);
    dummy.updateMatrix();
    crownMesh.setMatrixAt(index, dummy.matrix);
  });
  parent.add(trunkMesh, crownMesh);
}

function pushSegments(segments, points, half, surface, closed) {
  const count = spanCount(points, closed);
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % points.length;
    segments.push({
      ax: points[i].x,
      az: points[i].z,
      bx: points[j].x,
      bz: points[j].z,
      half,
      surface,
    });
  }
}

function ribbonPositions(points, half, y, closed) {
  const positions = [];
  const count = spanCount(points, closed);
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % points.length;
    const a = sidePoint(points, i, closed, half);
    const b = sidePoint(points, i, closed, -half);
    const c = sidePoint(points, j, closed, half);
    const d = sidePoint(points, j, closed, -half);
    positions.push(a.x, y, a.z, c.x, y, c.z, b.x, y, b.z);
    positions.push(b.x, y, b.z, c.x, y, c.z, d.x, y, d.z);
  }
  return positions;
}

function sidePoint(points, index, closed, amount) {
  const { lx, lz } = frameAt(points, index, closed);
  return { x: points[index].x + lx * amount, z: points[index].z + lz * amount };
}

function frameAt(points, index, closed) {
  const n = points.length;
  const prev = points[closed ? (index - 1 + n) % n : Math.max(0, index - 1)];
  const next = points[closed ? (index + 1) % n : Math.min(n - 1, index + 1)];
  let tx = next.x - prev.x;
  let tz = next.z - prev.z;
  const len = Math.hypot(tx, tz) || 1;
  tx /= len;
  tz /= len;
  return { tx, tz, lx: -tz, lz: tx };
}

function pushTri(positions, colors, a, b, c, y, color) {
  positions.push(a.x, y, a.z, b.x, y, b.z, c.x, y, c.z);
  for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
}

function spanCount(points, closed) {
  return closed ? points.length : Math.max(0, points.length - 1);
}

function centroid(points) {
  let x = 0;
  let z = 0;
  for (const point of points) {
    x += point.x;
    z += point.z;
  }
  return { x: x / points.length, z: z / points.length };
}

function nearest(points, x, z) {
  let index = 0;
  let best = Infinity;
  points.forEach((point, i) => {
    const d = (point.x - x) ** 2 + (point.z - z) ** 2;
    if (d < best) {
      best = d;
      index = i;
    }
  });
  return { index, point: points[index] };
}

function tangentYaw(points, index) {
  const n = points.length;
  const a = points[(index - 1 + n) % n];
  const b = points[(index + 1) % n];
  return Math.atan2(b.x - a.x, b.z - a.z);
}

function smoothClosed(points, samples) {
  const out = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let s = 0; s < samples; s++) out.push(catmull(p0, p1, p2, p3, s / samples));
  }
  return out;
}

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const axis = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return { x: axis(p0.x, p1.x, p2.x, p3.x), z: axis(p0.z, p1.z, p2.z, p3.z) };
}

function dedupe(points, minDist) {
  const out = [];
  for (const point of points) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(point.x - last.x, point.z - last.z) >= minDist) out.push(point);
  }
  if (out.length > 3 && Math.hypot(out[0].x - out[out.length - 1].x, out[0].z - out[out.length - 1].z) < minDist) out.pop();
  return out;
}
