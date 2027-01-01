# Asset and third-party license inventory

Review date: 2026-12-09. Original creation and evidence limits are documented in [GAME_PROVENANCE.md](./GAME_PROVENANCE.md).

## Visual, code, and branding review

| Content | Observed evidence | Finding |
|---|---|---|
| Cars | Reviewed the mesh and material construction in `src/game/supercar.ts`, the racer presets, and rendered grids for all three circuits. | Cars are variations of a code-built supercar with generic stripes and colours. No manufacturer badge, named production model, sponsor logo, or imported vehicle mesh was identified. This is a visual and source review of this project, with no design-rights or trade-dress clearance. |
| Circuits, signage and scenery | Reviewed geometry, textures, and particles in `src/game/`, source references, and the production archive inventory. | Roads, scenery, checkered start banners, and generic chevron signs are built from geometry and canvas drawings. No imported photographs, track models, texture packs, or branded signage were identified. |
| UI and logo | Reviewed the HUD, title, inline favicon, declared dependencies and runtime resources. | The favicon is an inline game monogram. The UI uses Lucide React icons under ISC, with its MIT notice for Feather-derived portions, and system text fonts. No downloaded font files or third-party UI artwork were identified. The Bridge may show its own SDK loading branding, supplied as part of the upstream SDK. |
| Copied code or generated lookalikes | Reviewed repository history, game source and visible outputs. | No uncredited external asset or obvious branded replica was identified in the reviewed material. Source inspection cannot prove the absence of copied expression, and the original AI prompts, inputs, and code citation metadata were unavailable. |

## Bundled audio

The original source pages identify the licences below. CC BY attribution and the changes are recorded in the archive at `LICENSES/Audio-Credits.txt`, with credits also accessible from the circuit menu. MP3s ship in `audio/` and play locally. All five upstream files were downloaded again and transcoded independently from their originals. Each result matched the corresponding shipped MP3 byte for byte. The two Kenney files also matched the files from Kenney's official ZIPs byte for byte, with CC0 verified in each ZIP's included licence.

