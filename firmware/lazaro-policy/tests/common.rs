//! Fixture loading shared by the tests.
#![allow(clippy::pedantic, dead_code, missing_docs, clippy::unwrap_used, clippy::expect_used)]

use std::path::PathBuf;

pub fn fixture(name: &str) -> serde_json::Value {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../fixtures").join(name);
    let text = std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("{}: {e}", path.display()));
    serde_json::from_str(&text).unwrap()
}

pub fn fixtures_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../fixtures")
}

pub fn ints<const N: usize>(v: &serde_json::Value) -> [i32; N] {
    let a = v.as_array().unwrap();
    assert_eq!(a.len(), N);
    core::array::from_fn(|i| a[i].as_i64().unwrap() as i32)
}

pub fn i16s<const N: usize>(v: &serde_json::Value) -> [i16; N] {
    ints::<N>(v).map(|x| x as i16)
}
