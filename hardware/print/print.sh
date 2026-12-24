#!/usr/bin/env bash
# Writes the ready OrcaSlicer files of this project from print.toml. Needs uv and OrcaSlicer. One heavy job at a time, under a memory cap.
set -euo pipefail
cd "$(dirname "$0")"
python3 olivaw_print/guard.py 5 "${MAX_SECONDS:-2400}" uv run -q --python 3.12 --with trimesh,numpy,scipy,networkx python olivaw_print/make.py
