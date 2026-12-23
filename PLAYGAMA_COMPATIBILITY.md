# Playgama compatibility report

**Review date:** 2026-12-09  
**Project:** Velocity Drift Pro (React / TypeScript / Three.js / Vite)  
**Bridge package:** `@playgama/bridge` 2.5.2  
**Publication state:** Not uploaded, not submitted and not published. No moderation result is claimed.

## Status key

- **PASS** — verified in source, build output or local browser check as stated.
- **FAIL** — known requirement is not met by this build.
- **MANUAL VERIFICATION REQUIRED** — requires the Playgama QA Tool, a real supported device/browser, rights confirmation or publisher action.
- **NOT APPLICABLE** — the game does not offer the feature or case covered by the requirement.

## SDK and startup

| Requirement | Status | Evidence / remaining work |
|---|---|---|
| 1.1.1 Current Bridge SDK | PASS | npm resolved the pinned 2.5.2 release, the current stable release listed by upstream on the review date. |
| 1.1.2 Required Bridge steps | PASS | Local SDK script is injected first in `<head>` by the official Vite plugin; bootstrap awaits `bridge.initialize()` before importing the game. Config is shipped next to `index.html`; storage, language, readiness, audio, pause and interstitial calls are wired. |
| 1.1.3 Declared platform features | PASS | Listing draft declares only single-player racing, progression and in-game currency. No leaderboard, purchases or multiplayer feature is claimed. |
| 1.2.1 External registration required | PASS | No sign-in or external account is needed to start. |
| 1.2.2 Forced sign-in | PASS | No login prompt or authorization flow exists. |
| 1.2.3 Optional sign-in behavior | NOT APPLICABLE | The game has no sign-in feature. |
| 1.2.4 External analytics | PASS | Progression uses Bridge lifecycle events. Aggregated frame metrics are sent through Bridge only on Playgama and its sandbox. |
| 1.2.5 External game resources | PASS | Bridge runtime, config, game code and audio ship in the archive. Platform adapters may load as part of host SDK initialization. |
| 1.2.6 External links | NOT APPLICABLE | The game UI exposes no social or external website links. |
| 1.2.7 URL-based restrictions | PASS | No URL/domain checks restrict play. |

## Build, devices and display

