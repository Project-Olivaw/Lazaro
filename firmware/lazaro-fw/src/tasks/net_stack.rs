//! Drives one embassy-net (smoltcp) stack. Two instances: soft-AP and station.

use embassy_net::Runner;
use esp_radio::wifi::Interface;

/// Poll the stack forever.
#[embassy_executor::task(pool_size = 2)]
pub async fn run(mut runner: Runner<'static, Interface>) -> ! {
    runner.run().await
}
