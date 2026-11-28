//! Minimal HTTP/1.x request-head parser + the few responses the robot sends.

/// Largest request head accepted.
pub const MAX_REQUEST: usize = 1024;
/// The WebSocket endpoint.
pub const WS_PATH: &str = "/api/v1/ws";

/// A parsed request head.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Request<'a> {
    /// `GET`, `POST`, …
    pub method: &'a str,
    /// Path without the query.
    pub path: &'a str,
    /// `Sec-WebSocket-Key` when `Upgrade: websocket` was present.
    pub ws_key: Option<&'a str>,
}

/// Parse outcome.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Parse<'a> {
    /// Need more bytes.
    Incomplete,
    /// Head complete; `consumed` bytes (bodies are not supported and ignored).
    Complete {
        /// The request.
        request: Request<'a>,
        /// Bytes of the head.
        consumed: usize,
    },
    /// Malformed.
    Invalid,
    /// Head longer than [`MAX_REQUEST`].
    TooLarge,
}

fn find(hay: &[u8], needle: &[u8]) -> Option<usize> {
    hay.windows(needle.len()).position(|w| w == needle)
}

/// Parse the head in `buf`.
#[must_use]
pub fn parse(buf: &[u8]) -> Parse<'_> {
    let Some(end) = find(buf, b"\r\n\r\n") else {
        return if buf.len() >= MAX_REQUEST { Parse::TooLarge } else { Parse::Incomplete };
    };
    let Ok(head) = core::str::from_utf8(&buf[..end]) else { return Parse::Invalid };
    let mut lines = head.split("\r\n");
    let Some(first) = lines.next() else { return Parse::Invalid };
    let mut parts = first.split(' ').filter(|p| !p.is_empty());
    let (Some(method), Some(target), Some(version)) = (parts.next(), parts.next(), parts.next()) else {
        return Parse::Invalid;
    };
    if !version.starts_with("HTTP/1.") || !target.starts_with('/') {
        return Parse::Invalid;
    }
    let path = target.split_once('?').map_or(target, |(p, _)| p);
    let mut upgrade = false;
    let mut key = None;
    for line in lines {
        let Some((name, value)) = line.split_once(':') else { return Parse::Invalid };
        let (name, value) = (name.trim(), value.trim());
        if name.eq_ignore_ascii_case("upgrade") {
            upgrade = value.eq_ignore_ascii_case("websocket");
        } else if name.eq_ignore_ascii_case("sec-websocket-key") {
            key = Some(value);
        }
    }
    Parse::Complete { request: Request { method, path, ws_key: if upgrade { key } else { None } }, consumed: end + 4 }
}

/// The landing page served on `/` (the app is the real UI).
pub const INDEX_HTML: &str = "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'>\
<title>Lázaro</title><body style='font:16px system-ui;margin:2em;max-width:32em'>\
<h1>Lázaro</h1><p>I am a robot that taught itself to stand up.</p>\
<p>Open the <b>Lázaro</b> app on your phone to drive me, or connect a WebSocket to \
<code>/api/v1/ws</code> (protocol: <code>docs/protocol.md</code>).</p></body>";

/// Write a complete small response (`Connection: close`); returns the length (0 if too small).
#[must_use]
pub fn write_response(status: &str, content_type: &str, body: &[u8], out: &mut [u8]) -> usize {
    use core::fmt::Write;
    struct W<'a> {
        b: &'a mut [u8],
        n: usize,
    }
    impl Write for W<'_> {
        fn write_str(&mut self, s: &str) -> core::fmt::Result {
            let end = self.n + s.len();
            if end > self.b.len() {
                return Err(core::fmt::Error);
            }
            self.b[self.n..end].copy_from_slice(s.as_bytes());
            self.n = end;
            Ok(())
        }
    }
    let mut w = W { b: out, n: 0 };
    let head = write!(
        w,
        "HTTP/1.1 {status}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nConnection: close\r\nAccess-Control-Allow-Origin: *\r\n\r\n",
        body.len()
    );
    let n = w.n;
    if head.is_err() || n + body.len() > out.len() {
        return 0;
    }
    out[n..n + body.len()].copy_from_slice(body);
    n + body.len()
}
