# pyright: reportAttributeAccessIssue=false
# (mujoco is a compiled extension without type stubs)
"""`params.toml` → MJCF. The robot is three rigid bodies on a free joint: base → link1 → beam.

Collision geometry is boxes (what the printed parts touch the table with). Inertias are computed
here from the masses and box sizes in the params, so the model follows the file when parts are
re-weighed. The servos are `motor` actuators: the torque itself comes from `lazaro_sim.servo`,
which models the MG90S's internal controller, torque-speed curve and deadband.
"""

from __future__ import annotations

from dataclasses import dataclass

import mujoco
import numpy as np

from lazaro_sim.params import MM, G, Params, load

Vec3 = tuple[float, float, float]


@dataclass(frozen=True)
class Lump:
    """A point mass with a box-shaped inertia: mass (kg), COM (m), box size (m, full extents)."""

    mass: float
    com: Vec3
    size: Vec3


def box_inertia(mass: float, size: Vec3) -> np.ndarray:
    """Diagonal inertia of a solid box about its own centre."""
    x, y, z = size
    return mass / 12.0 * np.array([y * y + z * z, x * x + z * z, x * x + y * y])


def combine(lumps: list[Lump]) -> tuple[float, np.ndarray, np.ndarray]:
    """Total mass, COM and full inertia matrix (about the COM) of several box lumps."""
    total = sum(lp.mass for lp in lumps)
    com = sum((lp.mass * np.asarray(lp.com) for lp in lumps), np.zeros(3)) / total
    inertia = np.zeros((3, 3))
    for lp in lumps:
        d = np.asarray(lp.com) - com
        inertia += np.diag(box_inertia(lp.mass, lp.size))
        inertia += lp.mass * (np.dot(d, d) * np.eye(3) - np.outer(d, d))
    return total, com, inertia


def _fmt(v: np.ndarray | Vec3 | list[float]) -> str:
    return " ".join(f"{float(a):.6g}" for a in v)


def _inertial(mass: float, com: np.ndarray, inertia: np.ndarray) -> str:
    full = [inertia[0, 0], inertia[1, 1], inertia[2, 2], inertia[0, 1], inertia[0, 2], inertia[1, 2]]
    return f'<inertial pos="{_fmt(com)}" mass="{mass:.6g}" fullinertia="{_fmt(full)}"/>'


def _mm(v: list[float]) -> np.ndarray:
    return np.asarray(v, dtype=float) * MM


def body_inertials(p: Params) -> dict[str, tuple[float, np.ndarray, np.ndarray]]:
    """Mass, COM and inertia per body, in each body's own frame."""
    b = p.section("base")
    plate = (b["length_x_mm"] * MM, b["width_y_mm"] * MM, b["thickness_mm"] * MM)
    s1 = p.section("servo1_mount")
    base = combine(
        [
            Lump(b["mass_g"] * G, tuple(_mm(b["com_mm"])), plate),  # type: ignore[arg-type]
            Lump(s1["mass_g"] * G, tuple(_mm(s1["body_center_mm"])), tuple(_mm(s1["body_size_mm"]))),  # type: ignore[arg-type]
        ]
    )
    l1 = p.section("link1")
    link1 = combine([Lump(l1["mass_g"] * G, tuple(_mm(l1["com_mm"])), tuple(_mm(l1["size_mm"])))])  # type: ignore[arg-type]
    bm = p.section("beam")
    beam_size = (bm["width_mm"] * MM, bm["thickness_mm"] * MM, bm["length_mm"] * MM)
    beam_center = (0.0, bm["y_mm"] * MM, (bm["length_mm"] / 2 - bm["root_overhang_mm"]) * MM)
    beam = combine([Lump(bm["mass_g"] * G, beam_center, beam_size)])
    return {"base": base, "link1": link1, "beam": beam}


