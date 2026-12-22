# City Drive

![City Drive gameplay](screenshots/city-drive-driving.png)

City Drive is a fast, browser-based 3D driving game built with Three.js and Vite. Explore a stylized city, follow objective pins, dodge traffic, and use drifting to navigate tight streets.

## Highlights

- Procedurally assembled 3D city with roads, sidewalks, buildings, and street details
- Responsive arcade driving with acceleration, braking, steering, and handbrake drift
- Traffic vehicles and collision-aware driving
- Objective markers with live distance tracking
- Speedometer, gear indicator, score, minimap, and surface feedback
- Four camera modes: Chase, Close, Hood, and High
- Keyboard and touch controls
- Procedural Web Audio engine sounds and effects

## Screenshots

### Starting position

![City Drive starting position](screenshots/city-drive-start.png)

### Driving through the city

![City Drive driving through the city](screenshots/city-drive-driving.png)

### High camera view

![City Drive high camera view](screenshots/city-drive-high-camera.png)

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Accelerate | `W` | `W` |
| Brake / reverse | `S` | `S` |
| Steer left | `A` | `A` |
| Steer right | `D` | `D` |
| Handbrake / drift | `Space` | `Drift` |
| Cycle camera | `C` | - |
| Reset car | `R` | - |

## Run locally

Requirements:

- Node.js 20.19+ or 22.12+
- npm

```bash
npm install
npm run dev
```

Open the local URL printed by Vite, typically `http://localhost:5173`.

## Production build

```bash
npm run build
npm run preview
```

The production files are generated in `dist/`.

## Project structure

```text
.
├── audio.js       # Procedural engine and effect audio
├── camera.js      # Chase, close, hood, and high camera modes
├── car.js         # Player vehicle physics and rendering
├── city.js        # City geometry, roads, and colliders
├── main.js        # Game loop, input, HUD, and orchestration
├── minimap.js     # Minimap rendering
├── traffic.js     # Traffic vehicles and movement
├── tracks.js      # Track and route helpers
├── utils.js       # Shared utilities
├── screenshots/   # README screenshots
├── index.html
├── style.css
└── package.json
```

## Technology

- [Three.js](https://threejs.org/) for 3D rendering
- [Vite](https://vite.dev/) for development and production builds
- Vanilla JavaScript, HTML, and CSS
- Web Audio API for procedural sound
