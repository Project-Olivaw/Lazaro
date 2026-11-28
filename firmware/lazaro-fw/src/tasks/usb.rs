//! The USB console on the S2's native USB (embassy-usb CDC-ACM).
//!
//! * Lines starting with `{` are protocol v1 (docs/protocol.md) — what the Mac tools send.
//! * Other lines are the human console (`help`), translated to protocol lines by `lazaro_core::cli`.
//! * Everything in `CONSOLE_OUT` — logs (`# …`), replies, telemetry — streams out.
//! * **1200-baud touch:** host sets 1200 baud and drops DTR → reset into the ROM downloader.
//!
//! Adapted from sesame-fw's `usb_cli`.

use core::fmt::Write as _;

use embassy_futures::join::join3;
use embassy_futures::select::{Either, select};
use embassy_usb::class::cdc_acm::{CdcAcmClass, ControlChanged, Receiver, Sender, State};
use embassy_usb::{Builder, Config};
use heapless::{String, Vec};
use lazaro_board::usb::{UsbDriver, UsbPins};
use lazaro_core::cli::{CliLine, HELP, translate};
use static_cell::StaticCell;

use crate::config;
use crate::shared::{CONSOLE_OUT, EFFECTS_KICK, SYSTEM, SharedCore, SystemCmd, console_line, now_ms, with_core};

const PACKET: usize = 64;

static EP_OUT_BUF: StaticCell<[u8; 1024]> = StaticCell::new();
static CONFIG_DESC: StaticCell<[u8; 256]> = StaticCell::new();
static BOS_DESC: StaticCell<[u8; 256]> = StaticCell::new();
static CONTROL_BUF: StaticCell<[u8; 64]> = StaticCell::new();
static CDC_STATE: StaticCell<State<'static>> = StaticCell::new();
static SERIAL: StaticCell<String<16>> = StaticCell::new();

/// Run the USB device, the line reader and the output pump.
#[embassy_executor::task]
pub async fn run(core: &'static SharedCore, pins: UsbPins, mac_suffix: [u8; 3]) {
    let serial = SERIAL.init(String::new());
    let _ = write!(serial, "lazaro-{:02x}{:02x}{:02x}", mac_suffix[0], mac_suffix[1], mac_suffix[2]);
    let driver = pins.into_driver(EP_OUT_BUF.init([0; 1024]));
    let mut cfg = Config::new(config::USB_VID, config::USB_PID);
    cfg.manufacturer = Some(config::USB_MANUFACTURER);
    cfg.product = Some(config::USB_PRODUCT);
    cfg.serial_number = Some(serial.as_str());
    cfg.max_power = 100;
    cfg.max_packet_size_0 = 64;
    let mut builder =
        Builder::new(driver, cfg, CONFIG_DESC.init([0; 256]), BOS_DESC.init([0; 256]), &mut [], CONTROL_BUF.init([0; 64]));
    let class = CdcAcmClass::new(&mut builder, CDC_STATE.init(State::new()), 64);
    let mut usb = builder.build();
    let (mut tx, mut rx, control) = class.split_with_control();
    log::info!("usb: CDC-ACM {:04x}:{:04x} '{}'", config::USB_VID, config::USB_PID, config::USB_PRODUCT);
    join3(usb.run(), reader(core, &mut rx, &control), pump(&mut tx)).await;
}

async fn reader(core: &SharedCore, rx: &mut Receiver<'static, UsbDriver>, control: &ControlChanged<'static>) {
    let mut line: Vec<u8, { config::CLI_LINE_MAX }> = Vec::new();
    let mut too_long = false;
    let mut packet = [0u8; PACKET];
    loop {
        rx.wait_connection().await;
        with_core(core, |c| console_line(|w| c.write_hello(w)));
        loop {
            match select(rx.read_packet(&mut packet), control.control_changed()).await {
                Either::First(Ok(n)) => {
                    for &b in &packet[..n] {
                        if b == b'\n' || b == b'\r' {
                            if too_long {
                                console_line(|w| w.write_str("# ERR line too long"));
                            } else if !line.is_empty() {
                                execute(core, &line);
                            }
                            line.clear();
                            too_long = false;
                        } else if line.push(b).is_err() {
                            too_long = true;
                        }
                    }
                }
                Either::First(Err(_)) => break,
                Either::Second(()) => {
                    if rx.line_coding().data_rate() == config::USB_TOUCH_BAUD && !control.dtr() {
                        log::info!("usb: 1200-baud touch, entering ROM download mode");
                        SYSTEM.signal(SystemCmd::EnterBootloader);
                    }
                }
            }
        }
    }
}

/// One console line: protocol JSON, or a human command translated to it.
fn execute(core: &SharedCore, line: &[u8]) {
    let Ok(text) = core::str::from_utf8(line) else {
        console_line(|w| w.write_str("# ERR invalid UTF-8"));
        return;
    };
    let text = text.trim();
    let mut json: String<{ config::CLI_LINE_MAX + 64 }> = String::new();
    let proto: &str = if text.starts_with('{') {
        text
    } else {
        match translate(text, &mut json) {
            Ok(CliLine::Json) => json.as_str(),
            Ok(CliLine::Help) => {
                for l in HELP.lines() {
                    console_line(|w| write!(w, "# {l}"));
                }
                return;
            }
            Ok(CliLine::Status) => {
                with_core(core, |c| console_line(|w| c.write_state(w)));
                return;
            }
            _ => {
                console_line(|w| write!(w, "# ERR unknown command '{text}' (try help)"));
                return;
            }
        }
    };
    let now = now_ms();
    with_core(core, |c| {
        console_line(|w| match c.handle_line(now, proto.as_bytes(), w) {
            Ok(true) => Ok(()),
            _ => Err(core::fmt::Error),
        });
    });
    EFFECTS_KICK.signal(());
}

async fn pump(tx: &mut Sender<'static, UsbDriver>) {
    let mut buf = [0u8; PACKET];
    loop {
        tx.wait_connection().await;
        loop {
            let n = CONSOLE_OUT.read(&mut buf).await;
            if tx.write_packet(&buf[..n]).await.is_err() {
                break;
            }
            if n == PACKET && CONSOLE_OUT.is_empty() && tx.write_packet(&[]).await.is_err() {
                break;
            }
        }
    }
}
