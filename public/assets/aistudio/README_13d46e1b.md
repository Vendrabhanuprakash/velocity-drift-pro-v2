# Skyline Foundry

Standalone three-tier free-stunt arena prototype in React Three Fiber / Three.js. All vehicles, arena geometry and lighting are procedural; no project integrations, asset URLs, SDKs, persistence or ads.

## Run

Requires Node.js 20.19+ or 22.12+ (Node 24 recommended).
```bash
npm install
npm run dev
```
Open the local URL printed by Vite. Production build: `npm run build`. Serve the resulting `dist/` directory using an HTTP static server; do not open index.html directly from disk.

## Controls

- WASD / arrows: drive, brake/reverse and steer.
- Space: handbrake and drift.
- Shift: boost while accelerating.
- R or HUD Respawn: instant reset at the current sector, preserving total score.
- 1/2/3 or sector HUD: jump to ground/mid/sky checkpoints.
- C or camera selector: chase, overview, orbit. Drag/zoom in orbit.
- Car selector: roadster, hatch, muscle, hypercar.
- Touch buttons appear on coarse-pointer devices.

## Try these routes

**Ground**: Follow any of the five elliptical lane loops around the yard. Pass trucks with clearance and use handbrake around the banked perimeter. The west access ramp leads to the mid tier.
**Mid**: Starting at the checkpoint, accelerate straight across the small kicker and gap. Brake or turn onto the side bypass after landing. Foam barriers, cones and signs react to contact. Continue north for the sky ascent.
**Sky**: Start from the sky checkpoint with the car pointed along +X, hold throttle straight on the amber-edged runway. The kicker gently regulates launch speed to help reach the two rings. Stay centered to land on the narrow bonus deck. Continue over the sloped exit and steep chute to the yard. A missed jump that enters the cyan catch trough triggers magnetic recovery.

## Porting guide

- `src/arena.ts`: pure typed surface/prop/ring/traffic data. Each of buildGround/buildMid/buildSky can be imported independently. Surface heights use planar slopes; a surface query selects the highest drivable surface below a ceiling.
- `src/vehicle.ts`: fixed-step arcade simulation, four wheel contact samples, launch assist, steering/drift, gravity, midair stabilization, traffic and prop contact, sector reset, class presets. Simulation is UI- and Three.js-independent.
- `src/scoring.ts`: Combo.add(kind, points, label), timer, chain multiplier, event callback `combo.onEvent = event => ...`. Score survives sector resets.
- `src/ArenaView.tsx` / `src/CarView.tsx`: procedural R3F geometry. Replace visual assets freely without replacing scoring.
- `src/App.tsx`: input, HUD, camera rig, class selector; fixed 120 Hz step with frame-time cap.

## Scope and limitations

The arena is a first-pass arcade prototype, not a production rigid-body simulation. Truck contact approximates a vehicle footprint; support columns, edge markings and the stylized guard structures are decorative rather than physically collidable. Surface queries and four contact samples drive grounding; tires and suspension are visual approximations. Breakable props tip and collapse procedurally rather than fracturing into dynamic debris. Ring launch assistance is intentionally tuned to make the route approachable. Automatic reset handles non-finite/out-of-bounds positions and magnetic recovery; manual sector reset is always available. No audio or storage.

Run `npm test` on Node 22.13+ to exercise pure simulation logic. The included tests cover sector grounding, acceleration, sky route and high landing, catch recovery, reset, scoring callback/expiry and chunk/traffic data.
