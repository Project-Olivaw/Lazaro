# Print it

**Sliced, not printed yet.** Measure your servos and the IMU board first.

Open a file in [OrcaSlicer](https://github.com/SoftFever/OrcaSlicer), slice, upload, print. The settings are inside, for a Creality Ender-3 V3 KE with a 0.4 mm nozzle; with another printer, pick yours after opening. Print in the order of the numbers, and never scale a part. Grams and times are the slicer's, supports included.

| Spool | Grams | Beds |
| --- | --- | --- |
| orange PLA+ | 6 | 1 |
| white PLA+ | 16 | 1 |
| **All** | **22** | **2, 1h 11m** |

## 1 base and bracket

White.

| File | Parts | Preset | Plastic | Time |
| --- | --- | --- | --- | --- |
| [white-pla/01-base-and-bracket.3mf](white-pla/01-base-and-bracket.3mf) | base, bracket | Olivaw Strong 0.20mm | white PLA+, 16 g | 0h 52m |

## 2 arm

Orange, with one change to white near the end.

| File | Parts | Preset | Plastic | Time |
| --- | --- | --- | --- | --- |
| [orange-pla/02-arm-pause-for-white.3mf](orange-pla/02-arm-pause-for-white.3mf) | arm **The printer pauses at 6.0 mm: change to white, then resume.** | Olivaw Strong 0.20mm | orange PLA+, 6 g | 0h 19m |

## Notes

- `base`: Weigh it and write the mass into `[base] mass_g` in `hardware/params.toml`, as `docs/10-print-and-assemble.md` says.
- `bracket`: Prints with the horn face down. Weigh it for `[link1] mass_g`.
- `arm`: The name lies on the bed and looks mirrored from above: that is right. Without the change to white it is all orange and still reads. For an arm without lettering, put `arm-plain.stl` in `print.toml` and delete the two swap lines. Weigh it for `[beam] mass_g`.

Made by `olivaw_print/make.py` from [print.toml](print.toml): edit that, then run `./print.sh`. To have the presets in your own OrcaSlicer: close it, then `python3 olivaw_print/orca.py install` (Python 3.11 or newer).
