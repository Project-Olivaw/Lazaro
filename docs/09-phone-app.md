# 09 · Phone app

The app lives in [`app/`](../app) (Expo SDK 58, TypeScript). Details and commands:
[`app/README.md`](../app/README.md).

```bash
cd app
pnpm install
pnpm verify            # typecheck + lint + tests (incl. the shared protocol fixtures)
pnpm ios               # or: pnpm android — a development build on your phone
```

## Connecting
- **Same Wi-Fi as the robot**: give the robot your network once (`wifi <ssid> <password>` on the
  console, or the app's settings while on the robot's own AP). It then appears as `lazaro.local`
  and in the app's discovery list (Bonjour `_lazaro._tcp`).
- **The robot's own Wi-Fi**: `Lazaro-xxxx`, password `levantate` → `192.168.4.1`.
- **The simulator**: `cd sim && uv run lazaro sim-server`, then connect to `<your-mac-ip>:8080`
  (or `localhost:8080` from the iOS Simulator).

## Screens
- **Live** — a 2-D twin drawn from the robot's accelerometer and joint targets, mode, faults
  (a brown-out explains itself), a tilt chart.
- **Skills** — the catalogue from the robot's `hello` (experimental ones marked), wake / stop /
  limp, auto get-up.
- **Tilt mode** — the phone's motion sensor drives `lean`: tilt the phone, the robot balances on
  the edge of its base at the same angle (±30°). Stop tilting for a second and it returns upright.
  *Not in the shipped catalogue yet: no `lean` policy has cleared its bar (see
  [13](13-next-steps.md)); the app shows tilt mode as soon as the firmware's `hello` lists it.*
- **Stats** — falls, get-ups, failures, last and best get-up time.
- **Settings** — Wi-Fi, IMU level, servo trims, firmware info.