| Requirement | Status | Evidence / remaining work |
|---|---|---|
| 1.3.1 Archive size ≤ 300 MB | PASS | See the verified ZIP and uncompressed byte counts under release evidence. |
| 1.3.2 Root `index.html`; Latin filenames | PASS | Vite output and submission ZIP use `index.html` at archive root and ASCII filenames. |
| 1.3.3 Startup memory below 2 GB | MANUAL VERIFICATION REQUIRED | No target-device memory profiler was available. Three.js scene and output are small; measure startup peak in Playgama QA on low-memory mobile hardware. |
| 1.4.1 Full-screen mobile startup/gameplay | MANUAL VERIFICATION REQUIRED | First race requests fullscreen on the Start gesture when the browser and host permit it. Otherwise the game fills the embedded viewport and honours safe-area insets. Verify on iOS and Android in the host iframe. |
| 1.4.2 Keyboard appears for text input | NOT APPLICABLE | There are no text-entry fields. |
| 1.4.3 Mobile orientation choice | PASS | The layout supports portrait and landscape; both are listed in Bridge config. Check the same options in the publication draft. |
| 1.4.4 Mobile touch controls | MANUAL VERIFICATION REQUIRED | The default one-thumb pad handles acceleration, steering, brake and nitro by gesture. Chrome touch emulation verified real dispatched touch acceleration and input release. An optional separate-button mode uses pointer capture and cancellation. Verify on physical iOS and Android devices. |
| 1.4.5 Long-press selection/context menus | PASS | Page text selection, browser scrolling and touch callout are disabled in CSS. Verify iOS Safari long-press behavior on-device. |
| 1.4.6 No unsupported-mobile warning | PASS | No game-authored WebGL warning is displayed; local Chromium rendered the WebGL scene. Test target devices in QA. |
| 1.4.7 No keyboard hints on mobile | PASS | Simulated touch mode uses touch instructions and removes key labels. |
| 1.5.1 Desktop keyboard/mouse play | PASS | Edge production preview verified keyboard acceleration. |
| 1.5.2 Esc key not used | PASS | Escape handling was removed; P pauses. |
| 1.5.3 Both control schemes where declared | MANUAL VERIFICATION REQUIRED | Keyboard and simulated touch input work locally; test real desktop and touch devices in QA. |
| 1.5.4 No touch controls on desktop | PASS | Control visibility follows Bridge device type; desktop browser snapshot showed no on-screen driving buttons. |
| 1.5.5 Pointer lock | NOT APPLICABLE | The game does not capture or lock the pointer. |
| 1.6.1 Responsive viewport | MANUAL VERIFICATION REQUIRED | Tested portrait/landscape viewport resizing in local browser; the game canvas and HUD remained visible. Confirm all supported sizes and safe areas in QA. |
| 1.6.2 Active field within screen | MANUAL VERIFICATION REQUIRED | No automated clipping matrix was run. Verify minimum mobile and square viewports. |
| 1.6.3 No page scrolling | PASS | `html`, `body` and `#root` prevent page overflow; tested viewport resizing reported no page scroll overflow. |
| 1.6.4 No overlap at every supported size | MANUAL VERIFICATION REQUIRED | Menu has a bounded internal scroll area; smallest phone, square and embedded ad/banner layouts need QA. |
| 1.6.5 Pop-up dismissal | PASS | Pause overlay has Resume; results overlay has race/menu actions. |
| 1.6.6 One-hand play | MANUAL VERIFICATION REQUIRED | All primary driving inputs fit on one gesture pad. Confirm reachability on real narrow phones. |
| 1.6.7 Text readability | MANUAL VERIFICATION REQUIRED | System-font fallbacks and responsive cards are used; check smallest displays and host scaling in QA. |
| 1.6.8 Square viewport | MANUAL VERIFICATION REQUIRED | Chromium emulation exercised an 800 by 800 viewport during a race and found no page-level horizontal overflow or clipped thumb pad. Host layout still needs review. |
| 1.7.1 Stability on interruptions | MANUAL VERIFICATION REQUIRED | Bridge pause/audio events, visibility, blur and focus are handled. Test actual ads, tab switching, rotations, browser history and long sessions in QA. |
| 1.7.2 Complete game flow | MANUAL VERIFICATION REQUIRED | Edge verified keyboard input and the three-lap progression logic with injected checkpoints, including results, coin award, and next-circuit unlock. An uninterrupted human drive on each circuit remains for QA. |
| 1.7.3 Browser/OS matrix | MANUAL VERIFICATION REQUIRED | Edge and Chrome on Windows were used locally, with Chromium touch emulation. The complete Chrome, Firefox, Opera, Safari and Edge matrix and physical Android/iOS devices require further verification. |
| 1.8.1 System video player | NOT APPLICABLE | The game does not play video. |
| 1.8.2 Embedded video files/player | NOT APPLICABLE | The game contains no video. |

## Advertising, payments and economy

| Requirement | Status | Evidence / remaining work |
|---|---|---|
| 2.1.1 Bridge-only advertising | PASS | No external ad network, ad tag or custom ad unit is integrated. |
| 2.1.2 Interstitial ads | MANUAL VERIFICATION REQUIRED | A stubbed Bridge adapter received the race_finished interstitial at results. Live Playgama inventory was not available locally. |
| 2.1.3 Ads at logical pauses | PASS | The interstitial request occurs on the finished/results screen, not during active driving. |
| 2.1.4 Ad placement obstruction | PASS | No banners or in-game ad blocks are implemented; interstitials are full-screen Bridge ads. |
| 2.1.5 Ad orientation | MANUAL VERIFICATION REQUIRED | Game supports both orientations; confirm host ad presentation in portrait and landscape. |
| 2.1.6 Pause/mute around full-screen ads | MANUAL VERIFICATION REQUIRED | Uses the documented universal Bridge pause/audio state events and browser visibility handling. Validate with actual interstitial and rewarded ads. |
| 2.1.7 Continue when ads unavailable | PASS | Interstitial calls are skipped when unsupported; Bridge owns ad availability and the results screen remains usable. |
| 2.2.1 Clearly labeled opt-in rewarded ad | PASS | Supported platforms see “Watch an ad to double coins (+N)” on the results screen. |
| 2.2.2 Player can decline | PASS | The ad is optional; the results actions remain available. |
| 2.2.3 Reward is an additional bonus | PASS | Reward doubles the earned coins and is not required for progression. |
| 2.2.4 Recovery reward once per attempt | NOT APPLICABLE | The rewarded offer doubles coins; it is not a revive or failure-recovery feature. |
| 2.2.5 Reward only after completed ad | PASS | Production browser with a stub adapter verified zero coins for closed or failed ads and exactly one race bonus on rewarded. |
| 2.3.1 Bridge banners only | NOT APPLICABLE | No banners or custom ad blocks are used. |
| 2.3.2 Banners do not cover controls | NOT APPLICABLE | No banners are used. |
| 2.4.1–2.4.6 Bridge purchases | NOT APPLICABLE | No real-money purchases or store are present. |
| 2.5.2 Real-world money/prizes | PASS | Coins and score are in-game values only; there are no withdrawals or prizes. |
| 2.5.2 Gambling/store/lottery | PASS | No gambling, lottery, trading or online store mechanics. |

