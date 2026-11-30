# ULTIMATE FPS — Next-Generation Browser Shooter

A playable, single-player AI-driven first-person shooter built entirely with HTML5, CSS3, JavaScript and WebGL (Three.js). No accounts, no subscriptions, no external servers, no paid APIs. Works locally after extraction.

## Project Structure

```
/ULTIMATE_FPS
  index.html              # Entry point
  README.md               # This file
  start.sh                # Local development server launcher
  /src
    /engine               Game.js, Renderer.js, Input.js, Audio.js, Utils.js
    /player               Player.js, Camera.js, Movement.js
    /weapons              Weapon.js, WeaponTypes.js, MuzzleFlash.js
    /ai                   AI.js, AISystem.js
    /maps                 MapBuilder.js
    /systems              World.js, GameMode.js, Conquest.js, TeamDeathmatch.js, Progression.js
    /ui                   UI.js
    /lib                  three.module.js, PointerLockControls.js (vendored)
  /assets                 (procedural textures & audio generated at runtime)
  /data                   (weapon & map config in code)
```

## Launch Instructions

### Option 1: Double-click (file://)
Open `ULTIMATE_FPS/index.html` directly in a modern desktop browser (Chrome, Edge, Firefox).  
All textures and sounds are generated procedurally, so no external files are required.

> Some browsers restrict Web Audio / pointer lock on `file://`. If the game does not start or audio is silent, use Option 2 or 3.

### Option 2: Local HTTP server (recommended)

From the `ULTIMATE_FPS` folder:

```bash
# Python 3 (built-in)
python3 -m http.server 8080
# then open: http://localhost:8080

# or via the startup script
./start.sh
```

The game must be served over HTTP for pointer lock and Web Audio to work reliably.

### Option 3: GitHub Pages (play online)

The game is a single self-contained `index.html` — no external assets, no CORS issues. To host it on GitHub Pages:

1. Create a new repository on GitHub (e.g. `ultimate-fps`).
2. Upload all files from the `ULTIMATE_FPS` folder to the repository root.
3. Go to **Settings → Pages** in your repository.
4. Under **Build and deployment → Source**, select **Deploy from a branch**.
5. Select branch `main` (or `master`) and folder `/ (root)`, then click **Save**.
6. After a minute, your game is live at: `https://<your-username>.github.io/ultimate-fps/`

Because GitHub Pages serves over HTTPS, pointer lock and Web Audio are fully enabled — no focus overlay workarounds needed. Just click **Play / AI Battle** → **Conquest** and start playing.


## Controls

| Key | Action |
|-----|--------|
| W / A / S / D | Move forward / left / back / right |
| Shift | Sprint |
| Alt | Tactical sprint |
| C | Crouch (toggle) |
| Z | Prone (toggle) |
| Space | Jump |
| Mouse move | Look around |
| Left Click | Fire weapon |
| Right Click | Aim down sights (hold) |
| R | Reload |
| F | Interact |
| V | Throw grenade |
| 1 / 2 / 3 / 4 | Select weapon slot |
| ESC | Open / close main menu |

## Game Modes

- **Conquest** — Ticket-based large-scale warfare with capture points. Bleed enemy tickets by holding the majority of points and eliminating opponents.
- **Team Deathmatch** — First team to the score limit wins. Respawn enabled.
- **Training Ground** — Weapon testing, target practice, movement training.

## Features

- Six weapon classes with unique models, recoil, spread, reload, ADS, and muzzle flash
- Hitscan shooting with bullet tracers, impact effects, hit markers, and damage falloff
- Full movement system: walk, sprint, tactical sprint, crouch, prone, jump, slide
- Intelligent AI with state machine (patrol, chase, attack, take cover, retreat, investigate), line-of-sight detection, and flanking
- Procedural urban maps with buildings (some with accessible interiors), streets, cover objects, capture points, and spawn zones
- Destructible cover, breakable windows, doors, explosive damage, debris
- Grenades with cook-time physics and blast damage
- Military-themed HUD: ammo, health, armor, compass, minimap, kill feed, objective notifications, squad panel, capture indicators
- Main menu with loadout, classes, progression, statistics, settings
- Local progression (XP, levels, unlocks, stats, match history) stored via IndexedDB / LocalStorage
- Spatial 3D audio (weapon fire, footsteps, explosions, impacts) synthesized with the Web Audio API
- Performance display (FPS), graphics settings, frustum culling via Three.js

## Technical Notes

- Three.js is vendored locally under `src/lib/` for offline use.
- No external asset downloads; all models are built from Three.js primitives and all audio is synthesized.
- Player profile and progression persist in IndexedDB (with LocalStorage fallback).
- Designed for desktop keyboard + mouse. Gamepad detection is present in the input layer.

## Browser Compatibility

Modern Chrome, Edge, or Firefox with WebGL 1.0+ and Web Audio API support. Pointer lock is required for mouse look.
