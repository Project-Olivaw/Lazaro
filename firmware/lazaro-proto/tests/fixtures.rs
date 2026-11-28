//! fixtures/proto_*.json — the same files the Python tools and the app assert.
#![allow(clippy::pedantic, missing_docs, clippy::unwrap_used, clippy::too_many_lines)]

use lazaro_proto::encode::{self, SliceWriter};
use lazaro_proto::{Calib, ClientMsg, Command, ErrCode, EventKind, Fault, Mode, ParseError, ResetReason, SkillInfo, StateMsg, parse};
use serde_json::Value;

fn fixture(name: &str) -> Value {
    let p = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../fixtures").join(name);
    serde_json::from_str(&std::fs::read_to_string(p).unwrap()).unwrap()
}

fn i(v: &Value) -> i32 {
    v.as_i64().unwrap() as i32
}

#[test]
fn client_messages_decode_like_python() {
    let fx = fixture("proto_client.json");
    for case in fx.as_array().unwrap() {
        let json = case["json"].as_str().unwrap();
        let f = &case["fields"];
        let got = parse(json.as_bytes());
        match f["t"].as_str().unwrap() {
            "ping" => assert_eq!(got, Ok(ClientMsg::Ping)),
            "act" => {
                let a = f["a"].as_array().unwrap();
                let c = f["c"].as_array().unwrap();
                assert_eq!(
                    got,
                    Ok(ClientMsg::Act { a: [i(&a[0]), i(&a[1])], c: [i(&c[0]) as i16, i(&c[1]) as i16, i(&c[2]) as i16] })
                );
            }
            "cmd" => check_cmd(json, f, got),
            other => panic!("unexpected t {other}"),
        }
    }
}

fn check_cmd(json: &str, f: &Value, got: Result<ClientMsg, ParseError>) {
    let seq = f["seq"].as_u64().unwrap() as u32;
    let op = f["op"].as_str().unwrap();
    let expect = match op {
        "skill" => Command::Skill {
            name: f["skill"].as_str().unwrap().try_into().unwrap(),
            a: f.get("a").map_or(0, i),
            b: f.get("b").map_or(0, i),
        },
        "stop" => Command::Stop,
        "limp" => Command::Limp,
        "wake" => Command::Wake,
        "auto" => Command::Auto(f["on"].as_bool().unwrap()),
        "input" => Command::Input(i(&f["a"])),
        "pose" => Command::Pose([i(&f["a"]), i(&f["b"])]),
        "calib" => Command::Calib(match f["what"].as_str().unwrap() {
            "level" => Calib::Level,
            "trim" => Calib::Trim { joint: f["j"].as_u64().unwrap() as u8, us: i(&f["a"]) },
            w => panic!("{w}"),
        }),
        "wifi" => Command::Wifi {
            ssid: f["ssid"].as_str().unwrap().try_into().unwrap(),
            pass: f["pass"].as_str().unwrap().try_into().unwrap(),
        },
        "stats_reset" => Command::StatsReset,
        "stream" => Command::Stream(f["on"].as_bool().unwrap()),
        "hil" => Command::Hil(f["on"].as_bool().unwrap()),
        _ => {
            assert_eq!(got, Err(ParseError::UnknownOp { seq }), "{json}");
            return;
        }
    };
    assert_eq!(got, Ok(ClientMsg::Cmd { seq, cmd: expect }), "{json}");
}

