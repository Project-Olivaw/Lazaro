//! The human serial console: short text commands translated to protocol lines, so a person in
//! `screen`/`picocom` and the Mac tools drive the exact same code path.
//!
//! ```text
//! help | status | wake | limp | stop | getup | gentle | lie [-1|1] | wave [mHz] [‰] | lean ‰
//! pose <j1_cdeg> <j2_cdeg> | trim <0|1> <µs> | level | gyro | save | clear | auto on|off
//! stream on|off | hil on|off | wifi <ssid> [pass] | stats reset | bootloader
//! ```

use core::fmt::{self, Write};

use lazaro_proto::encode::json_str;

/// Help text (`help`).
pub const HELP: &str = "commands: status wake limp stop getup gentle lie [-1|1] wave [mHz] [permille] lean <permille>\n\
  pose <j1_cdeg> <j2_cdeg> trim <0|1> <us> level gyro save clear auto on|off stream on|off\n\
  hil on|off wifi <ssid> [pass] stats reset bootloader help\n";

/// What a console line means.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CliLine {
    /// Print [`HELP`].
    Help,
    /// Print the state line.
    Status,
    /// A protocol line was written into the output buffer.
    Json,
    /// Not understood.
    Unknown,
}

fn int(s: Option<&str>) -> Option<i32> {
    s?.parse().ok()
}

fn on(s: Option<&str>) -> Option<bool> {
    match s? {
        "on" | "1" | "true" => Some(true),
        "off" | "0" | "false" => Some(false),
        _ => None,
    }
}

/// Translate `line` into a protocol command (written into `out`, `seq` 1).
///
/// # Errors
///
/// Only if `out` overflows.
pub fn translate(line: &str, out: &mut impl Write) -> Result<CliLine, fmt::Error> {
    let mut w = line.split_whitespace();
    let Some(cmd) = w.next() else {
        return Ok(CliLine::Unknown);
    };
    let (a, b) = (w.next(), w.next());
    let head = "{\"t\":\"cmd\",\"seq\":1,\"op\":";
    match cmd {
        "help" | "?" => return Ok(CliLine::Help),
        "status" => return Ok(CliLine::Status),
        "wake" | "limp" | "stop" | "bootloader" => write!(out, "{head}\"{cmd}\"}}")?,
        "getup" => write!(out, "{head}\"skill\",\"skill\":\"getup\"}}")?,
        "gentle" => write!(out, "{head}\"skill\",\"skill\":\"getup_gentle\"}}")?,
        "lie" => write!(
            out,
            "{head}\"skill\",\"skill\":\"lie_down\",\"a\":{}}}",
            int(a).unwrap_or(1)
        )?,
        "wave" => write!(
            out,
            "{head}\"skill\",\"skill\":\"wave\",\"a\":{},\"b\":{}}}",
            int(a).unwrap_or(0),
            int(b).unwrap_or(0)
        )?,
        "lean" => match int(a) {
            Some(p) => write!(out, "{head}\"skill\",\"skill\":\"lean\",\"a\":{p}}}")?,
            None => return Ok(CliLine::Unknown),
        },
        "pose" => match (int(a), int(b)) {
            (Some(x), Some(y)) => write!(out, "{head}\"pose\",\"a\":{x},\"b\":{y}}}")?,
            _ => return Ok(CliLine::Unknown),
        },
        "trim" => match (int(a), int(b)) {
            (Some(j), Some(us)) => write!(out, "{head}\"calib\",\"what\":\"trim\",\"j\":{j},\"a\":{us}}}")?,
            _ => return Ok(CliLine::Unknown),
        },
        "level" | "gyro" | "save" | "clear" => write!(out, "{head}\"calib\",\"what\":\"{cmd}\"}}")?,
        "auto" | "stream" | "hil" => match on(a) {
            Some(v) => write!(out, "{head}\"{cmd}\",\"on\":{v}}}")?,
            None => return Ok(CliLine::Unknown),
        },
        "stats" if a == Some("reset") => write!(out, "{head}\"stats_reset\"}}")?,
        "wifi" => match a {
            Some(ssid) => {
                write!(out, "{head}\"wifi\",\"ssid\":")?;
                json_str(out, ssid)?;
                out.write_str(",\"pass\":")?;
                json_str(out, b.unwrap_or(""))?;
                out.write_char('}')?;
            }
            None => return Ok(CliLine::Unknown),
        },
        _ => return Ok(CliLine::Unknown),
    }
    Ok(CliLine::Json)
}
