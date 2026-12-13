# Dashverse

Cross-platform endless side-scrolling dash adventure with:

- Web game (Next.js) for desktop + mobile browsers
- Nearby multiplayer (same Wi-Fi rooms)
- Local split-screen mode
- 3-slot save system per device
- Coin bank + shop upgrades (11 permanent perks)
- Local and online leaderboards with ghost races
- Private Run Lab with a bounded 20-run history, trend delta, averages, and debriefs

## Web (Desktop + Mobile Browser)

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Quick verify

- `npm run verify` — full release verification ladder (engine, progression, saves, HUD, mobile, touch, particles, typecheck, lint, tests)
- `npm run build` — production Next.js build
- `npm run release:evidence` — release evidence bundle
- `BASELINE_REF=<commit> npm run benchmark:renderer` — compare full-quality rendering work and require pixel-identical character output; see [render performance notes](docs/performance/rendering-optimization.md).

## Mobile App (Expo, iOS + Android)

```bash
npm run mobile:dev
```

Or platform-specific:

```bash
npm run mobile:ios
npm run mobile:android
npm run mobile:web
```

The mobile shell is a single screen: the menu is the app — title, personal
best, one Play button, and settings/leaderboard as corner icons that open
slide-up sheets. Runs use a one-thumb auto-runner scheme: the character always
runs right, melee/ranged attacks fire automatically inside engagement range,
and the action buttons are Jump and Slide (dash). In Settings, turn on large
controls or move both buttons to the left side. Leaving the app pauses an active
run until you tap Resume. The WebView bundles the same `src/game` source as the
web version. `apps/mobile/scripts/bundle-game-html.js` runs before each native
build, locally and on Codemagic.

To build a standalone Android APK locally, install Node 22+, JDK 17+ and
the Android SDK through Android Studio, and set `ANDROID_HOME`. From the repo
root, run the following in a Bash-capable terminal:

```bash
npm ci
npm ci --prefix apps/mobile
npm run mobile:apk
adb install -r apps/mobile/android/app/build/outputs/apk/release/app-release.apk
```

The APK bundles the game for offline play and uses a debug key by default.
For a hosted build, run the **Android Installable Test APK** workflow
(`android-debug`) manually in Codemagic and download its APK artifact.

## Save Slots + Shop

From the main menu:

1. Open `Saves + Shop`
2. Pick one of 3 save slots
3. Use coins earned from runs to buy upgrades
4. Use `Continue` to resume from the last autosaved checkpoint in that slot

Progression is stored locally on-device.

## Keyboard controls

Solo accepts either column. In local split-screen each column controls one runner.

| Action | Player 1 | Player 2 |
| --- | --- | --- |
| Move | A / D | Left / Right |
| Jump | Space or W | Up |
| Dash | Left Shift or Q | Right Shift or K |
| Shoot | E | J |
| Melee (supported heroes) | C | N |
| Special | V | M |
| Carry teammate | F | Down or L |

Solo also supports Z to shoot and X to dash. The default detailed characters appear in both
previews and gameplay. Explicit Pixel and Ink choices keep their own sprites.

## Mobile controls

Touch controls use pointer capture so held actions release reliably when a finger
leaves a button, the app backgrounds, or the browser loses focus. Open `Settings`
from the main menu or pause sheet to:

- move the movement cluster to the left or right thumb;
- choose small, default, or large touch targets;
- adjust control visibility without making the buttons unreadable;
- enable or disable haptic feedback.

The same preferences apply to solo, nearby multiplayer, and mobile split-screen
play. Older or damaged saved settings are repaired automatically at startup.

## Run Lab

Every meaningful completed run is summarized locally on the device. Open `Run Lab`
from the main menu to compare the latest 20 runs, including score, distance, coins,
combo, kills, character, dates, rolling averages, and a plain-language recent-score
trend. The history can be cleared at any time. Corrupt, duplicated, or unordered
browser data is normalized defensively and never blocks game startup.

## Build and verification

```bash
npm run verify
npm run build
npm run start
```

`npm run verify` runs:

- `verify:game` — validates level and character content invariants.
- `verify:multiplayer` — validates HTTP/P2P timing and reconciliation envelopes.
- `verify:codemagic` — validates mobile Codemagic workflow coverage for Expo prebuild, Android APK/AAB artifacts, and iOS signing.
- `typecheck` — TypeScript with incremental cache disabled.
- `lint` — Next/ESLint.

Production builds do not suppress TypeScript or ESLint errors; run the explicit checks before pushing.

## Release smoke test

1. Run `npm run verify && npm run build` locally.
2. Push `main`.
3. On the deployed web app, open the menu and confirm Play Endless, the runner roster, and the game mode list are visible.
4. Play Endless for one death/save cycle.
5. Start Split Screen and confirm both runners stay visible.
6. Host a Same-Wi-Fi room, join from a second browser/device, and keep the debug overlay visible long enough to confirm either P2P or HTTP fallback remains active.

## Multiplayer Deployment

Cloud multiplayer requires shared Redis/KV storage. Without it, serverless
instances cannot see rooms or WebRTC signaling created by another device.

Attach an Upstash Redis or Vercel Marketplace Redis database and expose either
of these environment-variable pairs to Production and Preview:

```text
UPSTASH_REDIS_REST_URL
UPSTASH_REDIS_REST_TOKEN
```

or:

```text
KV_REST_API_URL
KV_REST_API_TOKEN
```

After deployment, verify the backend at:

```text
/api/multiplayer/room?health=1
```

Reliable cross-device rooms report `"storeMode":"redis"` and
`"sharedStorage":true`.
