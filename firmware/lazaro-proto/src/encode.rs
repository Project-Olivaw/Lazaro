//! Encoders. Output is byte-identical to `lazaro_sim.proto` (compact, fixed key order).

use core::fmt::{self, Write};

use crate::types::{ErrCode, EventKind, Mode, SkillInfo, StateMsg};
use crate::VERSION;

/// Write `s` as a JSON string literal.
///
/// # Errors
///
/// Propagates the writer's error.
pub fn json_str(w: &mut impl Write, s: &str) -> fmt::Result {
    w.write_char('"')?;
    for c in s.chars() {
        match c {
            '"' => w.write_str("\\\"")?,
            '\\' => w.write_str("\\\\")?,
            '\n' => w.write_str("\\n")?,
            '\r' => w.write_str("\\r")?,
            '\t' => w.write_str("\\t")?,
            c if (c as u32) < 0x20 => write!(w, "\\u{:04x}", c as u32)?,
            c => w.write_char(c)?,
        }
    }
    w.write_char('"')
}

fn ints(w: &mut impl Write, v: &[i32]) -> fmt::Result {
    w.write_char('[')?;
    for (i, x) in v.iter().enumerate() {
        if i > 0 {
            w.write_char(',')?;
        }
        write!(w, "{x}")?;
    }
    w.write_char(']')
}

fn bool_str(b: bool) -> &'static str {
    if b { "true" } else { "false" }
}

/// `{"t":"hello",…}`.
///
/// # Errors
///
/// Propagates the writer's error.
pub fn hello(
    w: &mut impl Write,
    fw: &str,
    board: &str,
    imu: &str,
    skills: impl Iterator<Item = SkillInfo>,
) -> fmt::Result {
    write!(w, "{{\"t\":\"hello\",\"v\":{VERSION},\"name\":\"Lazaro\",\"fw\":")?;
    json_str(w, fw)?;
    w.write_str(",\"board\":")?;
    json_str(w, board)?;
    w.write_str(",\"imu\":")?;
    json_str(w, imu)?;
    w.write_str(",\"skills\":[")?;
    for (i, s) in skills.enumerate() {
        if i > 0 {
            w.write_char(',')?;
        }
        write!(w, "{{\"id\":{},\"name\":", s.id)?;
        json_str(w, s.name)?;
        w.write_str(",\"title\":")?;
        json_str(w, s.title)?;
        write!(w, ",\"catalog\":{}}}", bool_str(s.catalog))?;
    }
    w.write_str("]}")
}

/// `{"t":"state",…}`.
///
/// # Errors
///
/// Propagates the writer's error.
pub fn state(w: &mut impl Write, s: &StateMsg) -> fmt::Result {
    write!(w, "{{\"t\":\"state\",\"ms\":{},\"mode\":\"{}\",\"skill\":", s.ms, s.mode.as_str())?;
    json_str(w, s.skill)?;
    write!(w, ",\"auto\":{},\"pitch_cdeg\":{},\"acc\":", bool_str(s.auto), s.pitch_cdeg)?;
    ints(w, &s.acc)?;
    w.write_str(",\"gyr\":")?;
    ints(w, &s.gyr)?;
    w.write_str(",\"tgt\":")?;
    ints(w, &s.tgt)?;
    write!(
        w,
        ",\"falls\":{},\"getups\":{},\"fails\":{},\"last_ms\":{},\"best_ms\":{},\"fault\":\"{}\",\"infer_us\":{},\"rssi\":{},\"reset\":\"{}\"}}",
        s.falls,
        s.getups,
        s.fails,
        s.last_ms,
        s.best_ms,
        s.fault.as_str(),
        s.infer_us,
        s.rssi,
        s.reset.as_str()
    )
}

/// `{"t":"ack",…}`.
///
/// # Errors
///
/// Propagates the writer's error.
pub fn ack(w: &mut impl Write, seq: u32, err: ErrCode) -> fmt::Result {
    write!(
        w,
        "{{\"t\":\"ack\",\"seq\":{seq},\"ok\":{},\"err\":\"{}\"}}",
        bool_str(err == ErrCode::None),
        err.as_str()
    )
}

/// `{"t":"event",…}`.
///
/// # Errors
///
/// Propagates the writer's error.
pub fn event(w: &mut impl Write, ms: u32, kind: EventKind, a: i32) -> fmt::Result {
    write!(w, "{{\"t\":\"event\",\"ms\":{ms},\"kind\":\"{}\",\"a\":{a}}}", kind.as_str())
}

/// `{"t":"sample",…}` — one observation frame (USB stream / HIL).
///
/// # Errors
///
/// Propagates the writer's error.
pub fn sample(w: &mut impl Write, ms: u32, frame: &[i16], tgt: [i32; 2], mode: Mode) -> fmt::Result {
    write!(w, "{{\"t\":\"sample\",\"ms\":{ms},\"f\":[")?;
    for (i, x) in frame.iter().enumerate() {
        if i > 0 {
            w.write_char(',')?;
        }
        write!(w, "{x}")?;
    }
    w.write_str("],\"tgt\":")?;
    ints(w, &tgt)?;
    write!(w, ",\"mode\":\"{}\"}}", mode.as_str())
}

/// `{"t":"pong",…}`.
///
/// # Errors
///
/// Propagates the writer's error.
pub fn pong(w: &mut impl Write, ms: u32) -> fmt::Result {
    write!(w, "{{\"t\":\"pong\",\"ms\":{ms}}}")
}

/// A `core::fmt::Write` over a byte slice (no alloc). Overflow is an error, never a panic.
pub struct SliceWriter<'a> {
    buf: &'a mut [u8],
    len: usize,
}

impl<'a> SliceWriter<'a> {
    /// Wrap `buf`.
    pub fn new(buf: &'a mut [u8]) -> Self {
        Self { buf, len: 0 }
    }

    /// Bytes written so far.
    #[must_use]
    pub fn as_bytes(&self) -> &[u8] {
        &self.buf[..self.len]
    }

    /// Length written.
    #[must_use]
    pub fn len(&self) -> usize {
        self.len
    }

    /// Nothing written yet.
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.len == 0
    }
}

impl Write for SliceWriter<'_> {
    fn write_str(&mut self, s: &str) -> fmt::Result {
        let b = s.as_bytes();
        let end = self.len.checked_add(b.len()).ok_or(fmt::Error)?;
        if end > self.buf.len() {
            return Err(fmt::Error);
        }
        self.buf[self.len..end].copy_from_slice(b);
        self.len = end;
        Ok(())
    }
}
