//! # lazaro-fw — Lázaro firmware (Lolin S2 Mini / ESP32-S2)
//!
//! A thin shell around [`lazaro_core::Core`]: `main` brings up the board, the scheduler, the
//! flash settings, the IMU and the radio, builds the core, and spawns one task per concern
//! (`tasks/`). Every decision — modes, fall detection, auto get-up, the policies, the protocol —
//! lives in the host-tested core; the plumbing numbers live in `config.rs`.

#![no_std]
#![no_main]

extern crate alloc;

mod config;
mod heap;
mod logger;
mod net;
mod shared;
mod tasks;

use core::cell::RefCell;

use embassy_executor::{SpawnError, SpawnToken, Spawner};
use embassy_sync::blocking_mutex::Mutex;
use embassy_time::{Duration, Timer};
use esp_backtrace as _;
use esp_hal::clock::CpuClock;
use esp_hal::rng::Rng;
use esp_hal::timer::timg::TimerGroup;
use lazaro_board::system::{self, Reset};
use lazaro_board::{BOARD_NAME, Board, Storage};
use lazaro_core::{BootInfo, Core};
use lazaro_imu::{Config as ImuConfig, Mpu6x};
use lazaro_proto::ResetReason;
use static_cell::StaticCell;

use crate::shared::SharedCore;
use crate::tasks::http::Iface;
use crate::tasks::mdns::Side;

esp_bootloader_esp_idf::esp_app_desc!();

static CORE: StaticCell<SharedCore> = StaticCell::new();

#[esp_rtos::main]
async fn main(spawner: Spawner) -> ! {
    logger::init();
    let reset = system::reset_reason();
    let peripherals = esp_hal::init(esp_hal::Config::default().with_cpu_clock(CpuClock::max()));
    heap::init();
    log::info!("lazaro {} on {BOARD_NAME}, reset: {reset:?}", env!("CARGO_PKG_VERSION"));
    if reset == Reset::Brownout {
        log::warn!("last reset was a BROWN-OUT: the USB port could not feed the servos (docs/12-troubleshooting.md)");
    }

    let board = match Board::init(peripherals) {
        Ok(b) => b,
        Err(e) => {
            log::error!("board init failed: {e}");
            halt().await
        }
    };
    let timg0 = TimerGroup::new(board.radio.timg0);
    esp_rtos::start(timg0.timer0, board.radio.sw_int0);

    let mut storage = Storage::new(board.flash).map_err(|e| log::warn!("storage unavailable ({e})")).ok();
    let loaded = tasks::effects::load(storage.as_mut()).await;

    // The IMU: probe, then configure exactly as the simulator assumes (params.toml).
    let imu = match Mpu6x::probe(lazaro_board::i2c::device(board.i2c), lazaro_params::IMU_I2C_ADDR).await {
        Ok(mut dev) => match dev.init(ImuConfig::ROBOT, &mut embassy_time::Delay).await {
            Ok(()) => {
                log::info!("imu: {} at {:#04x}", dev.chip().name(), lazaro_params::IMU_I2C_ADDR);
                Some(dev)
            }
            Err(e) => {
                log::error!("imu: init failed {e:?}");
                None
            }
        },
        Err((_, e)) => {
            log::error!("imu: not found ({e:?}) — check SDA 33 / SCL 35, 3V3, and NCS→3V3 on a GY-91/GY-6500");
            None
        }
    };

    let mac = esp_hal::efuse::base_mac_address();
    let mac_suffix = match mac.as_bytes() {
        [.., a, b, c] => [*a, *b, *c],
        _ => [0; 3],
    };
    let ap_ssid = net::ap_ssid(mac_suffix);
    let rng = Rng::new();
    let net = net::init(board.radio.wifi, random_u64(rng), &ap_ssid)
        .map_err(|e| log::error!("wifi: radio init failed ({e:?}); USB only"))
        .ok();

    let boot = BootInfo {
        reset: match reset {
            Reset::PowerOn => ResetReason::PowerOn,
            Reset::Brownout => ResetReason::Brownout,
            Reset::Watchdog => ResetReason::Watchdog,
            Reset::Software => ResetReason::Software,
            Reset::Other => ResetReason::Other,
        },
        imu: imu.as_ref().map(|d| d.chip().name()),
        fw: env!("CARGO_PKG_VERSION"),
        board: BOARD_NAME,
    };
    let settings = loaded.settings;
    let core: &'static SharedCore = CORE.init_with(|| Mutex::new(RefCell::new(Core::new(settings, boot))));

    spawn(spawner, "control", tasks::control::run(core, board.servos, imu));
    spawn(spawner, "usb", tasks::usb::run(core, board.usb, mac_suffix));
    spawn(spawner, "effects", tasks::effects::run(core, storage));
    spawn(spawner, "led", tasks::led::run(core, board.led));
    if let Some(net) = net {
        spawn(spawner, "net_ap", tasks::net_stack::run(net.ap_runner));
        spawn(spawner, "net_sta", tasks::net_stack::run(net.sta_runner));
        spawn(spawner, "wifi", tasks::wifi::run(core, net.controller, net.sta, ap_ssid, loaded.wifi));
        spawn(spawner, "dhcp_server", tasks::dhcp_server::run(net.ap));
        spawn(spawner, "captive_dns", tasks::captive_dns::run(net.ap));
        spawn(spawner, "mdns_ap", tasks::mdns::run(net.ap, Side::Ap, mac_suffix));
        spawn(spawner, "mdns_sta", tasks::mdns::run(net.sta, Side::Sta, mac_suffix));
        for _ in 0..config::HTTP_WORKERS_AP {
            spawn(spawner, "http_ap", tasks::http::run(core, net.ap, Iface::Ap));
        }
        for _ in 0..config::HTTP_WORKERS_STA {
            spawn(spawner, "http_sta", tasks::http::run(core, net.sta, Iface::Sta));
        }
    }

    let mut minutes = 0u64;
    loop {
        Timer::after(Duration::from_secs(config::HEAP_LOG_EVERY_S)).await;
        minutes += 1;
        let (free, used) = heap::stats();
        log::info!("heap: {used} used / {free} free after {minutes} min");
    }
}

fn random_u64(rng: Rng) -> u64 {
    (u64::from(rng.random()) << 32) | u64::from(rng.random())
}

/// Spawn a task or say which one could not start.
fn spawn<S>(spawner: Spawner, name: &str, token: Result<SpawnToken<S>, SpawnError>) {
    match token {
        Ok(token) => spawner.spawn(token),
        Err(e) => log::error!("could not spawn task {name}: {e:?}"),
    }
}

/// Park forever after an unrecoverable init error.
async fn halt() -> ! {
    loop {
        Timer::after(Duration::from_secs(60)).await;
    }
}
