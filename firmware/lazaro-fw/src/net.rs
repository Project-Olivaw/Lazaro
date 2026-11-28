//! Wi-Fi + IP bring-up (not a task): the esp-radio controller in AP+STA mode and two embassy-net
//! stacks — a static 192.168.4.1/24 one on the soft-AP and a DHCP client on the station.
//! Adapted from sesame-fw.

use core::fmt::Write as _;
use core::net::Ipv4Addr;

use embassy_net::{DhcpConfig, Ipv4Cidr, Runner, Stack, StackResources, StaticConfigV4};
use esp_hal::peripherals::WIFI;
use esp_radio::wifi::ap::AccessPointConfig;
use esp_radio::wifi::sta::StationConfig;
use esp_radio::wifi::{AuthenticationMethodConfig, Config, ControllerConfig, Interface, WifiController, WifiError};
use heapless::String;
use static_cell::StaticCell;

use crate::config;
use crate::shared::WifiCreds;

/// Sockets on the AP stack: DHCP server, captive DNS, mDNS + the HTTP workers.
const AP_SOCKETS: usize = 3 + config::HTTP_WORKERS_AP;
/// Sockets on the station stack: DHCP client, mDNS + the HTTP workers.
const STA_SOCKETS: usize = 2 + config::HTTP_WORKERS_STA;

static AP_RESOURCES: StaticCell<StackResources<AP_SOCKETS>> = StaticCell::new();
static STA_RESOURCES: StaticCell<StackResources<STA_SOCKETS>> = StaticCell::new();

/// Everything the Wi-Fi side needs, created once at boot.
pub struct Net {
    /// The radio controller (owned by the wifi task).
    pub controller: WifiController<'static>,
    /// soft-AP IP stack.
    pub ap: Stack<'static>,
    /// Station IP stack.
    pub sta: Stack<'static>,
    /// Drives the soft-AP stack.
    pub ap_runner: Runner<'static, Interface>,
    /// Drives the station stack.
    pub sta_runner: Runner<'static, Interface>,
}

/// The AP gateway address.
pub fn ap_ip() -> Ipv4Addr {
    let [a, b, c, d] = config::AP_IP;
    Ipv4Addr::new(a, b, c, d)
}

/// `Lazaro-1a2b` from the MAC.
pub fn ap_ssid(mac_suffix: [u8; 3]) -> String<32> {
    let mut s = String::new();
    let _ = write!(s, "{}{:02x}{:02x}", config::AP_SSID_PREFIX, mac_suffix[1], mac_suffix[2]);
    s
}

fn ap_config(ssid: &str) -> AccessPointConfig {
    let ssid = ssid.try_into().unwrap_or_default();
    let password = config::AP_PASSWORD.try_into().unwrap_or_default();
    AccessPointConfig::default()
        .with_ssid(ssid)
        .with_authentication(AuthenticationMethodConfig::Wpa2Personal(password))
        .with_channel(config::AP_CHANNEL)
        .with_max_connections(config::AP_MAX_CLIENTS)
}

/// AP+STA with the station part pointing at `creds` (or unconfigured).
///
/// # Errors
///
/// If an SSID/password does not fit esp-radio's limits.
pub fn apsta_config(creds: Option<&WifiCreds>, ap_ssid: &str) -> Result<Config, WifiError> {
    let sta = match creds {
        None => StationConfig::default(),
        Some(c) => {
            let ssid = c.ssid.as_str().try_into()?;
            let auth = if c.pass.is_empty() {
                AuthenticationMethodConfig::Open
            } else {
                AuthenticationMethodConfig::Wpa2Personal(c.pass.as_str().try_into()?)
            };
            StationConfig::default().with_ssid(ssid).with_authentication(auth)
        }
    };
    Ok(Config::AccessPointStation(sta, ap_config(ap_ssid)))
}

/// Start the radio (AP up immediately) and create both IP stacks.
///
/// # Errors
///
/// The esp-radio error if the controller cannot start.
pub fn init(wifi: WIFI<'static>, seed: u64, ap_ssid: &str) -> Result<Net, WifiError> {
    let controller =
        WifiController::new(wifi, ControllerConfig::default().with_initial_config(apsta_config(None, ap_ssid)?))?;
    let ap_cfg = embassy_net::Config::ipv4_static(StaticConfigV4 {
        address: Ipv4Cidr::new(ap_ip(), config::AP_PREFIX),
        gateway: Some(ap_ip()),
        dns_servers: heapless::Vec::new(),
    });
    let mut dhcp = DhcpConfig::default();
    dhcp.hostname = String::try_from(config::HOSTNAME).ok();
    let sta_cfg = embassy_net::Config::dhcpv4(dhcp);
    let (ap, ap_runner) =
        embassy_net::new(Interface::access_point(), ap_cfg, AP_RESOURCES.init(StackResources::new()), seed);
    let (sta, sta_runner) = embassy_net::new(
        Interface::station(),
        sta_cfg,
        STA_RESOURCES.init(StackResources::new()),
        seed.rotate_left(17),
    );
    Ok(Net { controller, ap, sta, ap_runner, sta_runner })
}
