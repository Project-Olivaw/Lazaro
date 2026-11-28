//! Side effects the core asks for: persist settings / Wi-Fi credentials, join a network, reboot
//! into the bootloader. Also the USB 1200-baud touch. Flash writes stall the CPU for a page erase
//! (tens of ms), so they only happen on explicit requests, never in the control loop.

use embassy_futures::select::{Either3, select3};
use embassy_time::{Duration, Timer};
use heapless::String;
use lazaro_board::Storage;
use lazaro_board::system;
use lazaro_core::settings::SETTINGS_LEN;
use lazaro_core::{Effect, Settings};

use crate::config;
use crate::shared::{EFFECTS_KICK, SYSTEM, SharedCore, SystemCmd, WIFI_CMD, WifiCmd, WifiCreds, with_core};

/// What was persisted.
pub struct Loaded {
    /// Settings (defaults if none / corrupt).
    pub settings: Settings,
    /// Saved network.
    pub wifi: Option<WifiCreds>,
}

/// Read settings and credentials at boot.
pub async fn load(storage: Option<&mut Storage>) -> Loaded {
    let mut out = Loaded { settings: Settings::default(), wifi: None };
    let Some(s) = storage else { return out };
    let mut buf = [0u8; 128];
    match s.load(config::KEY_SETTINGS, &mut buf).await {
        Ok(Some(b)) => match Settings::from_bytes(b) {
            Some(v) => out.settings = v,
            None => log::warn!("storage: settings blob invalid, using defaults"),
        },
        Ok(None) => log::info!("storage: no settings yet (defaults)"),
        Err(e) => log::warn!("storage: settings unreadable ({e})"),
    }
    if let Ok(Some(b)) = s.load(config::KEY_WIFI, &mut buf).await {
        out.wifi = decode_creds(b);
    }
    out
}

fn decode_creds(b: &[u8]) -> Option<WifiCreds> {
    let n = usize::from(*b.first()?);
    let ssid = core::str::from_utf8(b.get(1..1 + n)?).ok()?;
    let m = usize::from(*b.get(1 + n)?);
    let pass = core::str::from_utf8(b.get(2 + n..2 + n + m)?).ok()?;
    Some(WifiCreds { ssid: String::try_from(ssid).ok()?, pass: String::try_from(pass).ok()? })
}

fn encode_creds(c: &WifiCreds, out: &mut [u8; 100]) -> usize {
    let (s, p) = (c.ssid.as_bytes(), c.pass.as_bytes());
    out[0] = s.len() as u8;
    out[1..=s.len()].copy_from_slice(s);
    out[1 + s.len()] = p.len() as u8;
    out[2 + s.len()..2 + s.len() + p.len()].copy_from_slice(p);
    2 + s.len() + p.len()
}

/// Drain effects forever.
#[embassy_executor::task]
pub async fn run(core: &'static SharedCore, mut storage: Option<Storage>) {
    loop {
        let wait = select3(
            EFFECTS_KICK.wait(),
            SYSTEM.wait(),
            Timer::after(Duration::from_millis(config::EFFECTS_POLL_MS)),
        )
        .await;
        if let Either3::Second(SystemCmd::EnterBootloader) = wait {
            reboot_to_bootloader().await;
        }
        while let Some(effect) = with_core(core, lazaro_core::Core::take_effect) {
            match effect {
                Effect::SaveSettings(s) => save(storage.as_mut(), config::KEY_SETTINGS, &s.to_bytes()).await,
                Effect::WifiConnect { ssid, pass } => {
                    let creds = WifiCreds { ssid, pass };
                    let mut buf = [0u8; 100];
                    let n = encode_creds(&creds, &mut buf);
                    save(storage.as_mut(), config::KEY_WIFI, &buf[..n]).await;
                    let _ = WIFI_CMD.try_send(WifiCmd::Connect(creds));
                }
                Effect::Bootloader => reboot_to_bootloader().await,
            }
        }
    }
}

async fn save(storage: Option<&mut Storage>, key: u8, value: &[u8]) {
    const _: () = assert!(SETTINGS_LEN < 120);
    let Some(s) = storage else {
        log::warn!("storage: unavailable, not saved");
        return;
    };
    let mut scratch = [0u8; 160];
    match s.store(key, value, &mut scratch).await {
        Ok(()) => log::info!("storage: key {key} saved ({} bytes)", value.len()),
        Err(e) => log::warn!("storage: save failed ({e})"),
    }
}

async fn reboot_to_bootloader() -> ! {
    log::info!("rebooting into the ROM USB downloader");
    Timer::after(Duration::from_millis(config::REBOOT_DELAY_MS)).await;
    system::reboot_to_rom_download()
}
