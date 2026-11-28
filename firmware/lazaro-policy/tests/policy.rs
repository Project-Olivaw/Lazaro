//! fixtures/policy_<skill>.json — every exported network must reproduce the Python integer
//! reference exactly, and stay within 0.01 of the float network it was quantised from.
#![allow(clippy::pedantic, missing_docs, clippy::unwrap_used)]

mod common;

use lazaro_policy::catalog;
use lazaro_policy::mlp::tanh_q12;

#[test]
fn tanh_lut_is_accurate() {
    for z in (-20_000..20_000).step_by(3) {
        let want = (f64::from(z) / 4096.0).tanh();
        let got = f64::from(tanh_q12(z)) / 4096.0;
        assert!((want - got).abs() < 1e-3, "z={z} want {want} got {got}");
    }
    assert_eq!(tanh_q12(0), 0);
    assert_eq!(tanh_q12(-5000), -tanh_q12(5000));
}

#[test]
fn exported_policies_match_python_bit_exact() {
    for e in catalog::entries() {
        e.policy.validate().unwrap();
        let fx = common::fixture(&format!("policy_{}.json", e.name));
        let cases = fx["cases"].as_array().unwrap();
        assert!(!cases.is_empty());
        for c in cases {
            let x: Vec<i16> = c["obs_q12"].as_array().unwrap().iter().map(|v| v.as_i64().unwrap() as i16).collect();
            let got = e.policy.forward(&x).unwrap();
            assert_eq!(got, common::ints::<2>(&c["action_q12"]), "{} {c}", e.name);
            let fl = c["float_action"].as_array().unwrap();
            for k in 0..2 {
                let f = fl[k].as_f64().unwrap();
                assert!((f64::from(got[k]) / 4096.0 - f).abs() <= 0.01, "{}: quantisation error", e.name);
            }
        }
    }
}

#[test]
fn skill_table_matches_the_simulator() {
    let fx = common::fixture("skills.json");
    for (i, s) in fx.as_array().unwrap().iter().enumerate() {
        assert_eq!(s["id"].as_u64().unwrap() as usize, i);
        assert_eq!(catalog::SKILL_NAMES[i], s["name"].as_str().unwrap());
        assert_eq!(catalog::SKILL_TITLES[i], s["title"].as_str().unwrap());
        assert_eq!(catalog::id_of(s["name"].as_str().unwrap()), Some(i as u8));
    }
    assert_eq!(fx.as_array().unwrap().len(), catalog::SKILL_NAMES.len());
}
