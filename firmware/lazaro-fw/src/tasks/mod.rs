//! One file per Embassy task. Tasks own their hardware and talk to each other only through
//! `crate::shared` (the core lock, `EVENT_LOG`, `WIFI_CMD`, `SYSTEM`, `CONSOLE_OUT`).

pub mod captive_dns;
pub mod control;
pub mod dhcp_server;
pub mod effects;
pub mod http;
pub mod led;
pub mod mdns;
pub mod net_stack;
pub mod usb;
pub mod wifi;
mod ws_session;
