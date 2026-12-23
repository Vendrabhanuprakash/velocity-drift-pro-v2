# Velocity Drift Pro

Velocity Drift Pro is a React, TypeScript, Three.js and Vite racing game prepared for Playgama Bridge. It keeps the original three-circuit championship, drift scoring, nitro, AI racers, minimap, collision response, unlockable circuits and saved progress.

## Development

```sh
npm ci
npm run dev
npm run lint
npm run build
```

The Playgama Bridge SDK is bundled locally with the build. Its local-development mock lets the game run in a normal browser without a Playgama host. Persistent progress is accessed only through Bridge Storage; local browser storage is not used.

## Production and submission

`npm run build` creates `dist/`. The build includes `index.html` at its root, `playgama-bridge-config.json`, the local Bridge runtime, game chunks and bundled third-party license notices. The ZIP for upload must contain the *contents* of `dist/` at its root, not a parent `dist/` folder. Do not include source files, `.env` files, Git data or `node_modules`.

The package prepared for this project is `velocity-drift-pro-playgama.zip`. Upload it through the Playgama developer portal, run the QA Tool, and submit it for moderation yourself. A qualification/sandbox release can skip moderation, but the game reaches the full Playgama catalog only after moderation. No game has been uploaded or published by this project.

## Playgama listing draft

- **Title:** Velocity Drift Pro
- **Short description:** Race scenic circuits, master high-speed drifts and charge nitro in a 3D championship.
- **Detailed description:** Take the wheel in Velocity Drift Pro, a 3D circuit racer with three increasingly challenging tracks. Compete against five rivals, powerslide through corners to build drift score and nitro, earn coins, and unlock new circuits. Choose a chase or cockpit camera and race with keyboard or touch controls.
- **Suggested category:** Driving (`driving` in the Playgama Developer Console).
- **Search tags:** racing, car, driving, drift, 3D, nitro, circuit, championship.
- **Languages:** English.
- **Devices:** Desktop and mobile; portrait and landscape are supported by the game layout. Verify the device and orientation selections in the portal.
- **Features:** Single-player racing, circuit progression, scoring and in-game currency. Do not declare leaderboards, multiplayer, purchases or other Bridge features.

### Controls

- **Desktop:** W / Up to accelerate; S / Down to brake; A / Left and D / Right to steer; Space to use nitro; C to change camera; P to pause.
- **Touch:** Hold the one-thumb driving pad to accelerate. Slide left or right to steer, up to boost, or down to brake. Separate pedals are available in the circuit menu.
- **Drifting:** Steer while braking; a drift builds score and restores nitro.

### Covers and release checklist

The JPEG covers in `covers/` are separate from the game ZIP. The Playgama Console requires 800 × 800 square, 1080 × 1920 portrait, and 1920 × 1080 landscape art.

See [ASSET_LICENSES.md](./ASSET_LICENSES.md) for the audio sources and [PLAYGAMA_COMPATIBILITY.md](./PLAYGAMA_COMPATIBILITY.md) for verification and outstanding release gates.

## References

- [Playgama game requirements](https://wiki.playgama.com/playgama/game-requirements.md)
- [Playgama Bridge API and required steps](https://wiki.playgama.com/playgama/bridge-sdk/api.md)
- [Submitting a game](https://wiki.playgama.com/playgama/submitting-a-game.md)
