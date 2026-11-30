//! Bounded event and effect queues (oldest event dropped when full — events are informational).

use heapless::Deque;
use lazaro_proto::EventKind;

/// Queue depth.
pub const EVENT_DEPTH: usize = 8;

/// A timestamped event.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Event {
    /// When.
    pub ms: u32,
    /// What.
    pub kind: EventKind,
    /// Argument (see `EventKind`).
    pub a: i32,
}

/// The event queue.
#[derive(Debug, Default)]
pub struct Events {
    q: Deque<Event, EVENT_DEPTH>,
}

impl Events {
    /// Push, dropping the oldest when full.
    pub fn push(&mut self, ms: u32, kind: EventKind, a: i32) {
        if self.q.is_full() {
            self.q.pop_front();
        }
        let _ = self.q.push_back(Event { ms, kind, a });
    }

    /// Oldest pending event.
    pub fn pop(&mut self) -> Option<Event> {
        self.q.pop_front()
    }
}

/// Events kept for late readers.
pub const LOG_DEPTH: usize = 16;

/// A broadcast log: every consumer (USB, each WebSocket client) keeps its own cursor, so one
/// event reaches all of them. Ids start at 1 and only grow.
#[derive(Debug)]
pub struct EventLog {
    buf: [Option<(u32, Event)>; LOG_DEPTH],
    next_id: u32,
}

impl Default for EventLog {
    fn default() -> Self {
        Self::new()
    }
}

impl EventLog {
    /// Empty log (usable in a `static`).
    #[must_use]
    pub const fn new() -> Self {
        Self {
            buf: [None; LOG_DEPTH],
            next_id: 1,
        }
    }

    /// Append (overwrites the oldest when full).
    pub fn push(&mut self, e: Event) {
        let id = self.next_id;
        self.buf[id as usize % LOG_DEPTH] = Some((id, e));
        self.next_id = id.wrapping_add(1);
    }

    /// The cursor a new reader starts at (it will only see events pushed after it joined).
    #[must_use]
    pub fn head(&self) -> u32 {
        self.next_id.wrapping_sub(1)
    }

    /// The oldest event newer than `cursor`, with its id (the reader's next cursor).
    #[must_use]
    pub fn after(&self, cursor: u32) -> Option<(u32, Event)> {
        self.buf
            .iter()
            .flatten()
            .filter(|(id, _)| *id > cursor)
            .min_by_key(|(id, _)| *id)
            .copied()
    }
}
