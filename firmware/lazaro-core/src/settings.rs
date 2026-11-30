//! Persisted settings: a fixed little-endian layout with a magic, a version and a checksum, so the
//! device can store the bytes as-is and a corrupt or old blob simply falls back to defaults.

use lazaro_params::MOUNT_Q14;

/// Serialised length.
pub const SETTINGS_LEN: usize = 4 + 1 + 4 + 36 + 1 + 1 + 4;
const MAGIC: [u8; 4] = *b"LZR1";
const VERSION: u8 = 1;

/// What survives a reboot.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Settings {
    /// Pulse trims (µs) per joint.
    pub trims_us: [i16; 2],
    /// Sensor → base rotation, Q14 (after `calib level`).
    pub mount_q14: [[i32; 3]; 3],
    /// Auto get-up enabled.
    pub auto_getup: bool,
    /// `calib level` has been run.
    pub leveled: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            trims_us: [0, 0],
            mount_q14: MOUNT_Q14,
            auto_getup: true,
            leveled: false,
        }
    }
}

fn checksum(b: &[u8]) -> u32 {
    // FNV-1a.
    b.iter().fold(0x811c_9dc5u32, |h, x| {
        (h ^ u32::from(*x)).wrapping_mul(0x0100_0193)
    })
}

impl Settings {
    /// Serialise.
    #[must_use]
    pub fn to_bytes(&self) -> [u8; SETTINGS_LEN] {
        let mut b = [0u8; SETTINGS_LEN];
        b[0..4].copy_from_slice(&MAGIC);
        b[4] = VERSION;
        b[5..7].copy_from_slice(&self.trims_us[0].to_le_bytes());
        b[7..9].copy_from_slice(&self.trims_us[1].to_le_bytes());
        let mut o = 9;
        for row in &self.mount_q14 {
            for v in row {
                b[o..o + 4].copy_from_slice(&v.to_le_bytes());
                o += 4;
            }
        }
        b[o] = u8::from(self.auto_getup);
        b[o + 1] = u8::from(self.leveled);
        let sum = checksum(&b[..o + 2]);
        b[o + 2..o + 6].copy_from_slice(&sum.to_le_bytes());
        b
    }

    /// Deserialise; `None` if the blob is foreign, old or corrupt.
    #[must_use]
    pub fn from_bytes(b: &[u8]) -> Option<Self> {
        if b.len() != SETTINGS_LEN || b[0..4] != MAGIC || b[4] != VERSION {
            return None;
        }
        let end = SETTINGS_LEN - 4;
        let sum = u32::from_le_bytes([b[end], b[end + 1], b[end + 2], b[end + 3]]);
        if sum != checksum(&b[..end]) {
            return None;
        }
        let i16_at = |o: usize| i16::from_le_bytes([b[o], b[o + 1]]);
        let i32_at = |o: usize| i32::from_le_bytes([b[o], b[o + 1], b[o + 2], b[o + 3]]);
        let mut mount = [[0i32; 3]; 3];
        let mut o = 9;
        for row in &mut mount {
            for v in row.iter_mut() {
                *v = i32_at(o);
                o += 4;
            }
        }
        Some(Self {
            trims_us: [i16_at(5), i16_at(7)],
            mount_q14: mount,
            auto_getup: b[o] != 0,
            leveled: b[o + 1] != 0,
        })
    }
}
