# Bill of materials

Everything you need for the **bench build** (USB-powered, tethered to your computer). Prices are
rough USD (2026) and vary by shop; buy from any electronics store or marketplace.

| # | Part | Qty | ≈ USD | Notes |
|---|---|---|---|---|
| 1 | **Lolin (Wemos) S2 Mini** — ESP32-S2 | 1 | 5 | the brain. Native USB-C, Wi-Fi, no FPU (that's why the policy runs in integers) |
| 2 | **TowerPro MG90S** micro servo, metal gear | 2 (+1 spare) | 3 | J1 (base → bracket) and J2 (bracket → arm). Horns and screws included |
| 3 | **IMU**: GY-6500 (MPU-6500) | 1 | 4 | or **GY-91** (MPU-9250 + BMP280) or **GY-521** (MPU-6050) — the firmware auto-detects them |
| 4 | Electrolytic capacitor **1000 µF**, ≥ 6.3 V | 1 | 0.3 | bulk reservoir on the servo 5 V rail. **Polarity matters** (stripe = −) |
| 5 | Ceramic capacitor **100 nF** | 1 | 0.05 | high-frequency decoupling next to it |
| 6 | **USB-C cable** — data-capable, short, thick | 1 | 4 | carries power for the servos too; thin cables sag |
| 7 | Dupont jumpers (F-F, M-F) + 2.54 mm male headers | 1 set | 3 | servo plugs are female 3-pin |
| 8 | Perfboard 30 × 40 mm *(optional)* | 1 | 1 | a tidy 5 V/GND rail with the capacitors |
| 9 | M2 × 6 screws + nuts | 8 | — | board, IMU, bracket |
| 10 | PLA+ filament, **white** and **orange** | ≈ 35 g | 1 | base and bracket in white, the arm (≈ 6 g) in orange with a change to white at 6.0 mm for its model plate (see `cad/stl/README.md`) |
| 11 | Double-sided foam tape *(optional)* | — | 1 | the IMU must still be **rigid** and flat |
| 12 | Powered USB hub, 5 V ≥ 2 A *(only if needed)* | 1 | 15 | if your computer's port browns out (see troubleshooting) |
| 13 | 2S LiPo (7.4 V, about 1200 mAh) + 5 V/3 A buck such as an MP1584EN *(future)* | 1 | 20 | untethered version, `docs/13-next-steps.md` |

**Total for the required parts: ≈ 25 USD.**

Tools: soldering iron (header pins on the S2 Mini and IMU; lead-free Sn99.3Cu0.7 solder melts at
227 °C, so run the tip at about 350 °C), wire stripper, multimeter, side cutters, a small Phillips
screwdriver, calipers (to measure your servos before CAD), a 3D printer (or a print service).

Machine-readable copy: [`bom.csv`](bom.csv).
