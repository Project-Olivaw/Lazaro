"""Generated files and cross-language fixtures must be up to date with the code that writes them."""

import json

from lazaro_sim import FIXTURES_DIR
from lazaro_sim.codegen import OUT, render
from lazaro_sim.fixtures import limiter_cases, obs_cases, skills_table
from lazaro_sim.params import load
from lazaro_sim.proto import client_cases, dumps, server_cases


def _fixture(name):
    return json.loads((FIXTURES_DIR / name).read_text())


def test_firmware_params_are_regenerated():
    assert OUT.read_text() == render(load()), "run `uv run lazaro codegen`"


def test_fixtures_are_regenerated():
    assert _fixture("limiter.json") == json.loads(json.dumps(limiter_cases()))
    assert _fixture("obs.json") == json.loads(json.dumps(obs_cases()))
    assert _fixture("skills.json") == skills_table()
    assert _fixture("proto_client.json") == client_cases()
    assert _fixture("proto_server.json") == server_cases()


def test_proto_round_trip():
    for case in client_cases() + server_cases():
        assert json.loads(case["json"]) == case["fields"]
        assert dumps(case["fields"]) == case["json"]  # compact + key order, like the firmware
