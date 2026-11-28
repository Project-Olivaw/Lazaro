//! A WebSocket session on an HTTP worker's connection (`GET /api/v1/ws`).
//!
//! After the 101 handshake: `hello`, then a loop that answers client lines (text frames → the
//! core → ack/pong) and every `WS_STATE_PERIOD_MS` pushes `state` plus every event this client has
//! not seen yet (its own cursor in `EVENT_LOG`). When the client leaves during a lean (the phone's
//! tilt mode), the core's deadman returns the target to upright by itself. Adapted from sesame-fw.

use embassy_futures::select::{Either, select};
use embassy_net::tcp::TcpSocket;
use embassy_time::{Duration, Instant, Timer};
use lazaro_core::telemetry::write_event;
use lazaro_net::ws::{self, Decode, Frame};
use lazaro_proto::encode::SliceWriter;

use super::http::write_all;
use crate::config;
use crate::shared::{EFFECTS_KICK, SharedCore, now_ms, with_core, with_events};

/// Run the session until the client leaves. `rx` is the worker's request buffer, reused.
pub async fn run(core: &SharedCore, socket: &mut TcpSocket<'_>, accept: &[u8; 28], rx: &mut [u8]) {
    let mut frame = [0u8; config::WS_JSON_BYTES + 16];
    let n = ws::write_handshake(accept, &mut frame);
    if n == 0 || write_all(socket, &frame[..n]).await.is_err() {
        return;
    }
    socket.set_timeout(Some(Duration::from_millis(config::WS_KEEPALIVE_MS * 3)));
    socket.set_keep_alive(Some(Duration::from_millis(config::WS_KEEPALIVE_MS)));
    log::info!("ws: client connected");
    let mut s = Session { core, frame, json: [0; config::WS_JSON_BYTES], cursor: with_events(|l| l.head()) };
    let len = s.render(|c, w| c.write_hello(w));
    if s.send(socket, len).await.is_ok() {
        s.serve(socket, rx).await;
    }
    log::info!("ws: client gone");
}

struct Session<'a> {
    core: &'a SharedCore,
    frame: [u8; config::WS_JSON_BYTES + 16],
    json: [u8; config::WS_JSON_BYTES],
    cursor: u32,
}

impl Session<'_> {
    async fn serve(&mut self, socket: &mut TcpSocket<'_>, rx: &mut [u8]) {
        let period = Duration::from_millis(config::WS_STATE_PERIOD_MS);
        let mut next_push = Instant::now() + period;
        let mut filled = 0;
        loop {
            if filled == rx.len() {
                return;
            }
            match select(socket.read(&mut rx[filled..]), Timer::at(next_push)).await {
                Either::First(Ok(0) | Err(_)) => return,
                Either::First(Ok(n)) => {
                    filled += n;
                    if !self.drain(socket, rx, &mut filled).await {
                        return;
                    }
                }
                Either::Second(()) => {
                    next_push = (next_push + period).max(Instant::now());
                    if self.push(socket).await.is_err() {
                        return;
                    }
                }
            }
        }
    }

    /// Handle every complete frame; false = close.
    async fn drain(&mut self, socket: &mut TcpSocket<'_>, rx: &mut [u8], filled: &mut usize) -> bool {
        loop {
            let (consumed, keep) = match ws::decode(&mut rx[..*filled]) {
                Decode::Incomplete => return true,
                Decode::Invalid => {
                    let n = ws::encode_close(&mut self.frame);
                    let _ = write_all(socket, &self.frame[..n]).await;
                    return false;
                }
                Decode::Frame { frame, consumed } => match frame {
                    Frame::Text(text) => {
                        let now = now_ms();
                        let mut len = 0;
                        let json = &mut self.json;
                        with_core(self.core, |c| {
                            let mut w = SliceWriter::new(json);
                            if matches!(c.handle_line(now, text.as_bytes(), &mut w), Ok(true)) {
                                len = w.len();
                            }
                        });
                        EFFECTS_KICK.signal(());
                        if self.send(socket, len).await.is_err() {
                            return false;
                        }
                        (consumed, true)
                    }
                    Frame::Ping(payload) => {
                        let n = ws::encode_pong(payload, &mut self.frame);
                        if write_all(socket, &self.frame[..n]).await.is_err() {
                            return false;
                        }
                        (consumed, true)
                    }
                    Frame::Close => {
                        let n = ws::encode_close(&mut self.frame);
                        let _ = write_all(socket, &self.frame[..n]).await;
                        (consumed, false)
                    }
                    Frame::Binary(_) | Frame::Pong => (consumed, true),
                },
            };
            rx.copy_within(consumed..*filled, 0);
            *filled -= consumed;
            if !keep {
                return false;
            }
        }
    }

    async fn push(&mut self, socket: &mut TcpSocket<'_>) -> Result<(), ()> {
        let len = self.render(|c, w| c.write_state(w));
        self.send(socket, len).await?;
        while let Some((id, e)) = with_events(|l| l.after(self.cursor)) {
            self.cursor = id;
            let mut w = SliceWriter::new(&mut self.json);
            let len = if write_event(&mut w, &e).is_ok() { w.len() } else { 0 };
            self.send(socket, len).await?;
        }
        Ok(())
    }

    fn render(&mut self, f: impl FnOnce(&lazaro_core::Core, &mut SliceWriter<'_>) -> core::fmt::Result) -> usize {
        let json = &mut self.json;
        with_core(self.core, |c| {
            let mut w = SliceWriter::new(json);
            if f(c, &mut w).is_ok() { w.len() } else { 0 }
        })
    }

    async fn send(&mut self, socket: &mut TcpSocket<'_>, len: usize) -> Result<(), ()> {
        if len == 0 {
            return Ok(());
        }
        let n = ws::encode_text(&self.json[..len], &mut self.frame);
        if n == 0 {
            return Ok(());
        }
        write_all(socket, &self.frame[..n]).await.map_err(|_| ())
    }
}
