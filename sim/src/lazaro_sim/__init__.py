"""Lázaro simulation: MuJoCo model, sensor/servo/power models, RL envs, training and policy export."""

from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
"""The lazaro repository root (…/lazaro)."""
PARAMS_PATH = REPO_ROOT / "hardware" / "params.toml"
FIXTURES_DIR = REPO_ROOT / "fixtures"
POLICIES_DIR = REPO_ROOT / "policies"
