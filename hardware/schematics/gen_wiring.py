"""Draw Lázaro's wiring diagrams (SVG + PNG) from hardware/params.toml.

    cd sim && uv run python ../hardware/schematics/gen_wiring.py

Pictorial, one per build step (what to connect *now*), plus the full diagram and a schematic.
Pins are labelled by the silkscreen on the S2 Mini (16, 18, 33, 35, 3V3, VBUS, GND) — match the
labels on your board, not a position: clone boards differ.
"""

from __future__ import annotations

import tomllib
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.patches import FancyBboxPatch  # noqa: E402

HERE = Path(__file__).resolve().parent
P = tomllib.loads((HERE.parent / "params.toml").read_text())
PINS = P["pins"]

C = {
    "5v": "#d62828",
    "gnd": "#222222",
    "3v3": "#7b2cbf",
    "sda": "#f4a261",
    "scl": "#2a9d8f",
    "sig": "#ff8c00",
    "board": "#1d3557",
    "imu": "#2a6f97",
    "servo": "#9b2242",
    "cap": "#3a5a40",
    "text": "#111111",
    "muted": "#6c757d",
    "usb": "#495057",
}


def box(ax, x, y, w, h, color, title, sub=""):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.02,rounding_size=0.12", fc=color, ec="none"))
    ax.text(x + w / 2, y + h - 0.32, title, ha="center", va="top", color="white", fontsize=12, weight="bold")
    if sub:
        ax.text(x + w / 2, y + h - 0.72, sub, ha="center", va="top", color="white", fontsize=8.5)


def pin(ax, x, y, label, side="right"):
    ax.plot([x], [y], "o", color="white", ms=7, mec="#cccccc", zorder=5)
    dx = -0.12 if side == "right" else 0.12
    ax.text(x + dx, y, label, ha="right" if side == "right" else "left", va="center", color="white", fontsize=9)


