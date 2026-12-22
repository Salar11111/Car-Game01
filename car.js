import * as THREE from "three";
import { resolveCapsule } from "./city.js";
import { clamp, lerp, lerpAngle, wrapAngle } from "./utils.js";

export const TUNING = {
  wheelbase: 2.55,
  wheelRadius: 0.36,
  engineAccel: 32,
  brakeAccel: 42,
  reverseAccel: 14,
  maxSpeed: 64,
  maxReverse: 11,
  rolling: 0.5,
  quadDrag: 0.0024,
  handbrakeDrag: 10,
  steerMaxLow: 0.55,
  steerMaxHigh: 0.17,
  steerSpeedRef: 44,
  steerRate: 2.05,
  steerCurve: 0.62,
  offroadDrag: 16,
  gripHigh: 12,
  gripLow: 2.4,
  gripEase: 5.5,
  gripLimitLow: 7,
  gripLimitHigh: 19,
  slideYaw: 1.7,
  maxSlip: 0.62,
  stability: 2.8,
  pitchOmega: 7.2,
  rollOmega: 6.8,
  springZeta: 0.82,
};

const paintCache = new Map();

function paintMaterial(color) {
  const key = color.toString();
  if (!paintCache.has(key)) {
    paintCache.set(
      key,
      new THREE.MeshStandardMaterial({ color, roughness: 0.46, metalness: 0.08 }),
    );
  }
  return paintCache.get(key);
}

const tireGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 16);
tireGeo.rotateZ(Math.PI / 2);
const hubGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.28, 10);
hubGeo.rotateZ(Math.PI / 2);
const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.92 });
const hubMat = new THREE.MeshStandardMaterial({ color: 0xd5dbe2, roughness: 0.32, metalness: 0.65 });
const glassMat = new THREE.MeshStandardMaterial({
  color: 0x1b2830,
  roughness: 0.14,
  metalness: 0.2,
  transparent: true,
  opacity: 0.94,
});

