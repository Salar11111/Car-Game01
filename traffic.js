import { CITY, resolveCapsule } from "./city.js";
import { createVehicleVisual } from "./car.js";
import { clamp, wrapAngle } from "./utils.js";

const COLORS = [0x4c6e8a, 0xd8c07a, 0x7d8a6a, 0xc47d4a, 0x8e5a62, 0x5d6a75, 0xb7a498, 0x3f6f62];
const DIRS = [
  { di: 1, dk: 0 },
  { di: -1, dk: 0 },
  { di: 0, dk: 1 },
  { di: 0, dk: -1 },
];

export const TUNING = {
  steerTurnRate: 1.9,
  steerTargetScale: 1.05,
  steerTargetMin: -0.55,
  steerTargetMax: 0.55,
  turningThreshold: 0.4,
  turningTargetSpeed: 5.1,
  straightTargetSpeed: 9.0,
  accelLimitFast: 16,
  accelLimitSlow: 5.5,
  stuckTime: 1.6,
  minSpeedCheck: 0.35,
  minCarDist: 2.35,
  frictionNormal: 0.92,
  frictionPush: 0.96,
  maxPoints: 24,
  pointsDrop: 16,
  straightChoiceProb: 0.58,
};

export function createTraffic(scene, player) {
  const cars = [];
  let guard = 0;
  while (cars.length < 8 && guard < 80) {
    guard += 1;
    const i = 1 + ((Math.random() * (CITY.blocks - 1)) | 0);
    const k = 1 + ((Math.random() * (CITY.blocks - 1)) | 0);
    const options = neighbors(i, k);
    const dir = options[(Math.random() * options.length) | 0];
    const car = makeCar(scene, i, k, dir, COLORS[cars.length]);
    const crowded = cars.some((other) => Math.hypot(other.x - car.x, other.z - car.z) < 16);
    const nearPlayer = Math.hypot(car.x - player.state.x, car.z - player.state.z) < 18;
    if (crowded || nearPlayer) {
      scene.remove(car.visual.root);
      continue;
    }
    cars.push(car);
  }

  function step(dt, colliders) {
    for (const car of cars) moveCar(car, dt, cars, player.state);
    for (const car of cars) {
      const hit = resolveCapsule(car.x, car.z, car.yaw, car.vx, car.vz, colliders);
      car.x = hit.x;
      car.z = hit.z;
      if (hit.kick > 1) car.speed *= 0.55;
    }
    const px = player.state.x;
    const pz = player.state.z;
    separate(cars, player);
    if (player.state.x !== px || player.state.z !== pz) {
      const playerHit = resolveCapsule(
        player.state.x,
        player.state.z,
        player.state.yaw,
        player.state.vx,
        player.state.vz,
        colliders,
      );
      player.state.x = playerHit.x;
      player.state.z = playerHit.z;
      player.state.vx = playerHit.vx;
      player.state.vz = playerHit.vz;
      if (playerHit.kick > 0.8) player.noteImpact(playerHit.kick);
    }
    for (const car of cars) {
      const again = resolveCapsule(car.x, car.z, car.yaw, car.vx, car.vz, colliders);
      car.x = again.x;
      car.z = again.z;
    }
    for (const car of cars) {
      const accel = (car.speed - car.prevSpeed) / dt;
      car.prevSpeed = car.speed;
      car.smoothAcc += (accel - car.smoothAcc) * (1 - Math.exp(-6 * dt));
      const targetPitch = clamp(-car.smoothAcc * 0.01, -0.05, 0.05);
      const spring = 6.5 * 6.5 * (targetPitch - car.pitch) - 2 * 0.85 * 6.5 * car.pitchVel;
      car.pitchVel += spring * dt;
      car.pitch += car.pitchVel * dt;
      car.brakeShown += ((car.braking ? 1 : 0) - car.brakeShown) * (1 - Math.exp(-8 * dt));
    }
  }

  function present(dt) {
    for (const car of cars) {
      car.displaySpin += (car.speed / 0.36) * dt;
      if (car.displaySpin > Math.PI * 8 || car.displaySpin < -Math.PI * 8) {
        car.displaySpin %= Math.PI * 2;
      }

      const lean = 1 - Math.exp(-18 * dt);
      car.displayPitch += (car.pitch - car.displayPitch) * lean;
      car.displaySteer += (car.wheelSteer - car.displaySteer) * (1 - Math.exp(-22 * dt));
      car.displayBrake += (car.brakeShown - car.displayBrake) * (1 - Math.exp(-14 * dt));
      car.visual.setWheelSpin(car.displaySpin);
      car.visual.setSteer(car.displaySteer);
      car.visual.setBraking(car.displayBrake);
      car.visual.setBody(car.displayPitch, 0, 0);
    }
  }

  function savePrev() {
    for (const car of cars) {
      car.prevX = car.x;
      car.prevZ = car.z;
      car.prevYaw = car.yaw;
    }
  }

  function applyRender(alpha) {
    const t = clamp(alpha, 0, 1);
    for (const car of cars) {
      const x = car.prevX + (car.x - car.prevX) * t;
      const z = car.prevZ + (car.z - car.prevZ) * t;
      const yaw = car.prevYaw + wrapAngle(car.yaw - car.prevYaw) * t;
      car.renderX = x;
      car.renderZ = z;
      car.visual.root.position.set(x, 0.02, z);
      car.visual.root.rotation.y = yaw;
    }
  }

  function snapshot() {
    return cars.map((car) => ({ x: car.renderX, z: car.renderZ }));
  }

  return { cars, step, savePrev, applyRender, present, snapshot };
}

