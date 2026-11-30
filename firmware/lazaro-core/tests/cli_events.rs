//! Console translation and the event broadcast log.
#![allow(clippy::pedantic, missing_docs, clippy::unwrap_used)]

use lazaro_core::cli::{CliLine, translate};
use lazaro_core::events::{Event, EventLog, LOG_DEPTH};
use lazaro_proto::{ClientMsg, Command, EventKind, parse};

fn t(line: &str) -> (CliLine, String) {
    let mut s = String::new();
    let k = translate(line, &mut s).unwrap();
    (k, s)
}

#[test]
fn console_lines_become_valid_protocol_commands() {
    for line in [
        "wake",
        "limp",
        "getup",
        "gentle",
        "lie -1",
        "wave 1200 700",
        "lean -300",
        "pose 100 -200",
        "trim 1 -20",
        "level",
        "save",
        "auto off",
        "stream on",
        "hil on",
        "stats reset",
        "wifi Casa pass1",
    ] {
        let (k, json) = t(line);
        assert_eq!(k, CliLine::Json, "{line}");
        let msg = parse(json.as_bytes()).unwrap_or_else(|e| panic!("{line} → {json}: {e:?}"));
        assert!(matches!(msg, ClientMsg::Cmd { seq: 1, .. }), "{line}");
    }
    let (_, j) = t("wave");
    assert!(matches!(
        parse(j.as_bytes()),
        Ok(ClientMsg::Cmd {
            cmd: Command::Skill { a: 0, b: 0, .. },
            ..
        })
    ));
    assert_eq!(t("help").0, CliLine::Help);
    assert_eq!(t("status").0, CliLine::Status);
    assert_eq!(t("dance").0, CliLine::Unknown);
    assert_eq!(t("pose 1").0, CliLine::Unknown);
}

#[test]
fn every_reader_sees_every_event_once() {
    let mut log = EventLog::default();
    let mut a = log.head();
    log.push(Event {
        ms: 1,
        kind: EventKind::Fell,
        a: 1,
    });
    let mut b = log.head();
    log.push(Event {
        ms: 2,
        kind: EventKind::StoodUp,
        a: 900,
    });
    let mut seen_a = vec![];
    while let Some((id, e)) = log.after(a) {
        a = id;
        seen_a.push(e.ms);
    }
    let mut seen_b = vec![];
    while let Some((id, e)) = log.after(b) {
        b = id;
        seen_b.push(e.ms);
    }
    assert_eq!(seen_a, vec![1, 2]);
    assert_eq!(seen_b, vec![2]);
    // A slow reader loses the oldest events but never sees one twice.
    let mut slow = log.head();
    for k in 0..(LOG_DEPTH as u32 + 5) {
        log.push(Event {
            ms: 100 + k,
            kind: EventKind::Boot,
            a: 0,
        });
    }
    let mut n = 0;
    while let Some((id, _)) = log.after(slow) {
        slow = id;
        n += 1;
    }
    assert_eq!(n, LOG_DEPTH);
}
