//! `lazaro-sitl`: the robot's core with MuJoCo in place of the hardware.
//!
//! stdin, one JSON line each:
//!   `{"t":"sim","ms":N,"acc":[ax,ay,az],"gyr":[gx,gy,gz]}`  one 20 ms tick with raw IMU counts
//!   (omit `acc` to simulate a failed IMU read), or any protocol line (cmd / ping / act).
//! stdout: `hello` at start; per tick `{"t":"servo","ms":N,"tgt":[..],"p":[us|null,us|null],"mode":".."}`
//! followed by events, a `state` every 50 ms and a `sample` when streaming; replies to commands.
//! Everything except `sim`/`servo` is exactly what the robot sends over Wi-Fi and USB.

use std::io::{BufRead, Write};

use lazaro_core::telemetry::write_event;
use lazaro_core::{BootInfo, Core, Settings};
use lazaro_policy::runner::ImuRaw;
use lazaro_proto::ResetReason;

const STATE_PERIOD_MS: u32 = 50;

fn i16x3(v: &serde_json::Value) -> Option<[i16; 3]> {
    let a = v.as_array()?;
    if a.len() != 3 {
        return None;
    }
    let mut out = [0i16; 3];
    for (o, x) in out.iter_mut().zip(a) {
        *o = i16::try_from(x.as_i64()?).ok()?;
    }
    Some(out)
}

fn main() -> std::io::Result<()> {
    let auto = std::env::args().any(|a| a == "--no-auto").then_some(false).unwrap_or(true);
    let settings = Settings { auto_getup: auto, ..Settings::default() };
    let mut core = Core::new(
        settings,
        BootInfo { reset: ResetReason::PowerOn, imu: Some("SIM"), fw: env!("CARGO_PKG_VERSION"), board: "MuJoCo SITL" },
    );
    let stdin = std::io::stdin();
    let mut out = std::io::BufWriter::new(std::io::stdout().lock());
    let mut line_out = String::new();
    core.write_hello(&mut line_out).map_err(std::io::Error::other)?;
    writeln!(out, "{line_out}")?;
    out.flush()?;
    let mut last_state = 0u32;
    let mut now = 0u32;
    for line in stdin.lock().lines() {
        let line = line?;
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let v: serde_json::Value = serde_json::from_str(trimmed).unwrap_or(serde_json::Value::Null);
        line_out.clear();
        if v["t"] == "sim" {
            now = v["ms"].as_u64().map_or(now, |m| m as u32);
            let imu = match (i16x3(&v["acc"]), i16x3(&v["gyr"])) {
                (Some(accel), Some(gyro)) => Some(ImuRaw { accel, gyro }),
                _ => None,
            };
            let t0 = std::time::Instant::now();
            let servo = core.tick(now, imu);
            core.set_infer_us(t0.elapsed().as_micros() as u32);
            let p = servo.pulses_us.map(|p| p.map_or_else(|| "null".to_owned(), |u| u.to_string()));
            let t = core.targets();
            writeln!(
                out,
                "{{\"t\":\"servo\",\"ms\":{now},\"tgt\":[{},{}],\"p\":[{},{}],\"mode\":\"{}\"}}",
                t[0],
                t[1],
                p[0],
                p[1],
                core.mode().as_str()
            )?;
            while let Some(e) = core.pop_event() {
                line_out.clear();
                write_event(&mut line_out, &e).map_err(std::io::Error::other)?;
                writeln!(out, "{line_out}")?;
            }
            if now.wrapping_sub(last_state) >= STATE_PERIOD_MS {
                last_state = now;
                line_out.clear();
                core.write_state(&mut line_out).map_err(std::io::Error::other)?;
                writeln!(out, "{line_out}")?;
            }
            if core.streaming() {
                line_out.clear();
                core.write_sample(&mut line_out).map_err(std::io::Error::other)?;
                writeln!(out, "{line_out}")?;
            }
        } else if core.handle_line(now, trimmed.as_bytes(), &mut line_out).map_err(std::io::Error::other)? {
            writeln!(out, "{line_out}")?;
        }
        out.flush()?;
    }
    Ok(())
}
