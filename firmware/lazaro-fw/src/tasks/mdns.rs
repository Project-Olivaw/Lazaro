//! mDNS responder (edge-mdns), one instance per stack: `lazaro.local` plus the services
//! `_http._tcp` and `_lazaro._tcp` (port 80, TXT `fw ver api id`) — the app browses the latter.
//! The station instance restarts whenever the DHCP address changes. Adapted from sesame-fw.

use core::fmt::Write as _;
use core::net::{Ipv4Addr, Ipv6Addr};

use edge_mdns::buf::VecBufAccess;
use edge_mdns::domain::base::Ttl;
use edge_mdns::host::{Host, Service, ServiceAnswers};
use edge_mdns::io::{IPV4_DEFAULT_SOCKET, Mdns};
use edge_mdns::{HostAnswersMdnsHandler, NoHostAnswers};
use edge_nal::UdpSplit;
use edge_nal_embassy::{Udp, UdpBuffers};
use embassy_futures::select::{Either, select};
use embassy_net::Stack;
use embassy_sync::blocking_mutex::raw::NoopRawMutex;
use embassy_sync::signal::Signal;
use embassy_time::{Duration, Timer};
use heapless::String;

use crate::config;


/// Which stack an instance serves.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Side {
    /// The soft-AP (static address).
    Ap,
    /// The station (DHCP address, may change).
    Sta,
}

/// Hardware RNG for edge-mdns's response jitter.
struct HwRng(esp_hal::rng::Rng);

impl rand_core::TryRng for HwRng {
    type Error = core::convert::Infallible;
    fn try_next_u32(&mut self) -> Result<u32, Self::Error> {
        Ok(self.0.random())
    }
    fn try_next_u64(&mut self) -> Result<u64, Self::Error> {
        Ok((u64::from(self.0.random()) << 32) | u64::from(self.0.random()))
    }
    fn try_fill_bytes(&mut self, dst: &mut [u8]) -> Result<(), Self::Error> {
        for chunk in dst.chunks_mut(4) {
            let bytes = self.0.random().to_le_bytes();
            chunk.copy_from_slice(&bytes[..chunk.len()]);
        }
        Ok(())
    }
}

/// Respond to mDNS queries on `stack` forever.
#[embassy_executor::task(pool_size = 2)]
pub async fn run(
    stack: Stack<'static>,
    side: Side,
    mac_suffix: [u8; 3],
) {
    let mut id: String<6> = String::new();
    for b in mac_suffix {
        let _ = write!(id, "{b:02x}");
    }
    let txt = [
        ("fw", "lazaro"),
        ("ver", env!("CARGO_PKG_VERSION")),
        ("api", "1"),
        ("id", id.as_str()),
    ];
    let http = Service {
        name: config::HOSTNAME,
        priority: 0,
        weight: 0,
        service: "_http",
        protocol: "_tcp",
        port: config::HTTP_PORT,
        service_subtypes: &[],
        txt_kvs: &[],
    };
    let lazaro = Service {
        service: "_lazaro",
        txt_kvs: &txt,
        ..http.clone()
    };

    // Our answers (A + 2×SRV/TXT/PTR) fit well within 1 KiB.
    let buffers: UdpBuffers<1, 1024, 1024, 2> = UdpBuffers::new();
    let udp = Udp::new(stack, &buffers);
    let recv_buf: VecBufAccess<NoopRawMutex, 1024> = VecBufAccess::new();
    let send_buf: VecBufAccess<NoopRawMutex, 1024> = VecBufAccess::new();
    let signal: Signal<NoopRawMutex, ()> = Signal::new();

    loop {
        stack.wait_config_up().await;
        let Some(ip) = stack.config_v4().map(|c| c.address.address()) else {
            Timer::after(Duration::from_secs(1)).await;
            continue;
        };
        let host = Host {
            hostname: config::HOSTNAME,
            ipv4: ip,
            ipv6: Ipv6Addr::UNSPECIFIED,
            ttl: Ttl::from_secs(config::MDNS_TTL_SECS),
        };
        let answers = NoHostAnswers
            .chain(ServiceAnswers::new(&host, &http))
            .chain(ServiceAnswers::new(&host, &lazaro));

        match edge_mdns::io::bind(&udp, IPV4_DEFAULT_SOCKET, Some(ip), None).await {
            Ok(mut socket) => {
                let (recv, send) = socket.split();
                let mdns = Mdns::new(
                    Some(ip),
                    None,
                    recv,
                    send,
                    &recv_buf,
                    &send_buf,
                    HwRng(esp_hal::rng::Rng::new()),
                    &signal,
                );
                log::info!("mdns: {}.local on {side:?} ({ip})", config::HOSTNAME);
                let outcome = select(
                    mdns.run(HostAnswersMdnsHandler::new(&answers)),
                    address_changed(stack, ip),
                )
                .await;
                if let Either::First(Err(e)) = outcome {
                    log::warn!("mdns ({side:?}): {e:?}");
                }
            }
            Err(e) => {
                log::warn!("mdns ({side:?}): bind failed {e:?}");
            }
        }
        Timer::after(Duration::from_secs(1)).await;
    }
}

/// Completes when the stack loses `ip` (link down or a new lease).
async fn address_changed(stack: Stack<'static>, ip: Ipv4Addr) {
    loop {
        Timer::after(Duration::from_secs(2)).await;
        if stack.config_v4().map(|c| c.address.address()) != Some(ip) {
            return;
        }
    }
}
