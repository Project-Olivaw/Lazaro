//! Fall / get-up counters (shown in the app's stats screen, reset with `stats_reset`).

/// Counters since boot or the last reset.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Stats {
    /// Falls detected.
    pub falls: u32,
    /// Successful get-ups.
    pub getups: u32,
    /// Failed get-up attempts.
    pub fails: u32,
    /// Last get-up time (ms).
    pub last_ms: u32,
    /// Best get-up time (ms).
    pub best_ms: u32,
}

impl Stats {
    /// Record a successful get-up that took `ms`.
    pub fn stood_up(&mut self, ms: u32) {
        self.getups += 1;
        self.last_ms = ms;
        if self.best_ms == 0 || ms < self.best_ms {
            self.best_ms = ms;
        }
    }
}