#[test]
fn garbage_is_rejected_without_panicking() {
    for bad in [&b""[..], b"{", b"[]", b"{\"t\":\"nope\"}", b"{\"t\":\"cmd\"}", b"\xff\xfe", b"{\"t\":\"cmd\",\"seq\":3,\"op\":\"auto\"}"] {
        assert!(parse(bad).is_err(), "{bad:?}");
    }
    assert_eq!(parse(br#"{"t":"cmd","seq":3,"op":"auto"}"#), Err(ParseError::BadArg { seq: 3 }));
}

fn mode(s: &str) -> Mode {
    [Mode::Limp, Mode::Waking, Mode::Idle, Mode::Skill, Mode::Fallen, Mode::GettingUp, Mode::Hil, Mode::Calibrating, Mode::Fault]
        .into_iter()
        .find(|m| m.as_str() == s)
        .unwrap()
}

fn leak(s: &str) -> &'static str {
    Box::leak(s.to_owned().into_boxed_str())
}

#[test]
fn server_messages_encode_byte_for_byte() {
    let fx = fixture("proto_server.json");
    for case in fx.as_array().unwrap() {
        let want = case["json"].as_str().unwrap();
        let f = &case["fields"];
        let mut buf = [0u8; 1024];
        let mut w = SliceWriter::new(&mut buf);
        match f["t"].as_str().unwrap() {
            "hello" => {
                let skills: Vec<SkillInfo> = f["skills"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .map(|s| SkillInfo {
                        id: s["id"].as_u64().unwrap() as u8,
                        name: leak(s["name"].as_str().unwrap()),
                        title: leak(s["title"].as_str().unwrap()),
                        catalog: s["catalog"].as_bool().unwrap(),
                    })
                    .collect();
                encode::hello(&mut w, f["fw"].as_str().unwrap(), f["board"].as_str().unwrap(), f["imu"].as_str().unwrap(), skills.into_iter())
                    .unwrap();
            }
            "state" => {
                let a3 = |k: &str| {
                    let v = f[k].as_array().unwrap();
                    [i(&v[0]), i(&v[1]), i(&v[2])]
                };
                let t = f["tgt"].as_array().unwrap();
                let fault = [Fault::None, Fault::Imu, Fault::GetupFailed, Fault::Brownout, Fault::Link]
                    .into_iter()
                    .find(|x| x.as_str() == f["fault"].as_str().unwrap())
                    .unwrap();
                let reset = [ResetReason::PowerOn, ResetReason::Brownout, ResetReason::Watchdog, ResetReason::Software, ResetReason::Other]
                    .into_iter()
                    .find(|x| x.as_str() == f["reset"].as_str().unwrap())
                    .unwrap();
                let s = StateMsg {
                    ms: f["ms"].as_u64().unwrap() as u32,
                    mode: mode(f["mode"].as_str().unwrap()),
                    skill: leak(f["skill"].as_str().unwrap()),
                    auto: f["auto"].as_bool().unwrap(),
                    pitch_cdeg: i(&f["pitch_cdeg"]),
                    acc: a3("acc"),
                    gyr: a3("gyr"),
                    tgt: [i(&t[0]), i(&t[1])],
                    falls: i(&f["falls"]) as u32,
                    getups: i(&f["getups"]) as u32,
                    fails: i(&f["fails"]) as u32,
                    last_ms: i(&f["last_ms"]) as u32,
                    best_ms: i(&f["best_ms"]) as u32,
                    fault,
                    infer_us: i(&f["infer_us"]) as u32,
                    rssi: i(&f["rssi"]),
                    reset,
                };
                encode::state(&mut w, &s).unwrap();
            }
            "ack" => {
                let err = [ErrCode::None, ErrCode::UnknownOp, ErrCode::BadSkill, ErrCode::BadArg, ErrCode::Busy, ErrCode::Fault, ErrCode::Unavailable]
                    .into_iter()
                    .find(|e| e.as_str() == f["err"].as_str().unwrap())
                    .unwrap();
                encode::ack(&mut w, f["seq"].as_u64().unwrap() as u32, err).unwrap();
            }
            "event" => {
                let kind = [EventKind::Boot, EventKind::Fell, EventKind::StoodUp, EventKind::GetupFailed, EventKind::SkillDone, EventKind::Fault, EventKind::Calibrated]
                    .into_iter()
                    .find(|k| k.as_str() == f["kind"].as_str().unwrap())
                    .unwrap();
                encode::event(&mut w, f["ms"].as_u64().unwrap() as u32, kind, i(&f["a"])).unwrap();
            }
            "sample" => {
                let fr: Vec<i16> = f["f"].as_array().unwrap().iter().map(|v| i(v) as i16).collect();
                let t = f["tgt"].as_array().unwrap();
                encode::sample(&mut w, f["ms"].as_u64().unwrap() as u32, &fr, [i(&t[0]), i(&t[1])], mode(f["mode"].as_str().unwrap()))
                    .unwrap();
            }
            "pong" => encode::pong(&mut w, f["ms"].as_u64().unwrap() as u32).unwrap(),
            other => panic!("{other}"),
        }
        assert_eq!(core::str::from_utf8(w.as_bytes()).unwrap(), want);
    }
}

#[test]
fn slice_writer_reports_overflow() {
    let mut buf = [0u8; 8];
    let mut w = SliceWriter::new(&mut buf);
    assert!(encode::pong(&mut w, 123_456).is_err());
}