def build_mjcf(p: Params | None = None) -> str:
    """The MJCF document for `p` (defaults to `hardware/params.toml`)."""
    p = p or load()
    inert = body_inertials(p)
    b = p.section("base")
    s1 = p.section("servo1_mount")
    l1 = p.section("link1")
    bm = p.section("beam")
    c = p.section("contact")
    sv = p.servo
    damping = sv.stall_torque_nm / sv.no_load_speed_rad_s  # back-EMF braking of the DC motor
    (j1lo, j1hi), (j2lo, j2hi) = p.joint_ranges_rad
    plate_half = _mm([b["length_x_mm"] / 2, b["width_y_mm"] / 2, b["thickness_mm"] / 2])
    s1_half = _mm(s1["body_size_mm"]) / 2
    l1_half = _mm(l1["size_mm"]) / 2
    beam_half = np.array([bm["width_mm"], bm["thickness_mm"], bm["length_mm"]]) * MM / 2
    beam_center = np.array([0.0, bm["y_mm"], bm["length_mm"] / 2 - bm["root_overhang_mm"]]) * MM
    friction = f"{c['friction']} {c['torsional']} {c['rolling']}"
    dt = p.control.physics_dt_s

    return f"""<mujoco model="lazaro">
  <compiler angle="radian" autolimits="true"/>
  <option timestep="{dt}" integrator="implicitfast" gravity="0 0 -9.81"/>
  <default>
    <geom condim="4" friction="{friction}" solref="0.004 1" solimp="0.95 0.99 0.001"/>
    <joint armature="{sv.armature_kgm2}" damping="{damping:.6g}" frictionloss="{sv.frictionloss_nm}"/>
    <motor ctrllimited="false"/>
  </default>
  <visual>
    <global offwidth="1280" offheight="960"/>
    <headlight ambient="0.45 0.45 0.45" diffuse="0.6 0.6 0.6"/>
  </visual>
  <asset>
    <texture type="skybox" builtin="gradient" rgb1="0.32 0.42 0.52" rgb2="0.06 0.08 0.1" width="512" height="3072"/>
    <texture name="grid" type="2d" builtin="checker" rgb1="0.16 0.42 0.36" rgb2="0.13 0.36 0.31"
             width="512" height="512" mark="edge" markrgb="0.3 0.6 0.5"/>
    <material name="mat" texture="grid" texrepeat="40 40" reflectance="0.05"/>
    <material name="pla" rgba="0.12 0.12 0.13 1"/>
    <material name="servo" rgba="0.55 0.12 0.35 1"/>
    <material name="board" rgba="0.1 0.35 0.75 1"/>
  </asset>
  <worldbody>
    <light pos="0 -0.4 0.8" dir="0 0.4 -0.8" diffuse="0.6 0.6 0.6"/>
    <geom name="floor" type="plane" size="1 1 0.01" material="mat"/>
    <body name="base" pos="0 0 0">
      <freejoint name="root"/>
      {_inertial(*inert["base"])}
      <geom name="plate" type="box" size="{_fmt(plate_half)}" pos="0 0 {plate_half[2]:.6g}" material="pla"/>
      <geom name="servo1" type="box" size="{_fmt(s1_half)}" pos="{_fmt(_mm(s1["body_center_mm"]))}"
            material="servo"/>
      <geom name="mcu" type="box" size="0.0127 0.0172 0.0008" pos="-0.008 -0.012 0.0048"
            material="board" contype="0" conaffinity="0"/>
      <site name="imu" pos="{_fmt(p.imu.pos_m)}" size="0.004" rgba="1 0.8 0 1"/>
      <body name="link1" pos="{_fmt(_mm(p.section("j1")["pos_mm"]))}">
        <joint name="j1" type="hinge" axis="0 1 0" range="{j1lo:.6g} {j1hi:.6g}"/>
        {_inertial(*inert["link1"])}
        <geom name="link1" type="box" size="{_fmt(l1_half)}" pos="{_fmt(_mm(l1["box_center_mm"]))}"
              material="servo"/>
        <body name="beam" pos="{_fmt(_mm(p.section("j2")["pos_mm"]))}">
          <joint name="j2" type="hinge" axis="0 1 0" range="{j2lo:.6g} {j2hi:.6g}"/>
          {_inertial(*inert["beam"])}
          <geom name="beam" type="box" size="{_fmt(beam_half)}" pos="{_fmt(beam_center)}" material="pla"/>
          <site name="beam_tip" pos="0 {beam_center[1]:.6g} {beam_center[2] + beam_half[2]:.6g}" size="0.003"/>
        </body>
      </body>
    </body>
  </worldbody>
  <contact>
    <exclude body1="base" body2="link1"/>
    <exclude body1="link1" body2="beam"/>
  </contact>
  <actuator>
    <motor name="j1" joint="j1"/>
    <motor name="j2" joint="j2"/>
  </actuator>
  <sensor>
    <accelerometer name="accel" site="imu"/>
    <gyro name="gyro" site="imu"/>
  </sensor>
</mujoco>
"""


def build_model(p: Params | None = None) -> mujoco.MjModel:
    """Compile the model."""
    return mujoco.MjModel.from_xml_string(build_mjcf(p))
