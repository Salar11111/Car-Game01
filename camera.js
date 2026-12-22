import * as THREE from "three";
import { segmentCast } from "./city.js";

export const CAMERA_TUNING = {
  lookLead: 1.2,
  fovLow: 55,
  fovHigh: 68,
  fovStiffness: 3.2,
  speedForFov: 46,
  minDistance: 0.85,
  clipClearance: 0.7,
};

const MODES = [
  { name: "Chase", distance: 7.6, height: 2.55, lookAhead: 4.6, lookHeight: 1.15, stiffness: 7.2, clip: true },
  { name: "Close", distance: 5.05, height: 1.8, lookAhead: 6.2, lookHeight: 1.05, stiffness: 10, clip: true },
  { name: "Hood", distance: -0.7, height: 1.52, lookAhead: 22, lookHeight: 1.25, stiffness: 18, clip: false },
  { name: "High", distance: 11.5, height: 10, lookAhead: 1.4, lookHeight: 0.2, stiffness: 4.2, clip: true },
];

export function createChaseCamera(aspect) {
  const camera = new THREE.PerspectiveCamera(CAMERA_TUNING.fovLow, aspect, 0.12, 720);
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const rig = {
    x: 0,
    y: 4,
    z: -10,
    lx: 0,
    ly: 1,
    lz: 0,
    fov: CAMERA_TUNING.fovLow,
    shake: 0,
    time: 0,
    ready: false,
    mode: 0,
  };

  return {
    camera,
    modeName() {
      return MODES[rig.mode].name;
    },
    cycle() {
      rig.mode = (rig.mode + 1) % MODES.length;
      rig.ready = false;
      rig.clipAllowed = null;
      return MODES[rig.mode].name;
    },
    resize(nextAspect) {
      camera.aspect = nextAspect;
      camera.updateProjectionMatrix();
    },
    shake(amount) {
      rig.shake = Math.min(0.28, Math.max(rig.shake, amount));
    },
    update(dt, pose, colliders) {
      const tune = CAMERA_TUNING;
      const mode = MODES[rig.mode];
      const fx = Math.sin(pose.yaw);
      const fz = Math.cos(pose.yaw);
      const speed = Math.hypot(pose.vx ?? 0, pose.vz ?? 0);
      const speed01 = Math.min(1, speed / tune.speedForFov);
      const stretch = mode.distance > 2;
      const distance = stretch ? mode.distance * (1 + speed01 * 0.32) : mode.distance;
      const lookAhead = mode.lookAhead * (1 + speed01 * (stretch ? 0.42 : 0.12));
      const steerLead = -(pose.steer ?? 0) * (0.85 + speed01 * 2.8);
      const rx = fz;
      const rz = -fx;
      const desiredX = pose.x - fx * distance;
      const desiredY = mode.height + (stretch ? speed01 * 0.42 : 0);
      const desiredZ = pose.z - fz * distance;
      const lookX = pose.x + fx * lookAhead + rx * steerLead;
      const lookY = mode.lookHeight;
      const lookZ = pose.z + fz * lookAhead + rz * steerLead;
      const cornerRoll = stretch ? THREE.MathUtils.clamp(-(pose.steer ?? 0) * speed01 * 0.07, -0.055, 0.055) : 0;

      if (!rig.ready) {
        rig.x = desiredX;
        rig.y = desiredY;
        rig.z = desiredZ;
        rig.lx = lookX;
        rig.ly = lookY;
        rig.lz = lookZ;
        rig.roll = cornerRoll;
        rig.ready = true;
      } else {
        const follow = 1 - Math.exp(-mode.stiffness * 0.78 * dt);
        const yFollow = 1 - Math.exp(-mode.stiffness * 0.42 * dt);
        const lookFollow = 1 - Math.exp(-mode.stiffness * tune.lookLead * dt);
        rig.x += (desiredX - rig.x) * follow;
        rig.y += (desiredY - rig.y) * yFollow;
        rig.z += (desiredZ - rig.z) * follow;
        rig.lx += (lookX - rig.lx) * lookFollow;
        rig.ly += (lookY - rig.ly) * lookFollow;
        rig.lz += (lookZ - rig.lz) * lookFollow;
        rig.roll += (cornerRoll - (rig.roll ?? 0)) * (1 - Math.exp(-4.5 * dt));
      }

      const focusX = pose.x;
      const focusZ = pose.z;
      const dx = rig.x - focusX;
      const dz = rig.z - focusZ;
      const dist = Math.hypot(dx, dz) || 1;
      const hit = mode.clip ? segmentCast(focusX, focusZ, rig.x, rig.z, colliders, 0.6) : null;
      const clipTarget = hit !== null ? Math.min(dist, Math.max(tune.minDistance, hit * dist - tune.clipClearance)) : dist;
      if (!rig.ready || rig.clipAllowed == null) rig.clipAllowed = clipTarget;
      rig.clipAllowed += (clipTarget - rig.clipAllowed) * (1 - Math.exp(-14 * dt));
      const allowed = rig.clipAllowed;
      const dirx = dx / dist;
      const dirz = dz / dist;
      const camX = focusX + dirx * allowed;
      const camZ = focusZ + dirz * allowed;
      const clipped = hit !== null && allowed < dist - 0.05;
      const heightBlend = clipped ? THREE.MathUtils.clamp(allowed / Math.max(mode.distance, 1), 0.35, 1) : 1;
      const camY = clipped ? 1.15 + (rig.y - 1.15) * heightBlend : rig.y;

      const fovTarget = tune.fovLow + (tune.fovHigh - tune.fovLow) * speed01;
      rig.fov += (fovTarget - rig.fov) * (1 - Math.exp(-tune.fovStiffness * dt));

      rig.time += dt;
      rig.shake *= Math.exp(-9 * dt);

      const lookDirX = rig.lx - camX;
      const lookDirY = rig.ly - camY;
      const lookDirZ = rig.lz - camZ;
      const lookLen = Math.hypot(lookDirX, lookDirY, lookDirZ) || 1;
      const fwx = lookDirX / lookLen;
      const fwz = lookDirZ / lookLen;
      let rightX = fwz;
      let rightZ = -fwx;
      const rightLen = Math.hypot(rightX, rightZ) || 1;
      rightX /= rightLen;
      rightZ /= rightLen;
      const roll = rig.roll ?? 0;
      const upX = rightX * Math.sin(roll);
      const upY = Math.cos(roll);
      const upZ = rightZ * Math.sin(roll);

      camera.up.set(upX, upY, upZ);
      camera.position.set(camX, camY, camZ);
      camera.lookAt(rig.lx, rig.ly, rig.lz);
      if (Math.abs(camera.fov - rig.fov) > 0.02) {
        camera.fov = rig.fov;
        camera.updateProjectionMatrix();
      }
      if (rig.shake > 0.001) {
        right.set(1, 0, 0).applyQuaternion(camera.quaternion);
        up.set(0, 1, 0).applyQuaternion(camera.quaternion);
        camera.position.addScaledVector(up, rig.shake * 0.8);
        camera.position.addScaledVector(right, Math.sin(rig.time * 16) * rig.shake * 0.22);
      }
    },
  };
}
