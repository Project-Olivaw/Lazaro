//! Persistent settings in the `nvs` data partition, as a wear-levelled key/value map
//! (`sequential-storage`) over the raw SPI flash (`esp-storage`).
//!
//! The partition is found by reading the ESP-IDF partition table at 0x8000 (espflash writes the
//! default table: `nvs` at 0x9000, 24 KiB). We do not use ESP-IDF's NVS format — nothing else on
//! this firmware reads that partition — so the map simply owns it. Values are opaque bytes; the
//! firmware stores `lazaro_core::Settings` bytes and the Wi-Fi credentials in them.
//!
//! Flash writes stall the CPU (cache disabled) for the duration of a page erase, a few tens of ms;
//! they only happen on explicit "save" commands.

use core::ops::Range;

use embassy_embedded_hal::adapter::BlockingAsync;
use esp_bootloader_esp_idf::partitions::{
    DataPartitionSubType, PARTITION_TABLE_MAX_LEN, PartitionType, read_partition_table,
};
use esp_hal::peripherals::FLASH;
use esp_storage::FlashStorage;
use sequential_storage::cache::{Cache, Uncached};
use sequential_storage::map::{MapConfig, MapStorage};

/// Why storage is unavailable or an operation failed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[non_exhaustive]
pub enum StorageError {
    /// The partition table could not be read or parsed.
    PartitionTable,
    /// There is no `nvs` data partition.
    NoNvsPartition,
    /// The `nvs` partition is too small or not sector-aligned.
    BadPartition,
    /// Flash I/O error.
    Flash,
    /// The map reported corruption or ran out of space.
    Map,
    /// The caller's buffer is too small for the stored value.
    BufferTooSmall,
}

impl core::fmt::Display for StorageError {
    fn fmt(&self, f: &mut core::fmt::Formatter<'_>) -> core::fmt::Result {
        let s = match self {
            Self::PartitionTable => "partition table unreadable",
            Self::NoNvsPartition => "no nvs partition",
            Self::BadPartition => "nvs partition too small or misaligned",
            Self::Flash => "flash I/O error",
            Self::Map => "storage map corrupted or full",
            Self::BufferTooSmall => "value larger than the buffer",
        };
        f.write_str(s)
    }
}

type Flash = BlockingAsync<FlashStorage<'static>>;
type Map = MapStorage<u8, Flash, Cache<Uncached, Uncached, Uncached, u8>>;

/// The key/value store in the `nvs` partition.
pub struct Storage {
    map: Map,
    range: Range<u32>,
}

impl Storage {
    /// Locate the `nvs` partition and wrap it.
    ///
    /// # Errors
    ///
    /// [`StorageError`] if the partition table is unreadable or has no usable `nvs` partition.
    pub fn new(flash: FLASH<'static>) -> Result<Self, StorageError> {
        let mut flash = FlashStorage::new(flash);
        let mut table_buf = [0u8; PARTITION_TABLE_MAX_LEN];
        let range = {
            let table = read_partition_table(&mut flash, &mut table_buf)
                .map_err(|_| StorageError::PartitionTable)?;
            let nvs = table
                .find_partition(PartitionType::Data(DataPartitionSubType::Nvs))
                .map_err(|_| StorageError::PartitionTable)?
                .ok_or(StorageError::NoNvsPartition)?;
            nvs.offset()..nvs.offset() + nvs.len()
        };
        let config =
            MapConfig::<Flash>::try_new(range.clone()).map_err(|_| StorageError::BadPartition)?;
        let map = MapStorage::new(BlockingAsync::new(flash), config, Cache::new_uncached());
        Ok(Self { map, range })
    }

    /// Flash address range of the partition (for the boot log).
    #[must_use]
    pub fn range(&self) -> Range<u32> {
        self.range.clone()
    }

    /// Read the latest value stored under `key` into `buf`. `Ok(None)` on a blank partition.
    ///
    /// # Errors
    ///
    /// [`StorageError::Flash`], [`StorageError::Map`] or [`StorageError::BufferTooSmall`].
    pub async fn load<'b>(
        &mut self,
        key: u8,
        buf: &'b mut [u8],
    ) -> Result<Option<&'b [u8]>, StorageError> {
        self.map
            .fetch_item::<&[u8]>(buf, &key)
            .await
            .map_err(|e| map_err(&e))
    }

    /// Store `value` under `key`. `scratch` must hold the value plus ~8 bytes of framing.
    ///
    /// # Errors
    ///
    /// [`StorageError::Flash`], [`StorageError::Map`] or [`StorageError::BufferTooSmall`].
    pub async fn store(
        &mut self,
        key: u8,
        value: &[u8],
        scratch: &mut [u8],
    ) -> Result<(), StorageError> {
        self.map
            .store_item(scratch, &key, &value)
            .await
            .map_err(|e| map_err(&e))
    }
}

fn map_err<E>(e: &sequential_storage::Error<E>) -> StorageError {
    match e {
        sequential_storage::Error::Storage { .. } => StorageError::Flash,
        sequential_storage::Error::BufferTooSmall(_) => StorageError::BufferTooSmall,
        _ => StorageError::Map,
    }
}
