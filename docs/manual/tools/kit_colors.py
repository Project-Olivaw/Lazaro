# Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
"""Named colours the manual understands, besides plain "#rrggbb".

FINISHES: what a sub-component of a detailed bought part is made of (kit/cad, olivaw_parts). A mesh
named <part>/<finish> or <part>/<finish>.<detail> (pcb_esp32_1/shield, pcb_esp32_1/gold) takes the
finish's colour. Copy of kit/cad/olivaw_parts/palette.py; kit/cad/tests checks they match.

BRAND: the colours printed parts are made in (olivaw-makerkit/brand/tokens.py), so a project can
write ("frame_", "print_white") in project.COLORS. Light brand colours (print_white) are drawn with
their own material so a white part stays readable on the white page.
"""

# finish -> (colour, weight); "detail" parts (pins, chips, wires) get a thin outline.
FINISHES = {
    "mask_black": ("#23282e", "body"), "mask_blue": ("#1f5aa6", "body"), "mask_green": ("#24703f", "body"),
    "mask_red": ("#b3282f", "body"), "mask_purple": ("#55308f", "body"),
    "shield": ("#c3c9cf", "body"), "alu": ("#b7c0c8", "body"), "alu_black": ("#30353b", "body"),
    "steel": ("#9ea7b0", "body"), "steel_dark": ("#5d666f", "body"), "brass": ("#c99d3a", "body"),
    "gold": ("#d9b445", "detail"), "copper": ("#c47a3f", "detail"),
    "plastic_black": ("#2b2f34", "body"), "plastic_grey": ("#7d868f", "body"), "plastic_white": ("#ebe8df", "body"),
    "plastic_ivory": ("#e2d9bf", "body"), "plastic_yellow": ("#e7b324", "body"), "plastic_blue": ("#2f6fb5", "body"),
    "plastic_red": ("#c23b30", "body"), "plastic_green": ("#2f8c55", "body"), "rubber": ("#33373c", "body"),
    "chip": ("#2e3237", "detail"), "smd": ("#a8875a", "detail"), "led": ("#e8473b", "detail"),
    "screen": ("#141a23", "body"), "lens": ("#0e1114", "detail"), "label": ("#f1f1ec", "detail"),
    "wrap_black": ("#2d3238", "body"), "wrap_blue": ("#2c5d9e", "body"), "wrap_grey": ("#8d959c", "body"),
    "wrap_orange": ("#e07b2a", "body"),
    "lead_red": ("#c9302c", "detail"), "lead_black": ("#26292d", "detail"), "wire_white": ("#e9e9e4", "detail"),
    "wire_yellow": ("#e6c229", "detail"), "wire_orange": ("#e8862e", "detail"), "wire_brown": ("#7b4a2b", "detail"),
    "wire_red": ("#c9302c", "detail"), "wire_black": ("#26292d", "detail"),
    "prop_black": ("#2a2d31", "body"), "prop_red": ("#cf3a33", "body"),
}

# Printed-part colours: a copy of PRINT in olivaw-makerkit/brand/tokens.py (generated from
# brand/tokens.json), kept here so a project needs no brand folder. kit/cad/tests checks they match.
BRAND = {
    "print_white": "#f3f1ec",
    "print_orange": "#f95b16",
    "print_red": "#de2329",
    "print_black": "#2b2a28",
    "print_yellow": "#fdc507",
    "print_iceblue": "#78c4e0",
    "tpu_black": "#242322",
    "print_brown": "#7a4a2e",
}

# Brand colours light enough to need the "light" material (see scene._add).
LIGHT = {"print_white"}


def resolve(c):
    """A colour as "#rrggbb": plain hex passes through, a brand or finish name is looked up."""
    if c.startswith("#"):
        return c
    if c in BRAND:
        return BRAND[c]
    if c in FINISHES:
        return FINISHES[c][0]
    raise KeyError(f"unknown colour name {c!r}: use #rrggbb, a brand name ({', '.join(BRAND)}) or a finish")
