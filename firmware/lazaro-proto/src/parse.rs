//! Client → robot messages. Two passes with `serde-json-core`: the `t` tag, then the body.
//! Escaped strings (SSIDs, passwords) are unescaped into heapless buffers.

use heapless::String;
use serde::Deserialize;

/// SSID max length (802.11).
pub const SSID_LEN: usize = 32;
/// WPA2 passphrase max length.
pub const PASS_LEN: usize = 64;
/// Skill name max length.
pub const NAME_LEN: usize = 16;

/// A calibration request.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Calib {
    /// Robot flat and still: learn the IMU's tilt on the plate.
    Level,
    /// Robot still: re-measure the gyro bias.
    Gyro,
    /// Pulse trim for one joint (µs).
    Trim {
        /// 0 = J1, 1 = J2.
        joint: u8,
        /// Offset added to the pulse.
        us: i32,
    },
    /// Persist calibration + settings to flash.
    Save,
    /// Forget calibration (factory values).
    Clear,
}

/// A command (`{"t":"cmd",…}`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Command {
    /// Run a skill. `a`/`b` meaning depends on the skill (docs/protocol.md).
    Skill {
        /// Skill name.
        name: String<NAME_LEN>,
        /// First argument.
        a: i32,
        /// Second argument.
        b: i32,
    },
    /// Stop the skill and hold the current pose.
    Stop,
    /// Cut the PWM: servos go free.
    Limp,
    /// Power the servos up gently (one at a time) to the upright pose.
    Wake,
    /// Auto get-up on/off.
    Auto(bool),
    /// Live skill input (lean target, ‰).
    Input(i32),
    /// Direct joint targets (centidegrees), through the limiter.
    Pose([i32; 2]),
    /// Calibration.
    Calib(Calib),
    /// Join a Wi-Fi network.
    Wifi {
        /// SSID.
        ssid: String<SSID_LEN>,
        /// Passphrase.
        pass: String<PASS_LEN>,
    },
    /// Zero the counters.
    StatsReset,
    /// Per-tick `sample` stream on/off (USB).
    Stream(bool),
    /// Hardware-in-the-loop mode on/off.
    Hil(bool),
    /// Reboot into the ROM bootloader (flashing).
    Bootloader,
}

/// A decoded line.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ClientMsg {
    /// A command to ack (`seq` 0 = no ack wanted).
    Cmd {
        /// Sequence number.
        seq: u32,
        /// The command.
        cmd: Command,
    },
    /// Keep-alive.
    Ping,
    /// HIL action + command inputs (Q12).
    Act {
        /// Action.
        a: [i32; 2],
        /// Command inputs.
        c: [i16; 3],
    },
}

/// Why a line was rejected. Errors after the `seq` was read carry it, so the robot can ack.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ParseError {
    /// Not JSON / not an object / missing fields.
    Json,
    /// Unknown `t`.
    UnknownType,
    /// Unknown `op`.
    UnknownOp {
        /// Sequence number.
        seq: u32,
    },
    /// Missing or invalid argument.
    BadArg {
        /// Sequence number.
        seq: u32,
    },
}

#[derive(Deserialize)]
struct Tag {
    t: String<8>,
}

#[derive(Deserialize)]
struct CmdRaw {
    #[serde(default)]
    seq: u32,
    op: String<16>,
    skill: Option<String<NAME_LEN>>,
    a: Option<i32>,
    b: Option<i32>,
    on: Option<bool>,
    what: Option<String<8>>,
    j: Option<u8>,
    ssid: Option<String<SSID_LEN>>,
    pass: Option<String<PASS_LEN>>,
}

#[derive(Deserialize)]
struct ActRaw {
    a: [i32; 2],
    c: [i16; 3],
}

fn de<'a, T: Deserialize<'a>>(line: &'a [u8]) -> Result<T, ParseError> {
    let mut scratch = [0u8; 128];
    serde_json_core::from_slice_escaped::<T>(line, &mut scratch).map(|(v, _)| v).map_err(|_| ParseError::Json)
}

/// Decode one line (without the trailing newline).
///
/// # Errors
///
/// See [`ParseError`].
pub fn parse(line: &[u8]) -> Result<ClientMsg, ParseError> {
    let tag: Tag = de(line)?;
    match tag.t.as_str() {
        "ping" => Ok(ClientMsg::Ping),
        "act" => {
            let r: ActRaw = de(line)?;
            Ok(ClientMsg::Act { a: r.a, c: r.c })
        }
        "cmd" => {
            let r: CmdRaw = de(line)?;
            let seq = r.seq;
            Ok(ClientMsg::Cmd { seq, cmd: command(r).map_err(|e| e.with_seq(seq))? })
        }
        _ => Err(ParseError::UnknownType),
    }
}

impl ParseError {
    fn with_seq(self, seq: u32) -> Self {
        match self {
            Self::UnknownOp { .. } => Self::UnknownOp { seq },
            Self::BadArg { .. } => Self::BadArg { seq },
            e => e,
        }
    }
}

fn bad() -> ParseError {
    ParseError::BadArg { seq: 0 }
}

fn command(r: CmdRaw) -> Result<Command, ParseError> {
    Ok(match r.op.as_str() {
        "skill" => Command::Skill { name: r.skill.ok_or_else(bad)?, a: r.a.unwrap_or(0), b: r.b.unwrap_or(0) },
        "stop" => Command::Stop,
        "limp" => Command::Limp,
        "wake" => Command::Wake,
        "auto" => Command::Auto(r.on.ok_or_else(bad)?),
        "input" => Command::Input(r.a.ok_or_else(bad)?),
        "pose" => Command::Pose([r.a.ok_or_else(bad)?, r.b.ok_or_else(bad)?]),
        "calib" => Command::Calib(match r.what.as_ref().map(String::as_str) {
            Some("level") => Calib::Level,
            Some("gyro") => Calib::Gyro,
            Some("trim") => Calib::Trim { joint: r.j.filter(|j| *j < 2).ok_or_else(bad)?, us: r.a.ok_or_else(bad)? },
            Some("save") => Calib::Save,
            Some("clear") => Calib::Clear,
            _ => return Err(bad()),
        }),
        "wifi" => Command::Wifi { ssid: r.ssid.ok_or_else(bad)?, pass: r.pass.unwrap_or_default() },
        "stats_reset" => Command::StatsReset,
        "stream" => Command::Stream(r.on.ok_or_else(bad)?),
        "hil" => Command::Hil(r.on.ok_or_else(bad)?),
        "bootloader" => Command::Bootloader,
        _ => return Err(ParseError::UnknownOp { seq: 0 }),
    })
}
