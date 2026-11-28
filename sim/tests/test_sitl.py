"""The firmware core runs inside MuJoCo (needs cargo; skipped otherwise)."""

import shutil

import pytest

pytestmark = pytest.mark.skipif(shutil.which("cargo") is None, reason="cargo not installed")


def test_core_boots_calibrates_wakes_and_detects_a_fall():
    from lazaro_sim.sitl import SitlRobot

    r = SitlRobot(randomize=0.0, seed=7, auto_getup=False)
    try:
        assert r.core.hello["board"] == "MuJoCo SITL"
        r.boot()
        assert r.mode == "idle"
        assert any(e["kind"] == "calibrated" and e["a"] == 0 for e in r.events)
        for k in range(6):
            if r.mode == "fallen":
                break
            r.sim.flick(9.0 + 1.5 * k)
            r.run(1.0)
        assert r.mode == "fallen"
        assert any(e["kind"] == "fell" for e in r.events)
    finally:
        r.close()
