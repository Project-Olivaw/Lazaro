# 01 · Bill of materials

The full list with prices and notes is [`hardware/bom.md`](../hardware/bom.md)
([CSV](../hardware/bom.csv)). In short (≈ 25 USD):

- **Lolin (Wemos) S2 Mini** (ESP32-S2) — check the silkscreen says *S2 MINI*; there are C3 and
  S3 minis too, with different pins.
- **2 × MG90S** metal-gear micro servos (+1 spare).
- **IMU**: GY-6500 (MPU-6500) is the default. A **GY-91** (MPU-9250 + BMP280) or a **GY-521**
  (MPU-6050, the one in the original reel) works with the same firmware — it reads `WHO_AM_I`
  (0x70 / 0x71 / 0x73 / 0x68) and configures itself.
- **1000 µF electrolytic + 100 nF ceramic** capacitors for the servo rail.
- A **short, thick, data-capable USB-C cable**. It powers the servos too.
- Dupont wires, header pins, M2 screws, ≈ 35 g of PLA+: white for the base and the bracket, orange
  for the arm.

## Why these parts
- *S2 Mini*: native USB (one cable for power, flashing, console and telemetry), Wi-Fi, 4 MB
  flash, cheap. Its LX7 core has **no floating-point unit**, which is why the policy is exported
  to 16-bit integers ([08](08-deploy-policy.md)).
- *MG90S*: metal gears survive falls and stalls better than SG90s; ≈ 0.16 N·m at USB voltage is
  10× what holding the arm needs (`uv run lazaro check-model`).
- *MPU-6500 family*: 16-bit accel + gyro with a configurable low-pass filter. The magnetometer
  on the GY-91 is not used (servo motors would disturb it anyway).
