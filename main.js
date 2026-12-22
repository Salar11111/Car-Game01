import * as THREE from "three";
import { createCity } from "./city.js";
import { createPlayer } from "./car.js";
import { createChaseCamera } from "./camera.js";
import { createTraffic } from "./traffic.js";
import { createMinimap } from "./minimap.js";
import { createAudio } from "./audio.js";

const STEP = 1 / 60;
const SHADOW_EXTENT = 96;

export class InputManager {
  constructor() {
    this.keys = new Set();
    this.touchKeys = new Set();
  }

  init(canvas) {
    const onKeydown = (event) => {
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code))
        event.preventDefault();
      this.keys.add(event.code);
    };

    const onKeyup = (event) => this.keys.delete(event.code);

    const onBlur = () => this.clear();

    const touchPairs = document.querySelectorAll("[data-control]");
    touchPairs.forEach((button) => {
      const code = button.dataset.control;
      const press = (event) => {
        event.preventDefault();
        button.setPointerCapture?.(event.pointerId);
        this.touchKeys.add(code);
      };
      const release = (event) => {
        event.preventDefault();
        this.touchKeys.delete(code);
      };
      button.addEventListener("pointerdown", press);
      button.addEventListener("pointerup", release);
      button.addEventListener("pointercancel", release);
      button.addEventListener("pointerleave", release);
    });

    window.addEventListener("keydown", onKeydown);
    window.addEventListener("keyup", onKeyup);
    window.addEventListener("blur", onBlur);
  }

  get throttle() {
    const up = this.keys.has("KeyW") || this.keys.has("ArrowUp") || this.touchKeys.has("KeyW");
    const down = this.keys.has("KeyS") || this.keys.has("ArrowDown") || this.touchKeys.has("KeyS");
    return up === down ? 0 : up ? 1 : -1;
  }

  get steer() {
    const left = this.keys.has("KeyA") || this.keys.has("ArrowRight") || this.touchKeys.has("KeyA");
    const right = this.keys.has("KeyD") || this.keys.has("ArrowLeft") || this.touchKeys.has("KeyD");
    return left === right ? 0 : left ? 1 : -1;
  }

  get handbrake() {
    return this.keys.has("Space") || this.touchKeys.has("Space");
  }

  clear() {
    this.keys.clear();
    this.touchKeys.clear();
  }
}

export class HUD {
  constructor() {
    this.speedEl = document.querySelector("#speed");
    this.speedFill = document.querySelector("#speed-fill");
    this.gearEl = document.querySelector("#gear");
    this.scoreEl = document.querySelector("#score");
    this.distanceEl = document.querySelector("#distance");
    this.objectiveEl = document.querySelector("#objective");
    this.surfaceEl = document.querySelector("#surface");
    this.slideEl = document.querySelector("#slide");
    this.vignetteEl = document.querySelector("#vignette");
    this.cameraEl = document.querySelector("#camera-name");
    this.hintEl = document.querySelector("#hint");
  }

  init() {
    window.setTimeout(() => this.hintEl.classList.add("faded"), 8000);
  }

  updateSpeed(kmh) {
    this.speedEl.textContent = String(kmh);
    this.speedFill.style.width = `${Math.min(100, (kmh / 200) * 100)}%`;
  }

  updateGear(kmh, forwardSpeed) {
    let gear = "5";
    if (forwardSpeed < -0.6) gear = "R";
    else if (kmh < 2) gear = "N";
    else if (kmh < 40) gear = "1";
    else if (kmh < 80) gear = "2";
    else if (kmh < 120) gear = "3";
    else if (kmh < 160) gear = "4";
    this.gearEl.textContent = gear;
  }

  updateScore(score) {
    this.scoreEl.textContent = `Score ${score}`;
    this.scoreEl.classList.remove("pop");
    void this.scoreEl.offsetWidth;
    this.scoreEl.classList.add("pop");
  }

  updateDistance(dist) {
    this.distanceEl.textContent = `${Math.round(dist)} m`;
  }

  updateObjective(dist) {
    this.objectiveEl.classList.toggle("near", dist < 28);
  }

  updateSurface(surface) {
    this.surfaceEl.hidden = !surface;
    this.surfaceEl.textContent = surface || "";
    this.surfaceEl.dataset.kind = surface || "";
  }

  updateSlide(hidden) {
    this.slideEl.hidden = hidden;
  }

  updateVignette(speed) {
    this.vignetteEl.style.setProperty("--boost", String(Math.min(1, speed / 30)));
  }

  updateCamera(name) {
    this.cameraEl.textContent = name;
  }
}