export function createVehicleVisual(color, { headlights = false } = {}) {
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);
  const paint = paintMaterial(color);

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.42, 3.55), paint);
  body.position.set(0, 0.58, 0);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.14, 1.2), paint);
  hood.position.set(0, 0.78, 1.12);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.46, 1.62), paint);
  cabin.position.set(0, 1.02, -0.18);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.32, 1.46), glassMat);
  glass.position.set(0, 1.08, -0.16);
  const driver = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.36, 0.38),
    new THREE.MeshStandardMaterial({ color: 0x20262c, roughness: 0.8 }),
  );
  driver.position.set(0.28, 0.98, -0.05);
  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.2, 0.16), paint);
  bumperF.position.set(0, 0.4, 1.86);
  const bumperR = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.2, 0.16), paint);
  bumperR.position.set(0, 0.4, -1.86);
  hood.rotation.x = -0.14;
  hood.position.y = 0.86;
  const trim = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.78, metalness: 0.2 });
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 2.5), trim);
  skirt.position.set(0, 0.3, 0.05);
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.07, 0.32), paint);
  spoiler.position.set(0, 1.22, -1.68);
  spoiler.castShadow = true;
  const archFL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.7), trim);
  const archFR = archFL.clone();
  const archRL = archFL.clone();
  const archRR = archFL.clone();
  archFL.position.set(-0.9, 0.62, 1.28);
  archFR.position.set(0.9, 0.62, 1.28);
  archRL.position.set(-0.9, 0.62, -1.28);
  archRR.position.set(0.9, 0.62, -1.28);

  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff6dc,
    emissive: 0xfff1cc,
    emissiveIntensity: headlights ? 0.9 : 0.35,
  });
  const headL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.08), headMat);
  const headR = headL.clone();
  headL.position.set(-0.58, 0.62, 1.9);
  headR.position.set(0.58, 0.62, 1.9);

  const brakeMatL = new THREE.MeshStandardMaterial({
    color: 0x3a0000,
    emissive: 0xff2618,
    emissiveIntensity: 0.25,
  });
  const brakeMatR = brakeMatL.clone();
  const brakeL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.08), brakeMatL);
  const brakeR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.08), brakeMatR);
  brakeL.position.set(-0.58, 0.66, -1.9);
  brakeR.position.set(0.58, 0.66, -1.9);

  chassis.add(body, hood, cabin, glass, driver, bumperF, bumperR, skirt, spoiler, archFL, archFR, archRL, archRR, headL, headR, brakeL, brakeR);
  let driverPitch = 0;
  for (const part of [body, hood, cabin, bumperF, bumperR]) {
    part.castShadow = true;
    part.receiveShadow = true;
  }

  const wheels = [];
  const frontPivots = [];
  for (const [x, z, front] of [
    [-0.9, 1.28, true],
    [0.9, 1.28, true],
    [-0.9, -1.28, false],
    [0.9, -1.28, false],
  ]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.36, z);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    const hub = new THREE.Mesh(hubGeo, hubMat);
    tire.castShadow = true;
    tire.add(hub);
    pivot.add(tire);
    root.add(pivot);
    wheels.push(tire);
    if (front) frontPivots.push(pivot);
  }

  if (headlights) {
    const spot = new THREE.SpotLight(0xfff2d4, 7, 32, 0.62, 0.55, 1.2);
    spot.position.set(0, 0.72, 1.7);
    const target = new THREE.Object3D();
    target.position.set(0, 0.2, 14);
    chassis.add(spot, target);
    spot.target = target;
  }

  return {
    root,
    chassis,
    setSteer(wheelYaw) {
      for (const pivot of frontPivots) pivot.rotation.y = wheelYaw;
    },
    setWheelSpin(spin) {
      const spins = Array.isArray(spin) ? spin : [spin, spin, spin, spin];
      wheels.forEach((tire, index) => {
        tire.rotation.x = spins[index] ?? spins[0];
      });
    },
    setBraking(amount) {
      const t = typeof amount === "boolean" ? (amount ? 1 : 0) : amount;
      const intensity = 0.22 + t * 2.18;
      brakeMatL.emissiveIntensity = intensity;
      brakeMatR.emissiveIntensity = intensity;
    },
    setBody(pitch, roll, y, dt = 0.016) {
      chassis.rotation.x = pitch;
      chassis.rotation.z = roll;
      chassis.position.y = y;
      const follow = 1 - Math.exp(-5.5 * dt);
      driverPitch += (-pitch * 0.9 - driverPitch) * follow;
      driver.rotation.x = driverPitch;
    },
  };
}

function smokeTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const grd = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, "rgba(255,255,255,0.6)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createPlayer(scene, city) {
  /**
   * Create the player vehicle with physics, visuals, and controls.
   * Sets up the car state, visual mesh, suspension, skid marks, and particle effects.
   * @param {THREE.Scene} scene - The Three.js scene to add the player to
   * @param {Object} city - The city instance containing road information and colliders
   * @returns {Object} Player instance with state, visual, step, pose, and reset methods
   */
  const visual = createVehicleVisual(0xd84a32, { headlights: true });
  scene.add(visual.root);

  const start = city.nearestRoadPoint(city.spawn.x, city.spawn.z, 0, 1);
  const state = {
    x: start.x,
    z: start.z,
    yaw: start.yaw,
    vx: 0,
    vz: 0,
    steer: 0,
    gripBlend: 1,
    forwardSpeed: 0,
    lateralSpeed: 0,
    offroad: false,
    surface: "",
    wheelSpin: 0,
    pitch: 0,
    pitchVel: 0,
    roll: 0,
    rollVel: 0,
    longAcc: 0,
    latAcc: 0,
    braking: false,
    heave: 0,
  };
  const suspension = [
    { c: 0.06, v: 0 },
    { c: 0.06, v: 0 },
    { c: 0.06, v: 0 },
    { c: 0.06, v: 0 },
  ];
  let susTravel = 0;
  let prevX = state.x;
  let prevZ = state.z;
  let prevYaw = state.yaw;
  let renderX = state.x;
  let renderZ = state.z;
  let renderYaw = state.yaw;
  let kick = 0;
  let skidDist = 0;
  let skidHold = 0;
  let puffTimer = 0;
  let displayPitch = 0;
  let displayRoll = 0;
  let displayHeave = 0;
  let displaySteer = 0;
  let frontSpin = 0;
  let rearSpin = 0;
  let brakeShown = 0;
  const lastSkid = { "-0.9": null, "0.9": null };

  const skidGeo = new THREE.PlaneGeometry(0.24, 0.9);
  skidGeo.rotateX(-Math.PI / 2);
  const skids = [];
  for (let i = 0; i < 70; i++) {
    const material = new THREE.MeshBasicMaterial({
      color: 0x141414,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(skidGeo, material);
    mesh.visible = false;
    mesh.position.y = 0.05;
    scene.add(mesh);
    skids.push({ mesh, material, life: 0, max: 3 });
  }
  let skidCursor = 0;

  const puffMat = smokeTexture();
  const puffs = [];
  for (let i = 0; i < 28; i++) {
    const material = new THREE.SpriteMaterial({
      map: puffMat,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      color: 0xd8d8d8,
    });
    const sprite = new THREE.Sprite(material);
    sprite.visible = false;
    scene.add(sprite);
    puffs.push({ sprite, material, life: 0, max: 0.65, vx: 0, vy: 0, vz: 0 });
  }
  let puffCursor = 0;

  function syncPrev() {
    prevX = state.x;
    prevZ = state.z;
    prevYaw = state.yaw;
  }
  syncPrev();
  visual.root.position.set(state.x, 0.02, state.z);
  visual.root.rotation.y = state.yaw;

  function step(dt, input, city) {
    const colliders = city.colliders;
    const tune = TUNING;
    const fx0 = Math.sin(state.yaw);
    const fz0 = Math.cos(state.yaw);
    const rx0 = fz0;
    const rz0 = -fx0;
    let forwardSpeed = state.vx * fx0 + state.vz * fz0;
    let lateralSpeed = state.vx * rx0 + state.vz * rz0;
    const prevForward = forwardSpeed;
    const prevLateral = lateralSpeed;

    const speedRatio = Math.min(1, Math.abs(forwardSpeed) / tune.steerSpeedRef);
    const steerBlend = Math.pow(speedRatio, tune.steerCurve);
    const steerMax = tune.steerMaxLow + (tune.steerMaxHigh - tune.steerMaxLow) * steerBlend;
    const steerTarget = input.steer * steerMax;
    state.steer += clamp(steerTarget - state.steer, -tune.steerRate * dt, tune.steerRate * dt);

    let drive = 0;
    if (input.throttle > 0) {
      const ratio = clamp(Math.max(0, forwardSpeed) / tune.maxSpeed, 0, 1);
      drive = tune.engineAccel * (1 - ratio * ratio);
    } else if (input.throttle < 0) {
      drive = forwardSpeed > 0.45 ? -tune.brakeAccel : -tune.reverseAccel * (1 - Math.max(0, -forwardSpeed) / tune.maxReverse);
    }
    if (input.handbrake && forwardSpeed > 0) drive -= tune.handbrakeDrag;
    const drag = Math.abs(forwardSpeed) > 0.05
      ? -Math.sign(forwardSpeed) * (tune.rolling + tune.quadDrag * forwardSpeed * forwardSpeed)
      : 0;
    const nextForward = forwardSpeed + (drive + drag) * dt;
    if (input.throttle === 0 && !input.handbrake && forwardSpeed !== 0 && Math.sign(nextForward) !== Math.sign(forwardSpeed)) {
      forwardSpeed = 0;
    } else {
      forwardSpeed = clamp(nextForward, -tune.maxReverse, tune.maxSpeed);
    }
    const near = city.closestRoad(state.x, state.z);
    const offRoad = near.dist - (near.half - 0.35);
    state.offroad = offRoad > 0.15;
    state.surface = state.offroad ? "Sidewalk" : near.surface === "Road" ? "" : near.surface;
    if (offRoad > 0 && Math.abs(forwardSpeed) > 0.15) {
      const sink = Math.min(1, offRoad / 2.4);
      forwardSpeed -= Math.sign(forwardSpeed) * tune.offroadDrag * sink * dt;
    }
    if (state.surface === "Race" && input.throttle > 0) {
      const ratio = clamp(Math.max(0, forwardSpeed) / tune.maxSpeed, 0, 1);
      forwardSpeed = clamp(forwardSpeed + tune.engineAccel * 0.28 * (1 - ratio * ratio) * dt, -tune.maxReverse, tune.maxSpeed);
    }

    let yawRate = 0;
    if (Math.abs(forwardSpeed) > 0.35) {
      yawRate = -(forwardSpeed / tune.wheelbase) * Math.tan(state.steer);
    }
    const gripTarget = input.handbrake ? 0 : 1;
    state.gripBlend += (gripTarget - state.gripBlend) * (1 - Math.exp(-tune.gripEase * dt));
    const latDemand = Math.abs(forwardSpeed * yawRate);
    let gripLimit = tune.gripLimitLow + (tune.gripLimitHigh - tune.gripLimitLow) * state.gripBlend;
    let grip = tune.gripLow + (tune.gripHigh - tune.gripLow) * state.gripBlend;
    if (state.surface === "Drift") {
      grip *= 0.55;
      gripLimit *= 0.55;
    }
    if (latDemand > gripLimit) grip *= gripLimit / latDemand;
    lateralSpeed *= Math.exp(-grip * dt);
    if (Math.abs(lateralSpeed) < 0.05) lateralSpeed = 0;

    if (input.handbrake && Math.abs(forwardSpeed) > 4.5) {
      yawRate += -Math.sign(forwardSpeed) * state.steer * tune.slideYaw;
      const slipAngle = wrapAngle(state.yaw - Math.atan2(state.vx, state.vz));
      if (Math.abs(slipAngle) > tune.maxSlip) yawRate += -Math.sign(slipAngle) * 3.2;
    }

    state.vx = fx0 * forwardSpeed + rx0 * lateralSpeed;
    state.vz = fz0 * forwardSpeed + rz0 * lateralSpeed;

    if (!input.handbrake && state.gripBlend > 0.3 && forwardSpeed > 3) {
      const velYaw = Math.atan2(state.vx, state.vz);
      const diff = wrapAngle(velYaw - state.yaw);
      const align = tune.stability * state.gripBlend * (1 - Math.min(1, Math.abs(lateralSpeed) / 12));
      state.yaw = wrapAngle(state.yaw + diff * (1 - Math.exp(-align * dt)));
    }
    state.yaw = wrapAngle(state.yaw + yawRate * dt);
    state.x += state.vx * dt;
    state.z += state.vz * dt;

    const hit = resolveCapsule(state.x, state.z, state.yaw, state.vx, state.vz, colliders);
    state.x = hit.x;
    state.z = hit.z;
    state.vx = hit.vx;
    state.vz = hit.vz;
    if (hit.kick > 0.8) {
      kick = Math.max(kick, hit.kick);
      const bump = hit.kick * 0.55;
      suspension[0].v += bump;
      suspension[1].v += bump;
    }

    const longAccel = (forwardSpeed - prevForward) / dt;
    const slideAccel = (lateralSpeed - prevLateral) / dt;
    const blend = 1 - Math.exp(-9 * dt);
    state.longAcc += (longAccel - state.longAcc) * blend;
    state.latAcc += (slideAccel - state.latAcc) * blend;
    settleSuspension(dt, forwardSpeed, yawRate);

    state.forwardSpeed = forwardSpeed;
    state.lateralSpeed = lateralSpeed;
    state.braking = (input.throttle < 0 && forwardSpeed > 0.3) || input.handbrake;

    const slipping = Math.abs(lateralSpeed) > 3.1 && Math.abs(forwardSpeed) > 3.5;
    if (slipping) {
      skidHold = 0.14;
      skidDist += Math.hypot(state.vx, state.vz) * dt;
      if (skidDist > 0.5) {
        skidDist = 0;
        dropSkid(-0.9);
        dropSkid(0.9);
      }
      puffTimer -= dt;
      if (puffTimer <= 0) {
        puffTimer = 0.05;
        spawnPuff(-0.9);
        spawnPuff(0.9);
      }
    } else {
      skidDist = 0;
      skidHold -= dt;
      if (skidHold <= 0) {
        lastSkid["-0.9"] = null;
        lastSkid["0.9"] = null;
      }
    }
  }

  function rearPoint(side) {
    const fx = Math.sin(state.yaw);
    const fz = Math.cos(state.yaw);
    const rx = fz;
    const rz = -fx;
    return {
      x: state.x - fx * 1.45 + rx * side,
      z: state.z - fz * 1.45 + rz * side,
    };
  }

  function dropSkid(side) {
    const point = rearPoint(side);
    const key = String(side);
    const previous = lastSkid[key];
    if (!previous) {
      lastSkid[key] = point;
      return;
    }
    const dx = point.x - previous.x;
    const dz = point.z - previous.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) return;
    lastSkid[key] = point;
    if (len > 2.2) return;
    const mark = skids[skidCursor];
    skidCursor = (skidCursor + 1) % skids.length;
    mark.mesh.visible = true;
    mark.mesh.position.set((point.x + previous.x) / 2, 0.05, (point.z + previous.z) / 2);
    mark.mesh.rotation.set(0, Math.atan2(dx, dz), 0);
    mark.mesh.scale.set(1, 1, len / 0.9);
    mark.life = 3.4;
    mark.max = 3.4;
    mark.material.opacity = 0.6;
  }

  function spawnPuff(side) {
    const point = rearPoint(side);
    const puff = puffs[puffCursor];
    puffCursor = (puffCursor + 1) % puffs.length;
    const fx = Math.sin(state.yaw);
    const fz = Math.cos(state.yaw);
    puff.sprite.visible = true;
    puff.sprite.position.set(point.x, 0.25, point.z);
    puff.vx = -fx * 1.4 + (Math.random() - 0.5);
    puff.vy = 1.1 + Math.random() * 0.6;
    puff.vz = -fz * 1.4 + (Math.random() - 0.5);
    puff.life = 0.62;
    puff.max = 0.62;
    puff.material.opacity = 0.45;
    puff.sprite.scale.set(0.55, 0.55, 0.55);
  }

  function savePrev() {
    prevX = state.x;
    prevZ = state.z;
    prevYaw = state.yaw;
  }

  function applyRender(alpha) {
    const t = clamp(alpha, 0, 1);
    renderX = lerp(prevX, state.x, t);
    renderZ = lerp(prevZ, state.z, t);
    renderYaw = lerpAngle(prevYaw, state.yaw, t);
    visual.root.position.set(renderX, 0.02, renderZ);
    visual.root.rotation.y = renderYaw;
  }

  function settleSuspension(dt, forwardSpeed, yawRate) {
    const rest = 0.06;
    const longG = clamp(state.longAcc / 16, -1.15, 1.15);
    const corner = clamp((-forwardSpeed * yawRate) / 20, -1.15, 1.15);
    susTravel += Math.abs(forwardSpeed) * dt;
    const ripple = Math.min(0.012, Math.abs(forwardSpeed) * 0.00032);
    const layout = [
      { front: true, left: true },
      { front: true, left: false },
      { front: false, left: true },
      { front: false, left: false },
    ];
    for (let i = 0; i < suspension.length; i++) {
      const wheel = layout[i];
      let target = rest;
      target += (wheel.front ? -1 : 1) * longG * 0.072;
      target += (wheel.left ? -1 : 1) * corner * 0.05;
      target += Math.sin(susTravel * 2.5 + i * 1.8) * ripple;
      target = clamp(target, 0, 0.17);
      const spring = suspension[i];
      [spring.c, spring.v] = tickSpring(spring.c, spring.v, target, dt, 9.2, 0.66);
      spring.c = clamp(spring.c, -0.02, 0.18);
    }
    const front = (suspension[0].c + suspension[1].c) / 2;
    const rear = (suspension[2].c + suspension[3].c) / 2;
    const left = (suspension[0].c + suspension[2].c) / 2;
    const right = (suspension[1].c + suspension[3].c) / 2;
    state.pitch = clamp((front - rear) / 2.2, -0.12, 0.12);
    state.roll = clamp((left - right) / 1.55, -0.14, 0.14);
    state.heave = -((front + rear) / 2 - rest);
  }

  function bumpNose(amount) {
    suspension[0].v += amount;
    suspension[1].v += amount;
  }

  function updateEffects(dt) {
    const follow = 1 - Math.exp(-14 * dt);
    displayPitch += (state.pitch - displayPitch) * follow;
    displayRoll += (state.roll - displayRoll) * follow;
    displayHeave += (state.heave - displayHeave) * follow;
    displaySteer += (-state.steer - displaySteer) * (1 - Math.exp(-12 * dt));
    const frontAlong = state.forwardSpeed * Math.cos(state.steer) + state.lateralSpeed * Math.sin(-state.steer);
    frontSpin += (frontAlong / TUNING.wheelRadius) * dt;
    rearSpin += (state.forwardSpeed / TUNING.wheelRadius) * dt;
    if (frontSpin > Math.PI * 8 || frontSpin < -Math.PI * 8) frontSpin %= Math.PI * 2;
    if (rearSpin > Math.PI * 8 || rearSpin < -Math.PI * 8) rearSpin %= Math.PI * 2;
    brakeShown += ((state.braking ? 1 : 0) - brakeShown) * (1 - Math.exp(-10 * dt));
    visual.setSteer(displaySteer);
    visual.setWheelSpin([frontSpin, frontSpin, rearSpin, rearSpin]);
    visual.setBraking(brakeShown);
    visual.setBody(displayPitch, displayRoll, displayHeave, dt);
    for (const mark of skids) {
      if (mark.life <= 0) continue;
      mark.life -= dt;
      mark.material.opacity = Math.max(0, mark.life / mark.max) * 0.55;
      mark.mesh.visible = mark.life > 0;
    }
    for (const puff of puffs) {
      if (puff.life <= 0) continue;
      puff.life -= dt;
      puff.sprite.position.x += puff.vx * dt;
      puff.sprite.position.y += puff.vy * dt;
      puff.sprite.position.z += puff.vz * dt;
      const u = 1 - Math.max(0, puff.life) / puff.max;
      puff.material.opacity = (1 - u) * 0.42;
      const s = 0.5 + u * 1.5;
      puff.sprite.scale.set(s, s, s);
      puff.sprite.visible = puff.life > 0;
    }
  }

  function noteImpact(impact) {
    if (impact > 0.8) {
      kick = Math.max(kick, impact);
      bumpNose(impact * 0.45);
    }
  }

  function consumeKick() {
    const value = kick;
    kick = 0;
    return value;
  }

  function reset() {
    const spot = city.nearestRoadPoint(state.x, state.z, state.vx, state.vz);
    state.x = spot.x;
    state.z = spot.z;
    state.yaw = spot.yaw;
    state.vx = 0;
    state.vz = 0;
    state.steer = 0;
    state.forwardSpeed = 0;
    state.lateralSpeed = 0;
    state.offroad = false;
    state.surface = "";
    state.gripBlend = 1;
    state.pitch = 0;
    state.pitchVel = 0;
    state.roll = 0;
    state.rollVel = 0;
    state.heave = 0;
    state.longAcc = 0;
    state.latAcc = 0;
    for (const spring of suspension) {
      spring.c = 0.06;
      spring.v = 0;
    }
    susTravel = 0;
    displayPitch = 0;
    displayRoll = 0;
    displayHeave = 0;
    displaySteer = 0;
    brakeShown = 0;
    skidHold = 0;
    lastSkid["-0.9"] = null;
    lastSkid["0.9"] = null;
    syncPrev();
    renderX = state.x;
    renderZ = state.z;
    renderYaw = state.yaw;
  }

  function pose() {
    return {
      x: renderX,
      z: renderZ,
      yaw: renderYaw,
      vx: state.vx,
      vz: state.vz,
      speed: Math.hypot(state.vx, state.vz),
      forwardSpeed: state.forwardSpeed,
      lateralSpeed: state.lateralSpeed,
      steer: state.steer,
      offroad: state.offroad,
      surface: state.surface,
    };
  }

  return { state, visual, step, savePrev, applyRender, updateEffects, noteImpact, consumeKick, reset, pose };
}

function tickSpring(value, vel, target, dt, omega, zeta) {
  const accel = omega * omega * (target - value) - 2 * zeta * omega * vel;
  vel += accel * dt;
  value += vel * dt;
  return [value, vel];
}