## Gameplay, progress and content

| Requirement | Status | Evidence / remaining work |
|---|---|---|
| 3.1.1 Gameplay/progress | PASS | Three circuits, six racers, lap racing, drift score, coins and unlock progression. |
| 3.1.2 Increasing difficulty/setting | PASS | Coastal, canyon and alpine circuits have Easy/Medium/Hard progression. |
| 3.1.3 Tutorial/onboarding | PASS | Circuit selection introduces the goal and relevant controls. The first starting grid includes a brief input prompt adapted to keyboard or the selected touch mode. |
| 3.2.1 Bridge-only saves | PASS | Progress reads/writes through Bridge Storage; no game code uses localStorage, sessionStorage, IndexedDB or cookies. |
| 3.2.2 Save meaningful progress | PASS | Round results, unlocks, spending and control settings are written via serialized Bridge writes. The loader accepts Bridge adapters that return objects or JSON strings. |
| 3.2.3 Reload/rotation/ad persistence | MANUAL VERIFICATION REQUIRED | Edge verified an unlocked circuit, race coins, and mute preference across production reloads. Verify the platform-backed save across reload, rotation and live ad interruptions. |
| 3.3.1 Music and effects | PASS | Bundled music, engine, drift, collision and countdown/interface cues. |
| 3.3.2 Compressed audio assets | PASS | All five tracks are local licensed MP3s. Web Audio decodes and mixes recordings. It creates no oscillators or generated noise. |
| 3.3.3 Mute control | PASS | The HUD exposes a labeled mute control, with its preference stored through Bridge. |
| 3.3.4 Bridge audio and pause state | PASS | Initial `platform.isAudioEnabled`, later audio/pause state events and system pause/resume are handled. Validate with the host in QA. |
| 3.3.5 Hidden/minimized page audio | MANUAL VERIFICATION REQUIRED | Visibility and focus loss pause gameplay and audio; verify background audio behavior on desktop and mobile browsers. |
| 3.4.1 English default/fallback | PASS | English is the only supported/listed language and is the fallback. |
| 3.4.2 Language comes from Bridge | PASS | Reads `platform.language` after initialization; unsupported languages fall back to English. |
| 3.4.3 Declared languages translated | PASS | Only English is declared and the current interface is English. |
| 3.4.4 Language selector | NOT APPLICABLE | There is no language selector. |
| 3.5.1 Title matches listing | PASS | The menu, page title, covers and proposed listing use Velocity Drift Pro. |
| 4.1.1–4.1.11 Restricted content | PASS | Source/UI review found no violence toward people/animals, politics, religion, sexual, hate, obscene, self-harm, illegal, extremist or gambling material. This is not a legal or platform moderation decision. |
| 4.1.12 Player-generated text filter | NOT APPLICABLE | No chat, nickname or user-generated text is displayed. |
| 4.2.1 Rights to submitted materials | MANUAL VERIFICATION REQUIRED | The creator reports using their own Google AI Studio prompts and subsequent AI-assisted edits. See GAME_PROVENANCE.md for verified records, terms and remaining rights questions. |
| 4.2.2 Originality | MANUAL VERIFICATION REQUIRED | No catalog comparison was performed; publisher/moderation must confirm this is not a duplicate. |
| 4.2.3 No unlicensed copyrighted material | MANUAL VERIFICATION REQUIRED | Third-party audio rights and required attributions are documented. Original game and cover imagery provenance remains with the publisher. |
| 4.2.4 No false affiliation | PASS | Title/branding identifies only the game; no Playgama endorsement claim is made. |
| 4.2.5 No unrelated brands | PASS | No unrelated brand promotion was found. |
| 4.3.1 Generative-AI content quality | MANUAL VERIFICATION REQUIRED | The creator reported AI-assisted provenance. Original inputs and human creative contributions were not independently verified. Playgama assesses this in moderation. |
| 4.3.2 Game-specific interface | PASS | Interface is designed around the racing HUD and uses icon assets rather than emoji; review visually on target devices. |
| 4.4.1 User-data consent | PASS | The game does not request personal data or external authorization. Progress is sent only to Bridge Storage. |

