//! A tiny driver for the core: fake IMU postures, ticks, commands.
#![allow(clippy::pedantic, dead_code, missing_docs, clippy::unwrap_used)]

use lazaro_core::{BootInfo, Core, ServoOut, Settings};
use lazaro_policy::runner::ImuRaw;
use lazaro_proto::ResetReason;

pub const UPRIGHT: ImuRaw = ImuRaw {
    accel: [0, 0, 8192],
    gyro: [0, 0, 0],
};
/// Lying after a fall towards +x (what the simulator reads at pitch ≈ +98°).
pub const FALLEN: ImuRaw = ImuRaw {
    accel: [-8103, 0, -1202],
    gyro: [0, 0, 0],
};

pub struct Bot {
    pub core: Core,
    pub now: u32,
    pub last: ServoOut,
}

impl Bot {
    pub fn boot(settings: Settings) -> Self {
        let core = Core::new(
            settings,
            BootInfo {
                reset: ResetReason::PowerOn,
                imu: Some("MPU6500"),
                fw: "test",
                board: "host",
            },
        );
        Self {
            core,
            now: 0,
            last: ServoOut::LIMP,
        }
    }

    pub fn boot_ready() -> Self {
        let mut b = Self::boot(Settings::default());
        b.run(UPRIGHT, 2100);
        b
    }

    pub fn tick(&mut self, imu: Option<ImuRaw>) -> ServoOut {
        self.now += 20;
        self.last = self.core.tick(self.now, imu);
        self.last
    }

    pub fn run(&mut self, imu: ImuRaw, ms: u32) {
        for _ in 0..ms / 20 {
            self.tick(Some(imu));
        }
    }

    pub fn send(&mut self, line: &str) -> String {
        let mut out = String::new();
        self.core
            .handle_line(self.now, line.as_bytes(), &mut out)
            .unwrap();
        out
    }

    pub fn cmd(&mut self, seq: u32, op_and_args: &str) -> String {
        self.send(&format!("{{\"t\":\"cmd\",\"seq\":{seq},\"op\":{op_and_args}}}"))
    }

    pub fn mode(&self) -> &'static str {
        self.core.mode().as_str()
    }

    pub fn events(&mut self) -> Vec<(String, i32)> {
        let mut v = Vec::new();
        while let Some(e) = self.core.pop_event() {
            v.push((e.kind.as_str().to_owned(), e.a));
        }
        v
    }

    pub fn wake(&mut self) {
        assert_eq!(
            self.cmd(90, "\"wake\""),
            r#"{"t":"ack","seq":90,"ok":true,"err":""}"#
        );
        self.run(UPRIGHT, 1000);
        assert_eq!(self.mode(), "idle");
    }
}