def wire(ax, pts, color, label=None, lw=3.0):
    xs, ys = zip(*pts, strict=True)
    ax.plot(xs, ys, color=color, lw=lw, solid_capstyle="round", zorder=3)
    if label:
        (x0, y0), (x1, y1) = pts[len(pts) // 2 - 1], pts[len(pts) // 2]
        ax.text((x0 + x1) / 2, (y0 + y1) / 2 + 0.13, label, ha="center", fontsize=8, color=color, weight="bold")


def s2mini(ax):
    """The board with the pins we use (left: power, right: signals)."""
    box(ax, 0.6, 2.0, 2.6, 5.4, C["board"], "Lolin S2 Mini", "ESP32-S2")
    pins = {}
    for k, (lab, yy) in enumerate([("VBUS (5V)", 6.0), ("GND", 5.4), ("3V3", 4.8)]):
        x = 3.2
        pin(ax, x, yy, lab)
        pins[["vbus", "gnd", "3v3"][k]] = (x, yy)
    for k, (lab, yy) in enumerate(
        [
            (f"GPIO{PINS['i2c_sda_gpio']} (SDA)", 4.2),
            (f"GPIO{PINS['i2c_scl_gpio']} (SCL)", 3.6),
            (f"GPIO{PINS['servo_j1_gpio']} (J1)", 3.0),
            (f"GPIO{PINS['servo_j2_gpio']} (J2)", 2.4),
        ]
    ):
        pin(ax, 3.2, yy, lab)
        pins[["sda", "scl", "j1", "j2"][k]] = (3.2, yy)
    # USB-C to the computer
    ax.add_patch(FancyBboxPatch((1.45, 1.25), 0.9, 0.5, boxstyle="round,pad=0.02", fc=C["usb"], ec="none"))
    ax.text(1.9, 1.5, "USB-C", ha="center", va="center", color="white", fontsize=8)
    wire(ax, [(1.9, 1.25), (1.9, 0.55)], C["usb"], lw=5)
    ax.text(1.9, 0.35, "to your Mac / PC (power + data)", ha="center", fontsize=9, color=C["muted"])
    return pins


def imu(ax, pins):
    box(ax, 7.6, 4.55, 2.8, 2.9, C["imu"], "GY-6500 / GY-91", "MPU-6500 / MPU-9250")
    labels = [("VCC / 3V3", 6.3, "3v3"), ("GND", 5.9, "gnd"), ("SCL", 5.5, "scl"), ("SDA", 5.1, "sda")]
    ends = {}
    for lab, yy, key in labels:
        pin(ax, 7.6, yy, lab, side="left")
        ends[key] = (7.6, yy)
    ax.text(9.0, 4.7, "NCS → 3V3 · AD0/SDO → GND", ha="center", fontsize=7.5, color="white")
    wire(ax, [pins["3v3"], (4.6, 4.8), (4.6, 6.3), ends["3v3"]], C["3v3"], "3V3")
    wire(ax, [pins["sda"], (5.0, 4.2), (5.0, 5.1), ends["sda"]], C["sda"], "SDA")
    wire(ax, [pins["scl"], (5.4, 3.6), (5.4, 5.5), ends["scl"]], C["scl"], "SCL")
    wire(ax, [pins["gnd"], (4.2, 5.4), (4.2, 7.75), (7.2, 7.75), (7.2, 5.9), ends["gnd"]], C["gnd"], "GND")


def rail_and_cap(ax, pins):
    """5 V servo rail from VBUS with the bulk capacitor."""
    wire(ax, [pins["vbus"], (3.8, 6.0), (3.8, 8.6), (11.6, 8.6)], C["5v"], "VBUS 5V")
    wire(ax, [pins["gnd"], (4.0, 5.4), (4.0, 8.25), (11.6, 8.25)], C["gnd"])
    # capacitor between the rails
    x = 6.0
    wire(ax, [(x, 8.6), (x, 8.48)], C["5v"], lw=2)
    wire(ax, [(x, 8.25), (x, 8.37)], C["gnd"], lw=2)
    ax.plot([x - 0.18, x + 0.18], [8.48, 8.48], color=C["cap"], lw=3)
    ax.plot([x - 0.18, x + 0.18], [8.37, 8.37], color=C["cap"], lw=3)
    ax.text(x, 8.85, "1000 µF ≥6.3 V (+ to 5V) ‖ 100 nF", ha="center", fontsize=8.5, color=C["cap"], weight="bold")


def servo(ax, y, name, sig_pin, gpio):
    box(ax, 12.0, y - 0.75, 2.6, 1.5, C["servo"], f"MG90S {name}", "brown · red · orange")
    wire(ax, [(11.6, 8.6), (11.6, y + 0.35), (12.0, y + 0.35)], C["5v"])
    wire(ax, [(11.35, 8.25), (11.35, y), (12.0, y)], C["gnd"])
    wire(ax, [sig_pin, (6.4 + (0.4 if name == "J2" else 0.0), sig_pin[1]),
              (6.4 + (0.4 if name == "J2" else 0.0), y - 0.35), (12.0, y - 0.35)], C["sig"], f"GPIO{gpio}")


def draw(step: int, title: str, out: str) -> None:
    fig, ax = plt.subplots(figsize=(15, 9.6))
    ax.set_xlim(0, 15)
    ax.set_ylim(0, 9.6)
    ax.axis("off")
    ax.text(0.6, 9.25, title, fontsize=16, weight="bold", color=C["text"])
    pins = s2mini(ax)
    imu(ax, pins)
    if step >= 2:
        rail_and_cap(ax, pins)
        servo(ax, 3.0, "J1", pins["j1"], PINS["servo_j1_gpio"])
    if step >= 3:
        servo(ax, 1.0, "J2", pins["j2"], PINS["servo_j2_gpio"])
    notes = {
        1: "Step 1 — IMU only. Flash, then `status` on the console must show acc ≈ [0,0,4096] lying flat.",
        2: "Step 2 — servo rail + J1. Capacitor first (mind the polarity). `wake`, then `pose 3000 0`.",
        3: "Step 3 — J2. Everything runs from USB: keep the cable short and good (see docs/03).",
    }
    ax.text(0.6, 0.0, notes.get(step, ""), fontsize=10, color=C["muted"])
    for ext in ("svg", "png"):
        fig.savefig(HERE / f"{out}.{ext}", dpi=110, bbox_inches="tight", facecolor="white")
    plt.close(fig)


def schematic() -> None:
    import schemdraw
    import schemdraw.elements as elm

    d = schemdraw.Drawing(show=False)
    d.config(fontsize=11, unit=2.5)
    u = elm.Ic(
        pins=[
            elm.IcPin(name="VBUS", side="left"),
            elm.IcPin(name="3V3", side="left"),
            elm.IcPin(name="GND", side="left"),
            elm.IcPin(name=f"IO{PINS['i2c_sda_gpio']}", side="right"),
            elm.IcPin(name=f"IO{PINS['i2c_scl_gpio']}", side="right"),
            elm.IcPin(name=f"IO{PINS['servo_j1_gpio']}", side="right"),
            elm.IcPin(name=f"IO{PINS['servo_j2_gpio']}", side="right"),
        ],
        edgepadW=1.5,
        pinspacing=1.2,
    ).label("Lolin S2 Mini (ESP32-S2)", loc="top")
    d += u
    d += elm.Line().at(u.VBUS).left(1.5)
    d += elm.Label().label("+5V (USB VBUS) → servo red, C1+, C2", loc="left")
    d += elm.Line().at(u["3V3"]).left(1.5)
    d += elm.Label().label("+3V3 → IMU VCC and NCS", loc="left")
    d += elm.Line().at(u.GND).left(0.8)
    d += elm.Ground()
    for name, text in [
        (f"IO{PINS['i2c_sda_gpio']}", "SDA → IMU SDA"),
        (f"IO{PINS['i2c_scl_gpio']}", "SCL → IMU SCL"),
        (f"IO{PINS['servo_j1_gpio']}", "PWM → servo J1 (orange)"),
        (f"IO{PINS['servo_j2_gpio']}", "PWM → servo J2 (orange)"),
    ]:
        d += elm.Line().at(u[name]).right(1.5)
        d += elm.Label().label(text, loc="right")
    for x, cap in ((0.0, elm.Capacitor(polar=True).label("C1 1000 µF ≥6.3 V", loc="bottom")),
                   (5.0, elm.Capacitor().label("C2 100 nF", loc="bottom"))):
        d += elm.Vdd().at((x, -3.0)).label("+5V")
        d += cap.at((x, -3.0)).down()
        d += elm.Ground()
    d += elm.Label().at((2.5, -6.8)).label("C1 ‖ C2 across +5V/GND at the servo connectors · IMU AD0/SDO → GND (0x68)")
    d.save(str(HERE / "schematic.svg"))
    d.save(str(HERE / "schematic.png"), dpi=110)


if __name__ == "__main__":
    draw(1, "Lázaro wiring — step 1: the IMU", "01-imu")
    draw(2, "Lázaro wiring — step 2: servo rail + J1", "02-servo-j1")
    draw(3, "Lázaro wiring — complete (USB-powered bench build)", "03-complete")
    schematic()
    print("wrote", sorted(p.name for p in HERE.glob("*.svg")) + sorted(p.name for p in HERE.glob("*.png")))