## Release evidence

- Playgama Developer Console MCP returned the current game requirements, Bridge API and ad documentation. The organization listed zero named games at the initial review. No draft or release was created in this pass.
- Build and type checks passed using npm and the pinned Playgama Bridge 2.5.2 package.
- The Console cover schema gives exact JPEG/PNG sizes of 800 × 800 square, 1080 × 1920 portrait and 1920 × 1080 landscape. Each supplied JPEG was decoded and checked at its exact size under the 10 MiB limit. All three depict the real game.
- Production preview in Edge confirmed startup, keyboard acceleration, pause/resume, and successful local requests and Web Audio decodes for all five MP3s. A browser blur suspended gameplay and the audio context. Focus restored both.
- Chrome verified 320 by 568 touch acceleration, steering, brake, nitro, release and cancellation. It also verified fullscreen entry and control containment after resizing to 800 by 800 and 568 by 320. The Edge and Chrome browser runs recorded no page errors or external network requests.
- Edge exercised three-lap checkpoint progression, circuit unlock and reload, and the advertising UI using stubbed Bridge callbacks. Closed and failed ads awarded zero coins. Rewarded completion awarded exactly one bonus.

- Archive verification passed (CRC and byte-for-byte match against `dist/`). The production ZIP has 26 files, is 4,173,562 bytes compressed and 5,266,305 bytes unpacked. It includes the corresponding Bridge source and both licence texts. SHA-256 `4ea68b9cc6f2fe8bc8a4c83d7f11bfd5da32139bbca304e27e30206245542a50`.

## Remaining release gates

1. Review any retained AI Studio inputs and citation records, any original-game rights issues, and Playgama catalog originality and AI-content requirements. Confirm in the host that the matching Bridge source, licence notices and replacement permissions remain available. See GAME_PROVENANCE.md and ASSET_LICENSES.md.
2. When uploads are authorized, create or complete the game draft, attach the three covers and ZIP, and obtain Playgama's archive and startup-memory results. Use the play-through QA Tool to verify the current browser and physical-device matrix and complete all three circuits. Check host fullscreen, safe areas, rotation, long press, mute, background/resume, and progress across reload, rotation and ad interruptions. Verify actual rewarded and interstitial inventory, failure paths, orientation and sound behavior. Only declare the devices, orientations, languages and features validated there.
3. Proceed through qualification and catalog review after QA. Run direct partner SDK tests before sending a separate build to CrazyGames or GamePix. The Playgama partner requirements currently say it does not distribute games to CrazyGames. No GamePix adapter behavior was verified. Russian-language destinations also require localization before submission.

## Official sources

- [Playgama requirements](https://wiki.playgama.com/playgama/game-requirements.md), including [partner requirements](https://wiki.playgama.com/playgama/game-requirements/platform-specific-requirements.md).
- [Required Bridge API steps](https://wiki.playgama.com/playgama/bridge-sdk/api.md), [interstitial](https://wiki.playgama.com/playgama/bridge-sdk/api/advertisement/interstitial.md), and [rewarded](https://wiki.playgama.com/playgama/bridge-sdk/api/advertisement/rewarded.md) documentation.
- [Bridge v2.5.2 release](https://github.com/Playgama/bridge/releases/tag/v2.5.2). Cover dimensions and format limits come from the Playgama Developer Console MCP cover-slot schema.
