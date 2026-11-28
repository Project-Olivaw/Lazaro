"""`hardware/params.toml` → `firmware/lazaro-params/src/lib.rs` (constants + lookup tables).

The firmware never parses TOML: every number it shares with the simulator is generated here,
so the two cannot drift. `scripts/verify.sh` re-runs this and fails if the file changes.
"""

from __future__ import annotations

import argparse
import math

from lazaro_sim import REPO_ROOT
from lazaro_sim.fixed import ONE
from lazaro_sim.obs import FRAME_LEN, N_COMMAND, ObsScales, mount_matrix_q14
from lazaro_sim.params import Params, load
from lazaro_sim.quant import TANH, TANH_LEN, TANH_STEP_SHIFT
from lazaro_sim.rustgen import HEADER, array

OUT = REPO_ROOT / "firmware" / "lazaro-params" / "src" / "lib.rs"
SINE_LEN = 256

DLPF_CODES = {250: 0, 184: 1, 92: 2, 41: 3, 20: 4, 10: 5, 5: 6}
ACCEL_FS_CODES = {2: 0, 4: 1, 8: 2, 16: 3}
GYRO_FS_CODES = {250: 0, 500: 1, 1000: 2, 2000: 3}


def sine_table() -> list[int]:
    """One full period of sin in Q12, 256 samples."""
    return [round(math.sin(2 * math.pi * k / SINE_LEN) * ONE) for k in range(SINE_LEN)]


