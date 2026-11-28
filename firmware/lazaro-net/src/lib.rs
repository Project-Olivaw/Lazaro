//! The robot's web plumbing, hardware-free: parse an HTTP request head, answer the WebSocket
//! upgrade on `/api/v1/ws`, and (de)frame WebSocket messages. Adapted from `sesame-core`
//! (`http_parse.rs`, `ws.rs`, `sha1.rs`), trimmed to what Lázaro serves.
#![no_std]

pub mod http;
pub mod sha1;
pub mod ws;
