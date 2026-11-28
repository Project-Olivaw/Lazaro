//! Captive DNS on the soft-AP (edge-captive): every name resolves to 192.168.4.1, like the stock
//! `DNSServer`, so any URL typed on a phone joined to `Lazaro-xxxx` lands on the robot.

use core::net::{IpAddr, Ipv4Addr, SocketAddr};

use edge_nal_embassy::{Udp, UdpBuffers};
use embassy_net::Stack;
use embassy_time::{Duration, Timer};

use crate::config;
use crate::net::ap_ip;

/// Answer DNS on the AP stack forever (restarts after errors).
#[embassy_executor::task]
pub async fn run(stack: Stack<'static>) {
    stack.wait_link_up().await;
    let buffers: UdpBuffers<1, 512, 512, 4> = UdpBuffers::new();
    let udp = Udp::new(stack, &buffers);
    let local = SocketAddr::new(IpAddr::V4(Ipv4Addr::UNSPECIFIED), 53);
    let ttl = core::time::Duration::from_secs(config::CAPTIVE_DNS_TTL_SECS);
    let mut tx = [0u8; 512];
    let mut rx = [0u8; 512];
    loop {
        log::info!("dns: captive resolver on the AP");
        if let Err(e) = edge_captive::io::run(&udp, local, &mut tx, &mut rx, ap_ip(), ttl).await {
            log::warn!("dns: {e:?}; restarting");
        }
        Timer::after(Duration::from_secs(1)).await;
    }
}