def render(p: Params) -> str:
    """The generated crate source."""
    sc = ObsScales.for_ranges(p.imu.accel_range_g, p.imu.gyro_range_dps)
    mount = mount_matrix_q14(p.imu.mount_rotation)
    (l1, h1), (l2, h2) = p.joint_range_cdeg
    pwm = p.section("servo_pwm")
    pins = p.section("pins")
    imu = p.section("imu")
    c = p.control
    accepted = ", ".join(f"0x{int(v):02X}" for v in imu["who_am_i_accepted"])
    us_per_kdeg = round(float(pwm["us_per_deg"]) * 1000)
    out = HEADER.format(cmd="codegen", src="hardware/params.toml")
    out += f'''//! Robot constants shared with the simulator. Regenerate with `cd sim && uv run lazaro codegen`.
#![no_std]
#![allow(clippy::unreadable_literal, clippy::doc_markdown)]

/// Robot name (Wi-Fi SSID prefix, mDNS host).
pub const ROBOT_NAME: &str = "{p.section("robot")["name"]}";

// ---------------------------------------------------------------- timing
/// Policy / servo frame rate.
pub const POLICY_HZ: u32 = {c.policy_hz};
/// Control period.
pub const TICK_MS: u32 = {1000 // c.policy_hz};
/// IMU sample rate.
pub const IMU_HZ: u32 = {p.imu.sample_hz};

// ---------------------------------------------------------------- joints + limiter
/// Joint lower limits, centidegrees (J1, J2).
pub const JOINT_LO_CDEG: [i32; 2] = [{l1}, {l2}];
/// Joint upper limits, centidegrees (J1, J2).
pub const JOINT_HI_CDEG: [i32; 2] = [{h1}, {h2}];
/// Largest per-joint target step per tick.
pub const MAX_STEP_CDEG: i32 = {c.max_step_cdeg};
/// Largest combined |step J1| + |step J2| per tick.
pub const BUDGET_STEP_CDEG: i32 = {c.budget_step_cdeg};

// ---------------------------------------------------------------- observation
/// Values per observation frame.
pub const FRAME_LEN: usize = {FRAME_LEN};
/// Frames in the policy input (newest first).
pub const HISTORY: usize = {c.history};
/// Policy input length.
pub const OBS_LEN: usize = FRAME_LEN * HISTORY;
/// Command inputs per frame.
pub const N_COMMAND: usize = {N_COMMAND};
/// Raw accel count × this >> 16 = Q12 g.
pub const ACCEL_MUL: i32 = {sc.accel_mul};
/// Raw gyro count × this >> 16 = Q12 (rad/s ÷ 8).
pub const GYRO_MUL: i32 = {sc.gyro_mul};
/// Target centidegrees × this >> 16 = Q12 (÷ 90°).
pub const TARGET_MUL: i32 = {sc.target_mul};
/// Default sensor → base rotation, Q14 (rows). Calibration may replace it at runtime.
pub const MOUNT_Q14: [[i32; 3]; 3] = {[list(r) for r in mount]};

// ---------------------------------------------------------------- IMU (MPU-6500 family)
/// 7-bit I2C address (AD0 low).
pub const IMU_I2C_ADDR: u8 = 0x{p.imu.i2c_addr:02X};
/// WHO_AM_I values we accept: MPU-6500, MPU-9250, MPU-9255, MPU-6050.
pub const IMU_WHO_AM_I: [u8; {len(imu["who_am_i_accepted"])}] = [{accepted}];
/// ACCEL_CONFIG full-scale code (±{p.imu.accel_range_g} g).
pub const IMU_ACCEL_FS: u8 = {ACCEL_FS_CODES[p.imu.accel_range_g]};
/// GYRO_CONFIG full-scale code (±{p.imu.gyro_range_dps} °/s).
pub const IMU_GYRO_FS: u8 = {GYRO_FS_CODES[p.imu.gyro_range_dps]};
/// CONFIG / ACCEL_CONFIG2 DLPF code ({int(p.imu.dlpf_hz)} Hz).
pub const IMU_DLPF: u8 = {DLPF_CODES[int(p.imu.dlpf_hz)]};
/// Raw accel counts per g.
pub const ACCEL_LSB_PER_G: i32 = {32768 // p.imu.accel_range_g};

// ---------------------------------------------------------------- servo PWM
/// PWM period.
pub const PWM_PERIOD_US: u32 = {pwm["period_us"]};
/// LEDC duty resolution.
pub const PWM_DUTY_BITS: u32 = {pwm["duty_bits"]};
/// Shortest pulse ever sent.
pub const PULSE_MIN_US: i32 = {pwm["min_us"]};
/// Longest pulse ever sent.
pub const PULSE_MAX_US: i32 = {pwm["max_us"]};
/// Pulse at joint angle 0 (before trims).
pub const PULSE_CENTER_US: i32 = {pwm["center_us"]};
/// Microseconds per 1000° (= µs/° × 1000).
pub const US_PER_KDEG: i32 = {us_per_kdeg};
/// +1 / -1 per joint.
pub const DIRECTION: [i32; 2] = [{pwm["j1_direction"]}, {pwm["j2_direction"]}];

// ---------------------------------------------------------------- pins (Lolin S2 Mini)
/// Servo J1 signal GPIO.
pub const SERVO_J1_GPIO: u8 = {pins["servo_j1_gpio"]};
/// Servo J2 signal GPIO.
pub const SERVO_J2_GPIO: u8 = {pins["servo_j2_gpio"]};
/// I2C SDA GPIO.
pub const I2C_SDA_GPIO: u8 = {pins["i2c_sda_gpio"]};
/// I2C SCL GPIO.
pub const I2C_SCL_GPIO: u8 = {pins["i2c_scl_gpio"]};
/// Status LED GPIO.
pub const LED_GPIO: u8 = {pins["led_gpio"]};

// ---------------------------------------------------------------- lookup tables
/// tanh LUT spacing (Q12 counts) = 1 << this.
pub const TANH_STEP_SHIFT: u32 = {TANH_STEP_SHIFT};
/// Entries in [`TANH_Q12`].
pub const TANH_LEN: usize = {TANH_LEN};
/// Samples per period in [`SINE_Q12`].
pub const SINE_LEN: usize = {SINE_LEN};
'''
    out += "\n/// tanh(k / 64) in Q12, k = 0..=256.\n" + array("TANH_Q12", "i16", TANH, public=True)
    out += "\n/// sin(2πk / 256) in Q12.\n" + array("SINE_Q12", "i16", sine_table(), public=True)
    return out


def write(p: Params | None = None) -> bool:
    """Write the crate source; True if it changed."""
    text = render(p or load())
    old = OUT.read_text() if OUT.exists() else ""
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text)
    return old != text


def cli(_a: argparse.Namespace) -> None:
    """`lazaro codegen`."""
    changed = write()
    print(f"{OUT.relative_to(REPO_ROOT)} {'updated' if changed else 'unchanged'}")
