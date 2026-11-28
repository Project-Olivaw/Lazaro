"""USB bench supply: VBUS sag and the brown-out the policies must learn to avoid.

The S2 Mini, both servos and the 1000 µF capacitor share VBUS. Above `port_limit_a` the port
(or the PTC fuse / LDO) gives up once the capacitor has been drained for `brownout_hold_s`.
"""

from __future__ import annotations

from dataclasses import dataclass

from lazaro_sim.params import PowerParams


@dataclass
class PowerState:
    """Per-episode supply constants + the overload integrator."""

    vbus_v: float
    source_resistance_ohm: float
    mcu_current_a: float
    port_limit_a: float
    brownout_hold_s: float
    overload_s: float = 0.0
    peak_current_a: float = 0.0
    brownout: bool = False

    @staticmethod
    def nominal(p: PowerParams) -> PowerState:
        """Values from params.toml."""
        return PowerState(
            vbus_v=p.vbus_v,
            source_resistance_ohm=p.source_resistance_ohm,
            mcu_current_a=p.mcu_current_a,
            port_limit_a=p.port_limit_a,
            brownout_hold_s=p.brownout_hold_s,
        )

    def step(self, servo_current_a: float, dt: float, vnom: float) -> float:
        """Advance by `dt`; returns VBUS / nominal (scales the servo torque)."""
        total = servo_current_a + self.mcu_current_a
        self.peak_current_a = max(self.peak_current_a, total)
        if total > self.port_limit_a:
            self.overload_s += dt
        else:
            # The capacitor recharges about twice as slowly as it drains.
            self.overload_s = max(0.0, self.overload_s - 0.5 * dt)
        if self.overload_s > self.brownout_hold_s:
            self.brownout = True
        v = self.vbus_v - self.source_resistance_ohm * total
        return max(v, 0.0) / vnom
