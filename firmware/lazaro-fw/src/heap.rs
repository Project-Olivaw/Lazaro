//! The heap (esp-alloc): esp-radio is its main user — Wi-Fi driver buffers, its RTOS tasks and
//! queues, scan results. Everything of ours is static (task futures, socket buffers).
//!
//! ESP32-S2 SRAM budget (320 KB total; see esp-hal `ld/esp32s2/memory.x`):
//! * `dram_seg` (184 KiB − 8 KiB I-cache − 8 KiB D-cache − vectors): `.data`/`.bss` (our statics) and, after them,
//!   the main stack;
//! * `dram2_seg` (136 KiB): the 2nd-stage bootloader's RAM, reclaimable once the app runs. The
//!   whole heap lives here, so it costs `.bss` nothing.
//!
//! Users: Wi-Fi AP+STA (~60–90 KiB at runtime: 10 static RX buffers × 1.6 KB, dynamic RX/TX
//! buffers under load, the radio tasks' stacks) and the HTTP workers' TCP/request buffers
//! (4 × 4.6 KiB, allocated once at boot). 128 KiB leaves the top 8 KiB of `dram2_seg`
//! (`0x3FFF_E000..0x4000_0000`) untouched in case ROM routines (SPI flash) still use data there.
//! Live numbers: the log every minute.

/// Heap carved out of the reclaimed bootloader RAM (S2: 136 KiB `dram2_seg`, top 8 KiB spared).
const HEAP_RECLAIMED_BYTES: usize = 128 * 1024;

/// Register the heap. Call once, right after `esp_hal::init`.
pub fn init() {
    #[allow(unsafe_code)]
    {
        esp_alloc::heap_allocator!(#[esp_hal::ram(reclaimed)] size: HEAP_RECLAIMED_BYTES);
    }
}

/// Free and used heap bytes.
pub fn stats() -> (u32, u32) {
    let free = u32::try_from(esp_alloc::HEAP.free()).unwrap_or(u32::MAX);
    let used = u32::try_from(esp_alloc::HEAP.used()).unwrap_or(u32::MAX);
    (free, used)
}