function makeCar(scene, i, k, dir, color) {
  const visual = createVehicleVisual(color);
  scene.add(visual.root);
  const car = {
    visual,
    i,
    k,
    dir,
    points: [],
    index: 1,
    x: 0,
    z: 0,
    yaw: 0,
    speed: 6,
    prevSpeed: 6,
    vx: 0,
    vz: 0,
    wheelSpin: 0,
    displaySpin: 0,
    displayPitch: 0,
    displaySteer: 0,
    displayBrake: 0,
    wheelSteer: 0,
    pitch: 0,
    pitchVel: 0,
    smoothAcc: 0,
    brakeShown: 0,
    braking: false,
    stuck: 0,
    prevDist: Infinity,
    prevX: 0,
    prevZ: 0,
    prevYaw: 0,
    renderX: 0,
    renderZ: 0,
  };
  extend(car);
  extend(car);
  car.x = car.points[0].x;
  car.z = car.points[0].z;
  car.yaw = Math.atan2(car.points[1].x - car.x, car.points[1].z - car.z);
  car.prevX = car.x;
  car.prevZ = car.z;
  car.prevYaw = car.yaw;
  car.renderX = car.x;
  car.renderZ = car.z;
  visual.root.position.set(car.x, 0.02, car.z);
  visual.root.rotation.y = car.yaw;
  return car;
}

function moveCar(car, dt, cars, player) {
  if (car.points.length - car.index < 5) extend(car);
  const target = car.points[car.index];
  if (!target) {
    extend(car);
    return;
  }
  const dx = target.x - car.x;
  const dz = target.z - car.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 2.5 || (dist < 7 && dist > car.prevDist + 0.02)) {
    car.index += 1;
    car.prevDist = Infinity;
    car.stuck = 0;
    return;
  }
  car.prevDist = dist;
  const desired = Math.atan2(dx, dz);
  const diff = wrapAngle(desired - car.yaw);
  const turn = clamp(diff, -TUNING.steerTurnRate * dt, TUNING.steerTurnRate * dt);
  car.yaw = wrapAngle(car.yaw + turn);
  const steerTarget = clamp(diff * TUNING.steerTargetScale, TUNING.steerTargetMin, TUNING.steerTargetMax);
  car.wheelSteer += (steerTarget - car.wheelSteer) * (1 - Math.exp(-7 * dt));

  const yielding = blocked(car, cars, player);
  const turning = Math.abs(diff) > TUNING.turningThreshold;
  let targetSpeed = turning ? TUNING.turningTargetSpeed : TUNING.straightTargetSpeed;
  if (yielding) targetSpeed = 0;
  const limit = targetSpeed < car.speed ? TUNING.accelLimitFast * dt : TUNING.accelLimitSlow * dt;
  car.speed = Math.max(0, car.speed + clamp(targetSpeed - car.speed, -limit, limit));
  car.braking = yielding || targetSpeed + 0.4 < car.speed;
  if (car.speed < TUNING.minSpeedCheck && !yielding) car.stuck += dt;
  else car.stuck = 0;
  if (car.stuck > TUNING.stuckTime) {
    car.index += 1;
    car.stuck = 0;
    car.speed = 4;
  }
  car.x += Math.sin(car.yaw) * car.speed * dt;
  car.z += Math.cos(car.yaw) * car.speed * dt;
  car.vx = Math.sin(car.yaw) * car.speed;
  car.vz = Math.cos(car.yaw) * car.speed;
}

