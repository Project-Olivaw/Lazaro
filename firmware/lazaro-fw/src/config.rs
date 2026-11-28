//! Every tunable of the device shell. Behaviour lives in `lazaro-core`; these are only rates,
//! sizes, addresses and timeouts of the plumbing.

// ---- Control ------------------------------------------------------------------------------------

/// `Core::tick` period (= the servo frame and the policy rate).
pub const CONTROL_PERIOD_MS: u64 = lazaro_params::TICK_MS as u64;
/// USB `state` line period while a host listens.
pub const USB_STATE_PERIOD_MS: u32 = 200;

// ---- Wi-Fi --------------------------------------------------------------------------------------

/// soft-AP SSID prefix; the last two MAC bytes are appended (`Lazaro-1a2b`).
pub const AP_SSID_PREFIX: &str = "Lazaro-";
/// soft-AP password (WPA2 needs ≥ 8 characters). "¡Levántate!" — change it in your fork.
pub const AP_PASSWORD: &str = "levantate";
/// soft-AP address (also gateway, DHCP server and captive DNS answer).
pub const AP_IP: [u8; 4] = [192, 168, 4, 1];
/// soft-AP prefix length.
pub const AP_PREFIX: u8 = 24;
/// soft-AP channel.
pub const AP_CHANNEL: u8 = 1;
/// Max simultaneous soft-AP clients.
pub const AP_MAX_CLIENTS: u16 = 4;
/// DHCP pool on the AP: .2 – .20.
pub const DHCP_POOL: (u8, u8) = (2, 20);
/// DHCP lease time.
pub const DHCP_LEASE_SECS: u32 = 7200;
/// Station: give up on one association attempt after this long.
pub const STA_CONNECT_TIMEOUT_MS: u64 = 15_000;
/// Station: give up waiting for a DHCP lease after association.
pub const STA_DHCP_TIMEOUT_MS: u64 = 15_000;
/// Station reconnect backoff: first delay, doubling up to the max.
pub const STA_BACKOFF_MIN_MS: u64 = 2_000;
/// Upper bound of the reconnect backoff.
pub const STA_BACKOFF_MAX_MS: u64 = 60_000;
/// RSSI refresh while connected.
pub const RSSI_PERIOD_MS: u64 = 5_000;
/// mDNS / DHCP hostname (`lazaro.local`).
pub const HOSTNAME: &str = "lazaro";
/// mDNS record TTL.
pub const MDNS_TTL_SECS: u32 = 120;
/// Captive DNS answer TTL.
pub const CAPTIVE_DNS_TTL_SECS: u64 = 60;

// ---- HTTP / WebSocket ---------------------------------------------------------------------------

/// HTTP port.
pub const HTTP_PORT: u16 = 80;
/// Concurrent HTTP connections on the AP stack (a WebSocket client keeps one busy).
pub const HTTP_WORKERS_AP: usize = 2;
/// Concurrent HTTP connections on the station stack.
pub const HTTP_WORKERS_STA: usize = 2;
/// Total worker tasks.
pub const HTTP_WORKERS: usize = HTTP_WORKERS_AP + HTTP_WORKERS_STA;
/// TCP receive buffer per connection.
pub const TCP_RX_BYTES: usize = 1024;
/// TCP transmit buffer per connection.
pub const TCP_TX_BYTES: usize = 2048;
/// Idle/stalled connection timeout.
pub const HTTP_IDLE_TIMEOUT_MS: u64 = 10_000;
/// Wait this long for the peer's FIN after our close before aborting.
pub const HTTP_LINGER_MS: u64 = 500;
/// WebSocket state push period (20 Hz).
pub const WS_STATE_PERIOD_MS: u64 = 50;
/// Largest outgoing JSON line.
pub const WS_JSON_BYTES: usize = 1024;
/// TCP keep-alive on WebSocket connections.
pub const WS_KEEPALIVE_MS: u64 = 5_000;

// ---- USB console --------------------------------------------------------------------------------

/// Espressif's USB VID.
pub const USB_VID: u16 = 0x303A;
/// PID 0x3001: the CDC-ACM example PID (fine for personal use; request your own to distribute).
pub const USB_PID: u16 = 0x3001;
/// USB manufacturer string.
pub const USB_MANUFACTURER: &str = "Project Olivaw";
/// USB product string (the Mac tools find the port by it).
pub const USB_PRODUCT: &str = "Lazaro Robot";
/// The "1200-baud touch": host sets this rate then drops DTR → reboot to ROM download mode.
pub const USB_TOUCH_BAUD: u32 = 1200;
/// Longest console line.
pub const CLI_LINE_MAX: usize = 255;
/// Bytes buffered towards the host (logs + replies + telemetry lines).
pub const CONSOLE_OUT_BYTES: usize = 4096;

// ---- Effects / storage --------------------------------------------------------------------------

/// How often the effects task drains `Core::take_effect`.
pub const EFFECTS_POLL_MS: u64 = 25;
/// Let replies reach the host before a reboot.
pub const REBOOT_DELAY_MS: u64 = 150;
/// Storage key: `lazaro_core::Settings` bytes.
pub const KEY_SETTINGS: u8 = 1;
/// Storage key: Wi-Fi credentials (`[len, ssid…, len, pass…]`).
pub const KEY_WIFI: u8 = 2;

// ---- Logging ------------------------------------------------------------------------------------

/// Log level for the console (`# ` lines).
pub const LOG_LEVEL: log::LevelFilter = log::LevelFilter::Info;
/// Heap line in the log every this many seconds.
pub const HEAP_LOG_EVERY_S: u64 = 60;
