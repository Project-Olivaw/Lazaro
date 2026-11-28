//! RFC 6455 WebSocket helpers (server side): handshake, frame decode (unmasking in place),
//! frame encode (server frames are never masked). Text frames carry one JSON object each.
//! Adapted from sesame-core.

/// Max concurrent WebSocket clients (`/api/v1/ws`).
pub const MAX_CLIENTS: usize = 2;

/// Compute `Sec-WebSocket-Accept` = base64(sha1(key + GUID)).
#[must_use]
pub fn accept_key(key: &str) -> [u8; 28] {
    crate::sha1::base64_20(&crate::sha1::sha1(&[
        key.trim().as_bytes(),
        GUID.as_bytes(),
    ]))
}

/// RFC 6455 magic GUID.
pub const GUID: &str = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
/// Largest client frame payload accepted (clients send small JSON objects).
pub const MAX_FRAME_PAYLOAD: usize = 1024;
/// Close status sent by [`encode_close`] (normal closure).
pub const CLOSE_NORMAL: u16 = 1000;

/// Write the `101 Switching Protocols` response; returns the length (0 if `out` too small).
#[must_use]
pub fn write_handshake(accept: &[u8; 28], out: &mut [u8]) -> usize {
    let head: &[u8] = b"HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ";
    let tail: &[u8] = b"\r\n\r\n";
    let n = head.len() + accept.len() + tail.len();
    if out.len() < n {
        return 0;
    }
    out[..head.len()].copy_from_slice(head);
    out[head.len()..head.len() + accept.len()].copy_from_slice(accept);
    out[head.len() + accept.len()..n].copy_from_slice(tail);
    n
}

/// A decoded frame.
#[derive(Debug)]
pub enum Frame<'a> {
    /// UTF-8 text
    Text(&'a str),
    /// Binary (ignored by the robot)
    Binary(&'a [u8]),
    /// Ping → reply with [`encode_pong`]
    Ping(&'a [u8]),
    /// Pong
    Pong,
    /// Close → reply with [`encode_close`] and drop the connection
    Close,
}

/// Result of [`decode`].
#[derive(Debug)]
pub enum Decode<'a> {
    /// Need more bytes.
    Incomplete,
    /// One frame; `consumed` bytes used.
    Frame {
        /// The frame
        frame: Frame<'a>,
        /// Bytes used
        consumed: usize,
    },
    /// Protocol error (unmasked client frame, fragmented control frame, bad UTF-8, too large) → close.
    Invalid,
}

/// Decode one client frame from `buf`, unmasking the payload in place. Fragmented messages are
/// not supported (clients send small single-frame JSON).
pub fn decode(buf: &mut [u8]) -> Decode<'_> {
    if buf.len() < 2 {
        return Decode::Incomplete;
    }
    let (fin, rsv, opcode) = (buf[0] & 0x80 != 0, buf[0] & 0x70, buf[0] & 0x0F);
    let masked = buf[1] & 0x80 != 0;
    let (len, mut pos) = match buf[1] & 0x7F {
        126 if buf.len() < 4 => return Decode::Incomplete,
        126 => (usize::from(u16::from_be_bytes([buf[2], buf[3]])), 4),
        127 if buf.len() < 10 => return Decode::Incomplete,
        127 => {
            let mut b = [0u8; 8];
            b.copy_from_slice(&buf[2..10]);
            (
                usize::try_from(u64::from_be_bytes(b)).unwrap_or(usize::MAX),
                10,
            )
        }
        n => (usize::from(n), 2),
    };
    let control = opcode & 0x08 != 0;
    if !masked || rsv != 0 || !fin || len > MAX_FRAME_PAYLOAD || (control && len > 125) {
        return Decode::Invalid;
    }
    if buf.len() < pos + 4 + len {
        return Decode::Incomplete;
    }
    let mask = [buf[pos], buf[pos + 1], buf[pos + 2], buf[pos + 3]];
    pos += 4;
    for (i, b) in buf[pos..pos + len].iter_mut().enumerate() {
        *b ^= mask[i % 4];
    }
    let consumed = pos + len;
    let payload: &[u8] = &buf[pos..consumed];
    let frame = match opcode {
        0x1 => match core::str::from_utf8(payload) {
            Ok(t) => Frame::Text(t),
            Err(_) => return Decode::Invalid,
        },
        0x2 => Frame::Binary(payload),
        0x8 => Frame::Close,
        0x9 => Frame::Ping(payload),
        0xA => Frame::Pong,
        _ => return Decode::Invalid,
    };
    Decode::Frame { frame, consumed }
}

fn encode(opcode: u8, payload: &[u8], out: &mut [u8]) -> usize {
    let len = payload.len();
    let head = if len < 126 {
        2
    } else if u16::try_from(len).is_ok() {
        4
    } else {
        10
    };
    if out.len() < head + len {
        return 0;
    }
    out[0] = 0x80 | opcode;
    match head {
        2 => out[1] = u8::try_from(len).unwrap_or(0),
        4 => {
            out[1] = 126;
            out[2..4].copy_from_slice(&u16::try_from(len).unwrap_or(0).to_be_bytes());
        }
        _ => {
            out[1] = 127;
            out[2..10].copy_from_slice(&(len as u64).to_be_bytes());
        }
    }
    out[head..head + len].copy_from_slice(payload);
    head + len
}

/// Encode a server text frame; returns the length (0 if `out` too small).
#[must_use]
pub fn encode_text(payload: &[u8], out: &mut [u8]) -> usize {
    encode(0x1, payload, out)
}

/// Encode a pong echoing `payload`.
#[must_use]
pub fn encode_pong(payload: &[u8], out: &mut [u8]) -> usize {
    encode(0xA, payload, out)
}

/// Encode a close frame.
#[must_use]
pub fn encode_close(out: &mut [u8]) -> usize {
    encode(0x8, &CLOSE_NORMAL.to_be_bytes(), out)
}
