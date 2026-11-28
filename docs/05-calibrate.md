# 05 · Calibrate

Three things differ between your robot and the simulated one before any learning happens: how the
IMU sits on the plate, where each servo's centre really is, and the gyro bias. The firmware
handles all three; you only do the first two once.

## Gyro bias — automatic
Every boot the robot averages 100 gyro samples (2 s) while limp. Keep it still while it boots.
If it moved, it retries up to five times. You can redo it any time: `gyro`.

## IMU level — once, after assembly
The policy expects the accelerometer to read straight up (`[0, 0, 4096]`) when the base is flat.
A breakout soldered a little crooked or a pad printed slightly tilted adds a few degrees.

1. Put the robot flat on the table, arm up, still.
2. `level` (or *Settings → Calibrate level* in the app). After 2 s the event
   `{"kind":"calibrated","a":1}` confirms it; `a:-1` means it moved or is tilted > 30° (check the
   IMU orientation in `hardware/params.toml` → `[imu] mount_rotation`).
3. `save`.

If you mounted the IMU rotated (for example its X arrow pointing along the plate's Y), set
`mount_rotation` in `params.toml` (rows = where the chip's x, y, z axes point in the base frame),
run `cd sim && uv run lazaro codegen`, and re-flash — `level` only corrects small tilts.

## Servo trims — once per servo
Joint angle 0 means the link/arm points straight up. Servo horns sit on a spline with ≈ 15° steps,
so you will be off by a few degrees:

1. `wake` (both joints go to 0).
2. Mount each horn as close to vertical as the spline allows.
3. Fine-tune: `trim 0 15` (J1 +15 µs ≈ +1.4°), `trim 1 -20`, … until both are vertical.
4. `save`.

If a joint moves the wrong way (`pose 3000 0` should tip J1 towards the side the arm swings to
first), flip `j1_direction` / `j2_direction` in `params.toml`, `uv run lazaro codegen`, re-flash.
The protocol and the app use the same trims (`calib trim`).
