//! HTTP head parsing and WebSocket framing.
#![allow(clippy::pedantic, missing_docs, clippy::unwrap_used)]

use lazaro_net::http::{self, Parse};
use lazaro_net::ws::{self, Decode, Frame};

#[test]
fn rfc6455_handshake_example() {
    // RFC 6455 §1.3.
    assert_eq!(&ws::accept_key("dGhlIHNhbXBsZSBub25jZQ=="), b"s3pPLMBiTxaQ9kYGzzhZRbK+xOo=");
}

#[test]
fn parses_a_websocket_upgrade() {
    let req = b"GET /api/v1/ws?x=1 HTTP/1.1\r\nHost: lazaro.local\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: abc==\r\n\r\n";
    match http::parse(req) {
        Parse::Complete { request, consumed } => {
            assert_eq!(request.method, "GET");
            assert_eq!(request.path, http::WS_PATH);
            assert_eq!(request.ws_key, Some("abc=="));
            assert_eq!(consumed, req.len());
        }
        p => panic!("{p:?}"),
    }
    assert_eq!(http::parse(b"GET / HTTP/1.1\r\nHost: x"), Parse::Incomplete);
    assert_eq!(http::parse(b"garbage\r\n\r\n"), Parse::Invalid);
}

#[test]
fn decodes_a_masked_text_frame_and_encodes_a_reply() {
    // "Hello" masked with 37 fa 21 3d (RFC 6455 §5.7).
    let mut f = [0x81, 0x85, 0x37, 0xfa, 0x21, 0x3d, 0x7f, 0x9f, 0x4d, 0x51, 0x58];
    match ws::decode(&mut f) {
        Decode::Frame { frame: Frame::Text(t), consumed } => {
            assert_eq!(t, "Hello");
            assert_eq!(consumed, 11);
        }
        d => panic!("{d:?}"),
    }
    let mut out = [0u8; 16];
    let n = ws::encode_text(b"Hello", &mut out);
    assert_eq!(&out[..n], &[0x81, 0x05, b'H', b'e', b'l', b'l', b'o']);
    // Unmasked client frames are a protocol error.
    let mut bad = [0x81, 0x05, b'H', b'e', b'l', b'l', b'o'];
    assert!(matches!(ws::decode(&mut bad), Decode::Invalid));
}

#[test]
fn responses_fit_or_report_zero() {
    let mut out = [0u8; 1024];
    let n = http::write_response("200 OK", "text/html; charset=utf-8", http::INDEX_HTML.as_bytes(), &mut out);
    assert!(n > http::INDEX_HTML.len());
    let mut tiny = [0u8; 10];
    assert_eq!(http::write_response("200 OK", "text/plain", b"x", &mut tiny), 0);
}
