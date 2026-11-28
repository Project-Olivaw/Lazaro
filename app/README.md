# Lázaro — the app

The phone controller for **Lázaro**, the 2-servo robot (Lolin S2 Mini / ESP32-S2, 2× MG90S, MPU-6500)
that taught itself to stand up with reinforcement learning. It finds the robot, draws a live digital twin
of it, runs its skills (get up, lie down, wave, lean — steered by tilting the phone), keeps the
falls/get-ups scoreboard, and sets up its Wi-Fi and calibration.

It speaks the robot's one protocol, [`../docs/protocol.md`](../docs/protocol.md): newline JSON over
`ws://<host>/api/v1/ws`. The app cannot tell a real robot from `lazaro sim-server`, except that the
simulator's `hello.board` is `"MuJoCo SITL"`, which adds Knock left / Knock right / Reset.

## Screens

| Tab | What it does |
|---|---|
| **Connect** | Robots found by Bonjour (`_lazaro._tcp`), **Join robot Wi-Fi** (`Lazaro-xxxx`, password `levantate` → `192.168.4.1`), recents, and an address field (`192.168.1.40`, `lazaro.local`, `localhost:8080`). |
| **Live** | 2D side-view twin from `state` (plate tipped by `pitch_cdeg`, J1 = `tgt[0]`, arm = `tgt[1]` relative to J1), mode, fault banner (brown-out → "USB can't feed the servos"), 10 s tilt trace, `infer_us`, RSSI, ping; Wake · Stop · Limp, Auto get-up; simulator controls. |
| **Skills** | The catalogue from `hello.skills` (`catalog:false` → *experimental*): Get up, Gentle get up, Lie down (side), Wave (frequency, amplitude), Lean / **Tilt mode** (phone roll → lean ‰ at 10 Hz). Greyed with the reason when the mode is busy — limp says *Wake first* and offers Wake. |
| **Stats** | Last / best get-up time, falls, get-ups, fails, success rate, recent events, reset counters. |
| **Settings** | Home Wi-Fi (`op:"wifi"`), level calibration, J1/J2 trims (±250 µs) and save, firmware / board / IMU from `hello`, theme and haptics. |

Every command goes through one runtime: pending → acked / failed by `seq` + `ack` (2 s timeout). The
robot's echoed `state` is what the screens show; nothing is set optimistically.

## Stack

Expo SDK 58 (React Native 0.88, React 19.3, new architecture), expo-router, TypeScript strict, Zustand
(+ AsyncStorage for recents and preferences), react-native-svg (twin and chart), expo-sensors
(DeviceMotion for tilt mode), Vitest. Native networking is one local Expo module, `modules/lazaro-net`:
Swift `NWBrowser` + `NEHotspotConfiguration(ssidPrefix:)`, Kotlin `NsdManager` + `WifiNetworkSpecifier`
(SSID prefix `Lazaro-`) with `bindProcessToNetwork`. No ads, IAP, analytics or accounts.

## Install and check

```bash
cd app
pnpm install
pnpm verify          # typecheck + lint + vitest (the codec runs against ../fixtures/proto_*.json)
```

`../scripts/verify.sh` runs `pnpm verify` here too once `node_modules` exists.

## Build a development client

Expo Go cannot load `modules/lazaro-net` and does not carry this app's Info.plist / manifest
(Local Network, Bonjour, cleartext `ws://`, Nearby devices), so use a **development build**
(`expo-dev-client` is included). `ios/` and `android/` are generated build output: never edit or commit them.

### iPhone

```bash
pnpm ios --device    # = expo run:ios: prebuilds ios/, builds, installs on the plugged-in phone
pnpm start           # later: just the dev server
```

- Developer Mode on (Settings → Privacy & Security → Developer Mode).
- **Signing.** Set your team in Xcode or add `"appleTeamId"` under `expo.ios` in `app.json`. One-tap
  *Join robot Wi-Fi* uses `NEHotspotConfiguration`, which needs the **Hotspot Configuration** entitlement
  (added by `plugins/withHotspotEntitlement.js`) — a **paid** Apple Developer team. With a free Personal
  Team, remove that plugin from `app.json`; join `Lazaro-xxxx` in Settings → Wi-Fi instead and tap
  *I joined it in Settings → connect to 192.168.4.1*.
- First search: allow **Local Network**. If denied, the Connect screen says where to turn it back on.
- Tilt mode may ask for **Motion & Fitness**.

### Android

```bash
pnpm android         # = expo run:android with a device on USB (adb devices)
```

- *Join robot Wi-Fi* asks for **Nearby devices** (Android 13+) or **Location** (10–12) behind a
  one-button explainer, then Android's own "connect to device" sheet lists every `Lazaro-…` in range.
  The app binds its traffic to that network (it has no internet); other apps keep mobile data.

## Connect to a real robot

1. Power it from USB. It boots **limp** (servos free) and always runs its own AP `Lazaro-xxxx`.
2. **Its own Wi-Fi:** Connect → *Join robot Wi-Fi* (or join `Lazaro-xxxx` / `levantate` in system
   settings, then *connect to 192.168.4.1*).
3. **Home Wi-Fi (optional):** Settings → Home Wi-Fi → send SSID + password. On that network the robot
   is `lazaro.local` and shows up under *On this network* via Bonjour.
4. Live → **Wake** (J1, then J2 400 ms later), then Skills.

If Live shows **Brown-out — USB can't feed the servos**, the last reset was the supply sagging under
servo load: use a powered hub or a stronger 5 V source, and prefer *Gentle get up*.

## Connect to the simulator

```bash
cd ../sim && uv run lazaro sim-server     # ws://0.0.0.0:8080/api/v1/ws, MuJoCo + the real firmware core
```

- **iOS Simulator:** Connect → address `localhost:8080`.
- **Phone on the same Wi-Fi:** address `<your-mac-ip>:8080` (System Settings → Wi-Fi → Details → IP).
- **Android emulator:** `10.0.2.2:8080` (the emulator's alias for the Mac).

The board reads *MuJoCo SITL*, and Live gains **Knock left / Knock right / Reset** (`simctl`): knock it
over and watch the policy get it back up.

## Layout

```
src/
  app/                    expo-router routes: index (Connect), robot/ (Live · Skills · Stats · Settings tabs)
  features/
    robot/                protocol: logic/ (types, codec, commands, acks, actions, events, history, format),
                          link.ts (the WebSocket), runtime.ts (run → pending/acked/failed), stores
    connection/           logic/ (machine, backoff, host, permission), controller.ts (all side effects)
    discovery/            logic/filter.ts (Bonjour → candidates), browse.ts (lazaro-net)
    skills/               logic/ (catalogue + availability, tilt mapping), useTiltMode, cards, ControlBar
    twin/                 logic/geometry.ts (side view from state), Twin + TiltChart (SVG)
    settings/             logic/recents.ts, persisted store
  lib/                    haptics, toast
  ui/                     theme.ts (the only tokens file), contrast, kit (Button, Card, Slider, Toggle…)
modules/lazaro-net/       the native module (Swift + Kotlin)
plugins/                  withNetworkPermissions, withHotspotEntitlement
tools/make-icons.mjs      `pnpm icons`: draws the icon from the robot's geometry
```