function createMarker() {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 2.2, 8),
    new THREE.MeshStandardMaterial({
      color: 0x6dffe0,
      emissive: 0x14685c,
      emissiveIntensity: 0.7,
      roughness: 0.4,
    }),
  );
  pole.position.y = 1.1;
  const beacon = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    new THREE.MeshStandardMaterial({
      color: 0x6dffe0,
      emissive: 0x6dffe0,
      emissiveIntensity: 0.85,
      roughness: 0.28,
    }),
  );
  beacon.position.y = 2.45;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.7, 0.95, 24),
    new THREE.MeshBasicMaterial({
      color: 0x6dffe0,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  group.add(pole, beacon, ring);
  return group;
}

function readInput(inputManager) {
  return {
    throttle: inputManager.throttle,
    steer: inputManager.steer,
    handbrake: inputManager.handbrake,
  };
}

function placeMarker(city, player, marker, initial) {
  const avoidDist = initial ? 40 : 58;
  const spot = city.randomRoadPoint(player.state.x, player.state.z, avoidDist);
  marker.position.set(spot.x, 0, spot.z);
}

function updateShadow(x, z, sun, SHADOW_EXTENT) {
  const texel = (SHADOW_EXTENT * 2) / 2048;
  const sx = Math.round(x / texel) * texel;
  const sz = Math.round(z / texel) * texel;
  sun.target.position.set(sx, 0, sz);
  sun.position.set(sx - 26, 48, sz + 16);
  sun.target.updateMatrixWorld();
}

export function init(canvas) {
  /**
   * Initialize the City Drive game.
   * Sets up the Three.js renderer, scene, city, player, traffic, camera, HUD, and input.
   * Starts the game loop.
   * @param {HTMLCanvasElement} canvas - The game canvas element
   * @throws {Error} If the canvas or WebGL context is unavailable
   */
  const inputManager = new InputManager();
  inputManager.init(canvas);

  if (!canvas) {
    throw new Error("Game canvas is unavailable");
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch (error) {
    document.querySelector("#webgl-error").hidden = false;
    canvas.hidden = true;
    throw error;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const sky = new THREE.Color(0xc5d4e6);
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 90, 340);

  const hemi = new THREE.HemisphereLight(0xf2e2c8, 0x7d6a58, 0.48);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd0a4, 2.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 130;
  sun.shadow.camera.left = -SHADOW_EXTENT;
  sun.shadow.camera.right = SHADOW_EXTENT;
  sun.shadow.camera.top = SHADOW_EXTENT;
  sun.shadow.camera.bottom = -SHADOW_EXTENT;
  sun.shadow.bias = -0.00018;
  sun.shadow.normalBias = 0.035;
  scene.add(sun);
  scene.add(sun.target);

  const audio = createAudio();
  audio.resume();

  const city = createCity(scene, renderer);
  const player = createPlayer(scene, city);
  const traffic = createTraffic(scene, player);
  const chase = createChaseCamera(window.innerWidth / window.innerHeight);
  const minimap = createMinimap(document.querySelector("#minimap"), city);

  const hud = new HUD();
  hud.init();

  const marker = createMarker();
  scene.add(marker);

  let score = 0;
  let cooldown = 0;
  placeMarker(city, player, marker, true);

  let last = performance.now();
  let accumulator = 0;
  let clock = 0;

  if (import.meta.env.DEV) {
    window.__cityDrive = { player, traffic, city, chase, input: inputManager };
  }

  window.addEventListener("keydown", (event) => {
    audio.resume();
    if (event.code === "KeyR" && !event.repeat) player.reset();
    if (event.code === "KeyC" && !event.repeat) hud.updateCamera(chase.cycle());
  });
  window.addEventListener("pointerdown", () => audio.resume());

  window.addEventListener("resize", () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    chase.resize(window.innerWidth / window.innerHeight);
  });

  function frame(now) {
    const frameDt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += frameDt;
    accumulator += frameDt;

    const input = readInput(inputManager);
    let steps = 0;
    while (accumulator >= STEP && steps < 5) {
      player.savePrev();
      traffic.savePrev();
      player.step(STEP, input, city);
      traffic.step(STEP, city.colliders);
      accumulator -= STEP;
      steps += 1;
    }
    const alpha = accumulator / STEP;
    player.applyRender(alpha);
    traffic.applyRender(alpha);
    player.updateEffects(frameDt);
    traffic.present(frameDt);

    const pose = player.pose();
    chase.update(frameDt, pose, city.colliders);
    const impact = player.consumeKick();
    if (impact > 1.2) {
      chase.shake(Math.min(0.22, impact * 0.012));
      audio.impact(impact);
    }
    audio.update(pose.speed, input.throttle);

    cooldown = Math.max(0, cooldown - frameDt);
    marker.rotation.y += frameDt * 0.8;
    const pulse = 1 + Math.sin(clock * 3) * 0.08;
    marker.children[1].scale.set(pulse, pulse, pulse);
    const dist = Math.hypot(pose.x - marker.position.x, pose.z - marker.position.z);
    if (dist < 4.8 && cooldown <= 0) {
      score += 1;
      cooldown = 0.55;
      placeMarker(city, player, marker, false);
      audio.chime();
      hud.updateScore(score);
    }

    updateShadow(pose.x, pose.z, sun, SHADOW_EXTENT);
    minimap.draw(pose, traffic.snapshot(), marker.position);
    hud.updateSpeed(Math.round(Math.abs(pose.speed) * 3.6));
    hud.updateGear(Math.round(Math.abs(pose.speed) * 3.6), pose.forwardSpeed);
    hud.updateDistance(dist);
    hud.updateObjective(dist);
    hud.updateSurface(pose.surface);
    hud.updateSlide(Math.abs(pose.lateralSpeed) < 3.2);
    hud.updateVignette(Math.abs(pose.speed));

    renderer.render(scene, chase.camera);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

init(document.querySelector("#game"));