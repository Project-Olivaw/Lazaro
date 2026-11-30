//! Outgoing lines: hello, state, sample, events.

use core::fmt::{self, Write};

use lazaro_policy::catalog;
use lazaro_proto::encode;
use lazaro_proto::{SkillInfo, StateMsg};

use crate::core::Core;
use crate::events::Event;

impl Core {
    /// `hello` (send once per connection).
    ///
    /// # Errors
    ///
    /// If `w` overflows.
    pub fn write_hello(&self, w: &mut impl Write) -> fmt::Result {
        let skills = catalog::entries().iter().map(|e| SkillInfo {
            id: e.id,
            name: e.name,
            title: catalog::SKILL_TITLES
                .get(e.id as usize)
                .copied()
                .unwrap_or(e.name),
            catalog: e.catalog,
        });
        encode::hello(
            w,
            self.boot.fw,
            self.boot.board,
            self.boot.imu.unwrap_or("none"),
            skills,
        )
    }

    /// The current `state` message.
    #[must_use]
    pub fn state_msg(&self) -> StateMsg {
        let s = self.stats;
        StateMsg {
            ms: self.now,
            mode: self.state.mode(),
            skill: self.state.skill().map_or("", catalog::name_of),
            auto: self.settings.auto_getup,
            pitch_cdeg: self.sense.pitch_cdeg(),
            acc: self.sense.acc,
            gyr: self.sense.gyr,
            tgt: self.targets,
            falls: s.falls,
            getups: s.getups,
            fails: s.fails,
            last_ms: s.last_ms,
            best_ms: s.best_ms,
            fault: self.fault,
            infer_us: self.infer_us,
            rssi: self.rssi,
            reset: self.boot.reset,
        }
    }

    /// `state`.
    ///
    /// # Errors
    ///
    /// If `w` overflows.
    pub fn write_state(&self, w: &mut impl Write) -> fmt::Result {
        encode::state(w, &self.state_msg())
    }

    /// `sample` (the latest observation frame).
    ///
    /// # Errors
    ///
    /// If `w` overflows.
    pub fn write_sample(&self, w: &mut impl Write) -> fmt::Result {
        encode::sample(w, self.now, &self.frame, self.targets, self.state.mode())
    }
}

/// `event`.
///
/// # Errors
///
/// If `w` overflows.
pub fn write_event(w: &mut impl Write, e: &Event) -> fmt::Result {
    encode::event(w, e.ms, e.kind, e.a)
}
