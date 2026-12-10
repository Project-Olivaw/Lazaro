# Shot list (photos and video for the guide and YouTube)

Photos go in `docs/images/photos/` and replace the generated diagrams where it helps.

## Photos
1. All parts on the mat, labelled (BOM).
2. S2 Mini and IMU with headers soldered (both sides).
3. Step 1: S2 Mini + IMU on a breadboard/jumpers, USB plugged, console showing `imu: MPU6500`.
4. The servo rail with the capacitor — close-up of the polarity stripe.
5. Step 2 and step 3 bench setups (servos loose, horns on).
6. The printed parts, before assembly; on the scale (for `params.toml`).
7. Assembly: J1 in the cradle; bracket on the horn; arm on J2; IMU orientation arrows.
8. The finished robot standing, and lying on each side.
9. The app: Live, Skills, Tilt mode, Stats (phone screenshots).

## Video beats
The tutorial video now has its own project with a clip-by-clip list: [`video/SHOTLIST.md`](../video/SHOTLIST.md).
The beats below are the ideas behind it.

1. Hook (5 s): knock it over → it gets up by itself.
2. "No hand-written moves": the MuJoCo grid of hundreds of robots learning (TensorBoard + renders
   of early vs. late checkpoints: `uv run lazaro render getup --model runs/…/ckpt/rl_model_500000_steps.zip`).
3. The parts and the wiring, step by step (diagrams from `hardware/schematics/`).
4. Integer maths on a chip without an FPU: the bit-exact test passing.
5. The firmware in the simulator (SITL) vs. the real robot side by side, with the live twin
   (`lazaro twin`).
6. Tilt mode with the phone; the get-up stopwatch.
7. Honest failures: what did not transfer, and the fix.
