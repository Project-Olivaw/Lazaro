"""The model follows params.toml, and the actuator/sensor/power models behave physically."""

import math

import numpy as np
import pytest

from lazaro_sim.model import Lump, build_model, combine
from lazaro_sim.params import load
from lazaro_sim.power import PowerState
from lazaro_sim.servo import ServoState, drive_torque, duty, supply_current
from lazaro_sim.sim import Pose, Sim


def test_masses_match_params():
    p = load()
    m = build_model(p)
    want = (
        p.section("base")["mass_g"]
        + p.section("servo1_mount")["mass_g"]
        + p.section("link1")["mass_g"]
        + p.section("beam")["mass_g"]
    ) / 1000
    assert m.body_mass.sum() == pytest.approx(want, rel=1e-6)


def test_combine_parallel_axis():
    a = Lump(1.0, (0.0, 0.0, 0.0), (0.0, 0.0, 0.0))
    b = Lump(1.0, (1.0, 0.0, 0.0), (0.0, 0.0, 0.0))
    mass, com, inertia = combine([a, b])
    assert mass == 2.0
    assert com == pytest.approx([0.5, 0.0, 0.0])
    assert inertia[1, 1] == pytest.approx(0.5)  # 2 × 1 kg × 0.5²


def test_servo_duty_deadband_and_saturation():
    s = ServoState.nominal(load().servo)
    assert duty(s, np.zeros(2), np.zeros(2)) == pytest.approx([0, 0])
    small = s.deadband_rad[0] * 0.5
    assert duty(s, np.array([small, -small]), np.zeros(2)) == pytest.approx([0, 0])
    big = duty(s, np.array([1.0, -1.0]), np.zeros(2))
    assert big == pytest.approx([1, -1])
    assert drive_torque(s, big, 1.0) == pytest.approx([s.stall_torque_nm[0], -s.stall_torque_nm[1]])


def test_supply_current_peaks_at_stall_and_drops_with_speed():
    s = ServoState.nominal(load().servo)
    stall = supply_current(s, np.array([1.0, 0.0]), np.zeros(2))
    moving = supply_current(s, np.array([1.0, 0.0]), np.array([s.no_load_speed_rad_s[0] * 0.8, 0.0]))
    assert stall == pytest.approx(s.stall_current_a + 2 * s.idle_current_a)
    assert moving < 0.3 * stall


def test_power_brownout_needs_sustained_overload():
    p = PowerState.nominal(load().power)
    for _ in range(10):  # 20 ms over the limit: the capacitor bridges it
        p.step(2.0, 0.002, 5.0)
    assert not p.brownout
    for _ in range(40):
        p.step(2.0, 0.002, 5.0)
    assert p.brownout


def test_imu_reads_one_g_upright_and_falls_flat():
    s = Sim(randomize=0.0, seed=1)
    s.reset(Pose(0.0, (0.0, 0.0)), settle_s=0.4)
    acc, gyr = s.imu_raw
    lsb = 32768 / load().imu.accel_range_g
    assert acc[2] == pytest.approx(lsb, rel=0.02)
    assert abs(acc[0]) < 50 and abs(gyr).max() < 20
    s.reset(Pose(math.radians(90), (0.0, 0.0)), settle_s=1.0)
    assert 75 < math.degrees(s.pitch) < 110
    assert s.imu_raw[0][0] < -0.9 * lsb  # world-up seen from a base tipped towards +x points to −x


def test_robot_stands_on_its_own_with_the_arm_up():
    s = Sim(randomize=0.0, seed=2)
    s.reset(Pose(0.0, (0.0, 0.0)))
    for _ in range(100):
        s.tick()
    assert s.uprightness > math.cos(math.radians(2))


def test_randomisation_changes_the_robot_but_scale_zero_does_not():
    a = Sim(randomize=1.0, seed=3)
    b = Sim(randomize=1.0, seed=4)
    assert not np.allclose(a.m.body_mass, b.m.body_mass)
    z1, z2 = Sim(randomize=0.0, seed=5), Sim(randomize=0.0, seed=6)
    assert np.allclose(z1.m.body_mass, z2.m.body_mass)
