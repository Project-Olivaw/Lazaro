"""What this manual is about. Everything project-specific that the shared tools need lives here."""
NAME = "Lázaro"
SUBTITLE = "A two-servo robot that learned by itself to stand back up"
SUMMARY = ("Two MG90S micro servos, an IMU and an ESP32-S2 on three printed parts. "
           "3 printed pieces, 2 servos, 2 boards, 12 small screws. About an hour, once the bench test passes.")
AUTHOR = "Juan Manuel Young Hoyos"
HANDLE = "@Youngermaster"
VERSION = "1.0"
PLACE_DATE = "Medellín, December 2026"
REPO = "https://github.com/Project-Olivaw/Lazaro"
KEYWORDS = "3D printing, reinforcement learning, MuJoCo, ESP32-S2, MG90S, robot"
PDF = "lazaro-assembly-manual.pdf"
STEP = "hardware/cad/lazaro-assembly.step"          # from the repository root

# (label, link, what is there)
LINKS = [
    ("This robot", REPO, "This robot: CAD, firmware, simulator, training code, phone app, this manual"),
    ("Build guide", REPO + "/tree/master/docs", "The full guide: wiring, flashing, calibration, training"),
    ("Project Olivaw", "https://github.com/Project-Olivaw", "Everything else in Project Olivaw"),
]
FACTS = [("Pieces", "3 printed (PLA), 2 MG90S servos, S2 Mini, IMU, 12 screws")]

CONTENT_MODULES = ["content"]
SHOT_MODULES = ["shots"]

# part-name prefix -> colour, first match wins
COLORS = [
    ("base", "#8d99a6"), ("bracket", "#f28c28"), ("arm", "#3b4652"),
    ("ref_servo", "#4a8fe0"), ("ref_horn", "#e9cf6a"),
    ("pcb_mcu", "#2b3340"), ("pcb_imu", "#7a52c7"), ("blk_usb", "#cfd6dc"), ("blk_", "#aab3bb"),
    ("tap_", "#d7263d"), ("m2_", "#2e9e4f"), ("hs_", "#f0a500"), ("ctr_", "#d84f9f"),
]


def extra_parts(parts):
    """Bought parts that the STEP file does not carry: boards and screws."""
    import hardware
    return hardware.all_parts()
