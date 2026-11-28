//! Wi-Fi manager. The soft-AP (`Lazaro-xxxx`, password `levantate`) is up the whole time; the
//! station joins the saved network (or one sent with `{"op":"wifi",…}`), reconnects with
//! exponential backoff and reports RSSI to the core. Adapted (and trimmed) from sesame-fw.

use embassy_futures::select::{Either, Either3, select, select3};
use embassy_net::Stack;
use embassy_time::{Duration, Instant, Timer, with_timeout};
use esp_radio::wifi::WifiController;
use heapless::String;

use crate::config;
use crate::net::apsta_config;
use crate::shared::{SharedCore, WIFI_CMD, WifiCmd, WifiCreds, with_core};

/// The Wi-Fi task.
#[embassy_executor::task]
pub async fn run(
    core: &'static SharedCore,
    mut controller: WifiController<'static>,
    sta: Stack<'static>,
    ap_ssid: String<32>,
    saved: Option<WifiCreds>,
) {
    log::info!("wifi: AP '{}' (password '{}') at 192.168.4.1", ap_ssid, config::AP_PASSWORD);
    let mut target = saved;
    let mut next = Instant::now();
    let mut backoff = config::STA_BACKOFF_MIN_MS;
    let mut connected = false;
    loop {
        if connected {
            let rssi_tick = Timer::after(Duration::from_millis(config::RSSI_PERIOD_MS));
            match select3(WIFI_CMD.receive(), controller.wait_for_disconnect_async(), rssi_tick).await {
                Either3::First(WifiCmd::Connect(c)) => {
                    let _ = with_timeout(Duration::from_secs(3), controller.disconnect_async()).await;
                    connected = false;
                    target = Some(c);
                    next = Instant::now();
                    backoff = config::STA_BACKOFF_MIN_MS;
                }
                Either3::Second(_) => {
                    log::warn!("wifi: station link lost");
                    connected = false;
                    with_core(core, |c| c.set_rssi(0));
                    next = Instant::now() + Duration::from_millis(config::STA_BACKOFF_MIN_MS);
                }
                Either3::Third(()) => {
                    if let Ok(rssi) = controller.rssi() {
                        with_core(core, |c| c.set_rssi(rssi));
                    }
                }
            }
        } else if let Some(creds) = target.clone().filter(|_| Instant::now() >= next) {
            log::info!("wifi: joining '{}'", creds.ssid);
            match join(&mut controller, sta, &creds, &ap_ssid).await {
                Some(ip) => {
                    log::info!("wifi: joined '{}' as {}.{}.{}.{} — http://lazaro.local", creds.ssid, ip[0], ip[1], ip[2], ip[3]);
                    connected = true;
                    backoff = config::STA_BACKOFF_MIN_MS;
                    if let Ok(rssi) = controller.rssi() {
                        with_core(core, |c| c.set_rssi(rssi));
                    }
                }
                None => {
                    log::warn!("wifi: joining '{}' failed; retry in {} s", creds.ssid, backoff / 1000);
                    next = Instant::now() + Duration::from_millis(backoff);
                    backoff = (backoff * 2).min(config::STA_BACKOFF_MAX_MS);
                }
            }
        } else {
            let wake = if target.is_some() { next } else { Instant::MAX };
            if let Either::First(WifiCmd::Connect(c)) = select(WIFI_CMD.receive(), Timer::at(wake)).await {
                target = Some(c);
                next = Instant::now();
                backoff = config::STA_BACKOFF_MIN_MS;
            }
        }
    }
}

/// Configure, associate and wait for a DHCP lease. Returns the address.
async fn join(controller: &mut WifiController<'static>, sta: Stack<'static>, creds: &WifiCreds, ap_ssid: &str) -> Option<[u8; 4]> {
    let cfg = apsta_config(Some(creds), ap_ssid).ok()?;
    controller.set_config(&cfg).ok()?;
    let connect = with_timeout(Duration::from_millis(config::STA_CONNECT_TIMEOUT_MS), controller.connect_async()).await;
    if !matches!(connect, Ok(Ok(_))) {
        let _ = with_timeout(Duration::from_secs(3), controller.disconnect_async()).await;
        return None;
    }
    let dhcp = with_timeout(Duration::from_millis(config::STA_DHCP_TIMEOUT_MS), sta.wait_config_up()).await;
    match sta.config_v4().filter(|_| dhcp.is_ok()) {
        Some(lease) => Some(lease.address.address().octets()),
        None => {
            let _ = with_timeout(Duration::from_secs(3), controller.disconnect_async()).await;
            None
        }
    }
}