| File | Original and creator | Licence | Changes |
|---|---|---|---|
| `music.mp3` | [Cipher](https://incompetech.com/music/royalty-free/index.html?Search=Search&isrc=USUAN1100844) by Kevin MacLeod, ISRC USUAN1100844. [Source MP3](https://incompetech.com/music/royalty-free/mp3-royaltyfree/Cipher2.mp3). | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Re-encoded for smaller size. |
| `engine.mp3` | [Racing car engine sound loops](https://lpc.opengameart.org/content/racing-car-engine-sound-loops), `loop_2.wav`, by domasx2. The creator states that the set was redone from a public-domain recording. The old PD Sounds page was not available for a separate audit. | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Mono MP3 and level adjustment. |
| `drift.mp3` | [Car tire squeal skid loop](https://lpc.opengameart.org/content/car-tire-squeal-skid-loop), recorded by Tom Haigh (audible-edge), loop prepared by qubodup from [Freesound recording 71739](https://freesound.org/people/audible-edge/sounds/71739/?fend=ng&page=1), whose creator page identifies it as CC0. | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | Mono MP3 and level adjustment. |
| `impact.mp3` | [Impact Sounds](https://kenney.nl/assets/impact-sounds), `impactMetal_heavy_001.ogg`, by Kenney. [File mirror](https://cc0-sounds.exi.software/sounds/kenney_impactsounds/Audio/impactMetal_heavy_001.ogg). | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Mono MP3. |
| `beep.mp3` | [Digital Audio](https://kenney.nl/assets/digital-audio), `highUp.ogg`, by Kenney. [File mirror](https://cc0-sounds.exi.software/sounds/kenney_digitalaudio/Audio/highUp.ogg). | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Mono MP3. |

## Covers

The square, portrait, and landscape covers use the game's own rendered Coastal Breeze starting grid. Title lettering and a gradient were composited over the captures. The covers inherit the game's existing visual provenance. No font files or additional third-party images are distributed with them. Windows-supplied font lettering is rasterized in the cover JPEGs. Microsoft permits this type of graphic output subject to its stated application restrictions. [Microsoft Windows font FAQ](https://learn.microsoft.com/en-gb/typography/fonts/font-faq)

## Bundled software licenses

The production build copies the following upstream license files into `dist/LICENSES/` and the submission ZIP. The GNU GPL v3 text is included because the Bridge LGPL notice refers to it.

| Software included in the build | Version | License | Upstream source |
|---|---:|---|---|
| Playgama Bridge | 2.5.2 | LGPL-3.0-or-later | [Playgama/bridge](https://github.com/Playgama/bridge) |
| React | 19.x | MIT | [facebook/react](https://github.com/facebook/react) |
| React DOM | 19.x | MIT | [facebook/react](https://github.com/facebook/react) |
| Three.js | 0.187.x | MIT | [mrdoob/three.js](https://github.com/mrdoob/three.js) |
| Lucide React | 0.546.x | ISC, with MIT for Feather-derived portions | [lucide-icons/lucide](https://github.com/lucide-icons/lucide) |
| React Scheduler | 0.28.0 | MIT | [facebook/react](https://github.com/facebook/react/tree/main/packages/scheduler) |
| Tailwind CSS | 4.3.5 | MIT | [tailwindlabs/tailwindcss](https://github.com/tailwindlabs/tailwindcss) |
| Rolldown runtime | Resolved by Vite 8.4.1 | MIT | [rolldown/rolldown](https://github.com/rolldown/rolldown) |
| GNU GPL text referenced by LGPL | 3.0 | GPL-3.0 | [GNU license text](https://www.gnu.org/licenses/gpl-3.0.txt) |

Versions shown are the resolved dependency families in this build. Exact npm versions are recorded in `package-lock.json`.

## Playgama Bridge LGPL distribution

- The independent browser runtime in the ZIP is the unmodified Playgama Bridge 2.5.2 release. The npm runtime matched the official release asset byte for byte. Runtime SHA-256 `b6621d63daf9972a1c8fbf3c19a480fb151ba0e03af883dbb301099959a5cc86`. [Official release](https://github.com/Playgama/bridge/releases/tag/v2.5.2)
- Exact upstream corresponding source is included as `LICENSES/Playgama-Bridge-2.5.2-source.zip`, at commit `c57985a70a6e774f8c3f33458f6c51f1fbe32b37`. It includes the library source, build scripts, build configuration, and dependency lockfile. Source archive SHA-256 `ba5937c110ba447f872703d77df209c936f6669bc68b64b6294d7d448b8b52b3`. This copy avoids relying solely on source availability from another server. [Exact upstream source](https://github.com/Playgama/bridge/tree/c57985a70a6e774f8c3f33458f6c51f1fbe32b37)
- The local notice and both full licence texts ship in `LICENSES/`. The circuit menu exposes the Bridge notice. The notice gives recipients the source build and library replacement steps, and permits recombination and reverse engineering for debugging library modifications. It addresses LGPL section 4 and its reference to GPL section 6. The distribution includes the application modules and assets in a reusable form alongside the separate Bridge script. [LGPL v3](https://www.gnu.org/licenses/lgpl-3.0.html) ? [GPL v3](https://www.gnu.org/licenses/gpl-3.0.html)
- The game uses Bridge via `window.bridge` and imports only its TypeScript declarations. The compiled application does not depend on a bundled copy of the npm Bridge shim. Chrome initialized and reached the game menu both with the stock Bridge and with a separately served modified, interface-compatible Bridge file. The test build had an observable marker to confirm the replacement loaded. The same test verified the source archive and licence notice were available on the local HTTP server.

## Unresolved release questions

- The creator's account supplies an origin for the game. Original inputs, citation records and human contributions remain unverified. Google does not claim original output ownership under the reviewed terms, which does not establish a copyright claim, exclusivity, or clearance of third-party rights. See [GAME_PROVENANCE.md](./GAME_PROVENANCE.md).
- No formal trademark, design-rights, code-similarity, or Playgama catalog originality clearance was performed. Platform assessment of AI-assisted content remains open.
- Verify that the actual storefront preserves the notice, matching source and replaceable runtime for recipients, or offers a no-charge copy of the complete ZIP with those materials. Review any storefront or publisher terms for restrictions that conflict with LGPL permissions. If a platform substitutes its own Bridge binary, the source shipped or made available must match the version recipients receive. Hosted behaviour is unverified because this build was not uploaded.

### Sunset GT redesign (2027-01-02)

- `src/assets/images/sunset_gt_home.webp`: original AI-generated game key art based on the project owner's supplied concept, with interface elements excluded; compressed to WebP for runtime. It is illustrative menu/loading artwork, not a screenshot of the driveable in-game model.
- `src/game/gtBody.ts`: original authored procedural GT chassis mesh used by the existing starter-car rig in the garage and gameplay. No third-party vehicle mesh, logo, or brand was introduced. This review does not establish exclusive rights or formal clearance.
- The AI Studio reference folder remains in source control for review but is omitted from the production bundle.
