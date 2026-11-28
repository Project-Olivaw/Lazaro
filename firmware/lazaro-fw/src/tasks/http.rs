//! HTTP workers (port 80) on both stacks: `GET /api/v1/ws` upgrades to the WebSocket session,
//! anything else gets the small landing page (so captive-portal probes on the AP land somewhere
//! useful). One request per connection. Adapted from sesame-fw.

use alloc::vec;

use embassy_net::Stack;
use embassy_net::tcp::TcpSocket;
use embassy_time::{Duration, with_timeout};
use lazaro_net::http::{self, INDEX_HTML, Parse, WS_PATH};
use lazaro_net::ws;

use crate::config;
use crate::shared::SharedCore;

/// Which stack a worker listens on (for logs).
#[derive(Debug, Clone, Copy)]
pub enum Iface {
    /// soft-AP (192.168.4.1).
    Ap,
    /// Station (home network).
    Sta,
}

/// One connection worker.
#[embassy_executor::task(pool_size = config::HTTP_WORKERS)]
pub async fn run(core: &'static SharedCore, stack: Stack<'static>, iface: Iface) {
    // Allocated once and never freed (workers run forever).
    let buffers = vec![0u8; config::TCP_RX_BYTES + config::TCP_TX_BYTES + http::MAX_REQUEST].leak();
    let (rx_buf, rest) = buffers.split_at_mut(config::TCP_RX_BYTES);
    let (tx_buf, req) = rest.split_at_mut(config::TCP_TX_BYTES);
    loop {
        let mut socket = TcpSocket::new(stack, &mut *rx_buf, &mut *tx_buf);
        socket.set_timeout(Some(Duration::from_millis(config::HTTP_IDLE_TIMEOUT_MS)));
        if let Err(e) = socket.accept(config::HTTP_PORT).await {
            log::debug!("http({iface:?}): accept failed {e:?}");
            continue;
        }
        serve(core, &mut socket, req).await;
        linger_close(&mut socket).await;
    }
}

async fn serve(core: &SharedCore, socket: &mut TcpSocket<'_>, req: &mut [u8]) {
    let mut filled = 0;
    let (path, key) = loop {
        if filled == req.len() {
            return;
        }
        match socket.read(&mut req[filled..]).await {
            Ok(0) | Err(_) => return,
            Ok(n) => filled += n,
        }
        match http::parse(&req[..filled]) {
            Parse::Incomplete => {}
            Parse::Complete { request, .. } => {
                let is_ws = request.path == WS_PATH;
                break (is_ws, request.ws_key.map(ws::accept_key));
            }
            Parse::TooLarge | Parse::Invalid => return,
        }
    };
    match (path, key) {
        (true, Some(accept)) => super::ws_session::run(core, socket, &accept, req).await,
        _ => {
            let mut out = [0u8; 1024];
            let n = http::write_response("200 OK", "text/html; charset=utf-8", INDEX_HTML.as_bytes(), &mut out);
            let _ = write_all(socket, &out[..n]).await;
            let _ = socket.flush().await;
        }
    }
}

pub(super) async fn write_all(socket: &mut TcpSocket<'_>, mut bytes: &[u8]) -> Result<(), embassy_net::tcp::Error> {
    while !bytes.is_empty() {
        let n = socket.write(bytes).await?;
        if n == 0 {
            return Err(embassy_net::tcp::Error::ConnectionReset);
        }
        bytes = &bytes[n..];
    }
    Ok(())
}

async fn linger_close(socket: &mut TcpSocket<'_>) {
    socket.close();
    let drain = async {
        let mut sink = [0u8; 64];
        while let Ok(n) = socket.read(&mut sink).await {
            if n == 0 {
                break;
            }
        }
    };
    let _ = with_timeout(Duration::from_millis(config::HTTP_LINGER_MS), drain).await;
    socket.abort();
    let _ = with_timeout(Duration::from_millis(config::HTTP_LINGER_MS), socket.flush()).await;
}