function blocked(car, cars, player) {
  const fx = Math.sin(car.yaw);
  const fz = Math.cos(car.yaw);
  const check = (x, z, reach) => {
    const dx = x - car.x;
    const dz = z - car.z;
    const ahead = dx * fx + dz * fz;
    const side = Math.abs(dx * fz + dz * -fx);
    return ahead > 0.5 && ahead < reach && side < 2.5;
  };
  if (check(player.x, player.z, 12)) return true;
  for (const other of cars) {
    if (other === car) continue;
    if (check(other.x, other.z, 9)) return true;
  }
  return false;
}

function separate(cars, player) {
  const minCar = TUNING.minCarDist;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      pushApart(cars[i], cars[j], minCar);
    }
    const dx = cars[i].x - player.state.x;
    const dz = cars[i].z - player.state.z;
    const dist = Math.hypot(dx, dz);
    if (dist >= minCar || dist < 1e-4) continue;
    const pen = minCar - dist;
    const nx = dx / dist;
    const nz = dz / dist;
    cars[i].x += nx * pen * 0.5;
    cars[i].z += nz * pen * 0.5;
    player.state.x -= nx * pen * 0.45;
    player.state.z -= nz * pen * 0.45;
    const vn = player.state.vx * -nx + player.state.vz * -nz;
    if (vn < 0) {
      player.state.vx -= vn * -nx;
      player.state.vz -= vn * -nz;
      player.noteImpact(-vn);
    }
    cars[i].speed *= TUNING.frictionNormal;
  }
}

function pushApart(a, b, minDist) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const dist = Math.hypot(dx, dz);
  if (dist >= minDist || dist < 1e-4) return;
  const pen = minDist - dist;
  const nx = dx / dist;
  const nz = dz / dist;
  a.x -= nx * pen * 0.5;
  a.z -= nz * pen * 0.5;
  b.x += nx * pen * 0.5;
  b.z += nz * pen * 0.5;
  a.speed *= TUNING.frictionPush;
  b.speed *= TUNING.frictionPush;
}

function extend(car) {
  const next = chooseNext(car.i, car.k, car.dir);
  car.points.push(approachPoint(car.i, car.k, car.dir));
  car.points.push(leavePoint(car.i, car.k, next));
  car.i += next.di;
  car.k += next.dk;
  car.dir = next;
  if (car.points.length > TUNING.maxPoints) {
    const drop = car.points.length - TUNING.pointsDrop;
    car.points.splice(0, drop);
    car.index = Math.max(0, car.index - drop);
  }
}

function chooseNext(i, k, arrive) {
  const pool = neighbors(i, k).filter((dir) => !(dir.di === -arrive.di && dir.dk === -arrive.dk));
  const options = pool.length ? pool : neighbors(i, k);
  const straight = options.find((dir) => dir.di === arrive.di && dir.dk === arrive.dk);
  if (straight && Math.random() < TUNING.straightChoiceProb) return straight;
  return options[(Math.random() * options.length) | 0];
}

function neighbors(i, k) {
  return DIRS.filter((dir) => {
    const ni = i + dir.di;
    const nk = k + dir.dk;
    return ni >= 0 && nk >= 0 && ni <= CITY.blocks && nk <= CITY.blocks;
  });
}

function rightOf(dir) {
  return { x: dir.dk, z: -dir.di };
}

function approachPoint(i, k, dir) {
  const right = rightOf(dir);
  return {
    x: i * CITY.cell - dir.di * 6 + right.x * 2.8,
    z: k * CITY.cell - dir.dk * 6 + right.z * 2.8,
  };
}

function leavePoint(i, k, dir) {
  const right = rightOf(dir);
  return {
    x: i * CITY.cell + dir.di * 6 + right.x * 2.8,
    z: k * CITY.cell + dir.dk * 6 + right.z * 2.8,
  };
}
