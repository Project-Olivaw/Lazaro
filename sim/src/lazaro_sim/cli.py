"""`uv run lazaro <command>` — every sim / training / deployment tool in one entry point."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path


def _cmd_train(a: argparse.Namespace) -> None:
    from lazaro_sim.train import TrainConfig, train

    cfg = TrainConfig.load(a.config or a.skill)
    if cfg.skill != a.skill:
        raise SystemExit(f"{a.config} is a config for {cfg.skill!r}, not {a.skill!r}")
    if a.no_eval:
        import dataclasses

        cfg = dataclasses.replace(cfg, eval_freq=0)
    print(train(cfg, timesteps=a.timesteps, init=a.init))


def _cmd_eval(a: argparse.Namespace) -> None:
    from lazaro_sim import POLICIES_DIR
    from lazaro_sim.evaluate import aggregate, run_episodes, sb3_policy, write_metrics

    if a.quantized:
        from lazaro_sim.quant import QuantPolicy

        policy = QuantPolicy.load(POLICIES_DIR / f"{a.skill}.json").act
    else:
        from lazaro_sim.train import latest_model

        policy = sb3_policy(Path(a.model) if a.model else latest_model(a.skill))
    agg = aggregate(a.skill, run_episodes(a.skill, policy, n=a.episodes, randomize=a.randomize))
    agg["policy"] = "quantized" if a.quantized else "float"
    print(json.dumps(agg, indent=2))
    if a.write:
        suffix = "_quant" if a.quantized else ""
        write_metrics(agg, POLICIES_DIR / "metrics" / f"{a.skill}{suffix}.json")


def _lazy(module: str, func: str):
    def run(a: argparse.Namespace) -> None:
        import importlib

        getattr(importlib.import_module(module), func)(a)

    return run


def main(argv: list[str] | None = None) -> None:
    """CLI entry point."""
    from lazaro_sim.envs import SKILLS

    ap = argparse.ArgumentParser(prog="lazaro", description=__doc__)
    sub = ap.add_subparsers(dest="cmd", required=True)

    t = sub.add_parser("train", help="train a skill with PPO")
    t.add_argument("skill", choices=list(SKILLS))
    t.add_argument("--timesteps", type=int)
    t.add_argument("--init", type=Path, help="fine-tune from this SB3 zip instead of starting from scratch")
    t.add_argument("--config", type=Path, help="a config file instead of configs/<skill>.toml (e.g. a tuned one)")
    t.add_argument("--no-eval", action="store_true", help="skip the periodic evaluations/videos (faster)")
    t.set_defaults(func=_cmd_train)

    e = sub.add_parser("eval", help="success rate + metrics over randomised episodes")
    e.add_argument("skill", choices=list(SKILLS))
    e.add_argument("--model", help="SB3 zip (default: latest run)")
    e.add_argument("--quantized", action="store_true", help="evaluate the exported integer policy")
    e.add_argument("--episodes", type=int, default=200)
    e.add_argument("--randomize", type=float, default=1.0)
    e.add_argument("--write", action="store_true", help="write policies/metrics/<skill>.json")
    e.set_defaults(func=_cmd_eval)

    x = sub.add_parser("export", help="quantise trained skills into policies/ + firmware module + fixtures")
    x.add_argument("skills", nargs="*", help="default: every skill with a trained model")
    x.add_argument("--manifest-only", action="store_true", help="only rewrite manifest.toml + generated/mod.rs")
    x.set_defaults(func=_lazy("lazaro_sim.export", "cli"))

    r = sub.add_parser("render", help="MP4/GIF of a policy (or the nominal robot)")
    r.add_argument("skill", choices=list(SKILLS))
    r.add_argument("--out", type=Path)
    r.add_argument("--episodes", type=int, default=3)
    r.add_argument("--quantized", action="store_true")
    r.add_argument("--seed", type=int, default=0)
    r.add_argument("--model", type=Path, help="a specific SB3 zip (e.g. an early checkpoint)")
    r.set_defaults(func=_lazy("lazaro_sim.render", "cli"))

    v = sub.add_parser("view", help="interactive MuJoCo viewer running a policy")
    v.add_argument("skill", choices=list(SKILLS))
    v.add_argument("--quantized", action="store_true")
    v.set_defaults(func=_lazy("lazaro_sim.render", "view"))

    f = sub.add_parser("fixtures", help="regenerate the cross-language golden files in fixtures/")
    f.set_defaults(func=_lazy("lazaro_sim.fixtures", "cli"))

    c = sub.add_parser("codegen", help="write firmware constants from hardware/params.toml")
    c.set_defaults(func=_lazy("lazaro_sim.codegen", "cli"))

    s = sub.add_parser("sitl", help="evaluate the Rust firmware core + quantised policy inside MuJoCo")
    s.add_argument("skill", choices=list(SKILLS))
    s.add_argument("--episodes", type=int, default=100)
    s.add_argument("--auto", action="store_true", help="exercise auto get-up: random falls, core decides")
    s.add_argument("--write", action="store_true")
    s.set_defaults(func=_lazy("lazaro_sim.sitl", "cli"))

    w = sub.add_parser("sim-server", help="simulated robot behind the real WebSocket API (for the app)")
    w.add_argument("--port", type=int, default=8080)
    w.add_argument("--host", default="0.0.0.0")
    w.add_argument("--viewer", action="store_true")
    w.set_defaults(func=_lazy("lazaro_sim.sim_server", "cli"))

    h = sub.add_parser("hil", help="run a policy on the Mac and drive the real robot over USB")
    h.add_argument("skill", choices=list(SKILLS))
    h.add_argument("--port", help="serial port (default: auto-detect)")
    h.add_argument("--quantized", action="store_true")
    h.add_argument("--seconds", type=float, default=10.0)
    h.set_defaults(func=_lazy("lazaro_sim.hil", "cli"))

    tw = sub.add_parser("twin", help="live MuJoCo mirror of the real robot (USB or Wi-Fi)")
    tw.add_argument("--port", help="serial port; omit to use --ws")
    tw.add_argument("--ws", default="ws://lazaro.local/api/v1/ws")
    tw.set_defaults(func=_lazy("lazaro_sim.twin", "cli"))

    lg = sub.add_parser("log", help="record the robot's telemetry to an .npz (for sysid)")
    lg.add_argument("--port")
    lg.add_argument("--seconds", type=float, default=20.0)
    lg.add_argument("--out", type=Path, required=True)
    lg.add_argument("--step-test", action="store_true", help="drive servo step responses while logging")
    lg.set_defaults(func=_lazy("lazaro_sim.logger", "cli"))

    sy = sub.add_parser("sysid", help="fit servo speed / latency from a step-test log")
    sy.add_argument("log", type=Path)
    sy.set_defaults(func=_lazy("lazaro_sim.sysid", "cli"))

    wa = sub.add_parser("watch", help="live viewer that follows a run's newest checkpoint while it trains")
    wa.add_argument("skill", choices=list(SKILLS))
    wa.add_argument("--run", type=Path, help="run directory (default: the newest)")
    wa.add_argument("--randomize", type=float, default=1.0)
    wa.add_argument("--slowmo", type=float, default=1.0, help="2 = half speed")
    wa.set_defaults(func=_lazy("lazaro_sim.watch", "cli"))

    g = sub.add_parser("grid", help="video of many randomised robots; --progress: rows = checkpoints")
    g.add_argument("skill", choices=list(SKILLS))
    g.add_argument("--model", type=Path)
    g.add_argument("--run", type=Path, help="run directory for --progress (default: the newest)")
    g.add_argument("--progress", action="store_true")
    g.add_argument("--rows", type=int, default=4)
    g.add_argument("--cols", type=int, default=6)
    g.add_argument("--randomize", type=float, default=1.0)
    g.add_argument("--out", type=Path, help=".mp4 or .gif (default: docs/images/grid-<skill>.mp4)")
    g.set_defaults(func=_lazy("lazaro_sim.grid", "cli"))

    cu = sub.add_parser("curves", help="learning curves from TensorBoard logs → PNG")
    cu.add_argument("skill", choices=list(SKILLS))
    cu.add_argument("--runs", type=Path, nargs="*", help="run dirs (or names under runs/<skill>/); default newest")
    cu.add_argument("--out", type=Path)
    cu.set_defaults(func=_lazy("lazaro_sim.curves", "cli_curves"))

    pr = sub.add_parser("progress", help="evaluate every checkpoint of a run → success vs steps plot")
    pr.add_argument("skill", choices=list(SKILLS))
    pr.add_argument("--run", type=Path)
    pr.add_argument("--episodes", type=int, default=50)
    pr.add_argument("--out", type=Path)
    pr.set_defaults(func=_lazy("lazaro_sim.curves", "cli_progress"))

    dg = sub.add_parser("diagnose", help="episode-by-episode behaviour and failure modes")
    dg.add_argument("skill", choices=list(SKILLS))
    dg.add_argument("--model", type=Path)
    dg.add_argument("--episodes", type=int, default=20)
    dg.add_argument("--seed", type=int, default=500)
    dg.set_defaults(func=_lazy("lazaro_sim.diagnose", "cli"))

    tu = sub.add_parser("tune", help="Optuna search over PPO settings + reward weights")
    tu.add_argument("skill", choices=list(SKILLS))
    tu.add_argument("--trials", type=int, default=20)
    tu.add_argument("--timesteps", type=int, default=1_500_000, help="budget per trial")
    tu.add_argument("--eval-freq", type=int, default=250_000)
    tu.add_argument("--eval-episodes", type=int, default=20)
    tu.add_argument("--study", help="study name (default: the skill)")
    tu.add_argument("--init", type=Path, help="every trial fine-tunes these weights instead of starting from scratch")
    tu.set_defaults(func=_lazy("lazaro_sim.tune", "cli"))

    k = sub.add_parser("check-model", help="print the model's masses, COM and support margins")
    k.set_defaults(func=_lazy("lazaro_sim.model_report", "cli"))

    args = ap.parse_args(argv)
    args.func(args)


if __name__ == "__main__":
    main(sys.argv[1:])
