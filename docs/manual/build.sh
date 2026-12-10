#!/usr/bin/env bash
# Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
#
# Rebuilds the assembly manual: pictures, README.md and the PDF.
#   ./build.sh            everything
#   ./build.sh docs       text and PDF only (pictures unchanged)
#   ./build.sh pics       pictures only
# Needs uv (https://docs.astral.sh/uv/) for the pictures and Docker for the PDF.
# LATEX_IMAGE: any image with XeLaTeX and latexmk (default texlive/texlive).
# What to build is in tools/project.py.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(git -C "${HERE}" rev-parse --show-toplevel)"
IMAGE="${LATEX_IMAGE:-texlive/texlive:latest}"
cd "${HERE}/tools"
get() { python3 -c "import project; print(project.$1)"; }

if [[ "${1:-all}" != "docs" ]]; then
  MESH="$(mktemp -d)"
  PY=(uv run --python 3.12 --with cadquery-ocp --with pyvista --with pillow --with numpy python)
  "${PY[@]}" step2mesh.py "${ROOT}/$(get STEP)" "${MESH}" >/dev/null
  mkdir -p "${HERE}/img"
  "${PY[@]}" render_all.py "${MESH}" "${HERE}/img" "${ROOT}"
  rm -rf "${MESH}"
fi
[[ "${1:-all}" == "pics" ]] && exit 0

python3 build_docs.py
docker info >/dev/null 2>&1 || { echo "Docker is not running: start it and run ./build.sh docs" >&2; exit 1; }
docker run --rm -v "${HERE}:/work" -w /work/latex --entrypoint latexmk "${IMAGE}" \
  -xelatex -interaction=nonstopmode -halt-on-error -file-line-error main.tex >/dev/null || {
  echo "LaTeX error. Last lines of the log:" >&2
  grep -n -A3 -E '^\./.*:[0-9]+:|^! ' "${HERE}/latex/main.log" | head -40 >&2
  exit 1
}
cp "${HERE}/latex/main.pdf" "${HERE}/$(get PDF)"
echo ">> PDF: docs/manual/$(get PDF)"
