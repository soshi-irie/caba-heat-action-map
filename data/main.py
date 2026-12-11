"""Runs the whole data pipeline and publishes the files the backend serves.

Steps run in dependency order. The inputs are the files in data/static/, plus the
census files in local/data-to-be-verified/ (not yet in static/). Every input of the
selected steps is checked before anything runs, so a missing file stops the run
before any output is overwritten.

Network steps (address geocoding and Landsat imagery) are slow and rely on outside
services, so they run only when asked for with --network. Without it, their existing
outputs are used.

Run from data/:
    uv run python -m main                      # everything except network steps
    uv run python -m main --network            # also geocoding and Landsat
    uv run python -m main --only access        # one step and what it needs
    uv run python -m main --list               # show steps and their order
"""

import argparse
import os
import shutil
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent
REPO_DIR = DATA_DIR.parent
PUBLIC = REPO_DIR / "frontend" / "public"
STATIC = DATA_DIR / "static"
OUTPUT = DATA_DIR / "output"
LOCAL = REPO_DIR / "local" / "data-to-be-verified"
DEFAULT_SERVING_DIR = REPO_DIR / "backend" / "data"
SERVING_ENV = "HEATWAVE_DATA_DIR"

# Files the backend serves. Each is copied into the serving directory by "publish".
PUBLISHED = (
    PUBLIC / "access-comunas.json",
    PUBLIC / "population-2022.json",
    PUBLIC / "elderly-population-comunas.json",
    OUTPUT / "planner-comunas.json",
    OUTPUT / "tree-deficit.json",
)


@dataclass(frozen=True)
class Step:
    name: str
    module: str | None
    inputs: tuple = ()
    outputs: tuple = ()
    needs: tuple = ()
    network: bool = False
    args: tuple = ()


STEPS = [
    Step(
        "green-spaces",
        "prepare.main",
        inputs=(STATIC / "espacios-verdes-por-comuna.csv",),
        outputs=(PUBLIC / "green-spaces.json",),
        args=("--dataset", "green-space"),
    ),
    Step(
        "cool-spaces",
        "prepare.cool_spaces",
        inputs=(STATIC / "refugios-climaticos.csv",),
        outputs=(PUBLIC / "cool-spaces.geojson",),
    ),
    Step(
        "refes",
        "prepare.refes_hospitals",
        inputs=(STATIC / "refes-2019-08.csv", PUBLIC / "comunas.json"),
        outputs=(PUBLIC / "refes-hospitals.geojson",),
        network=True,
    ),
    Step(
        "radios",
        "prepare.radios",
        inputs=(LOCAL / "radios-censales-2022-argentina.zip", PUBLIC / "comunas.json"),
        outputs=(PUBLIC / "radios.geojson",),
    ),
    Step(
        "elderly",
        "prepare.elderly_radios",
        inputs=(
            LOCAL / "censo-2022-caba.zip",
            PUBLIC / "radios.geojson",
            PUBLIC / "elderly-population.json",
        ),
        outputs=(
            PUBLIC / "elderly-population-radios.json",
            PUBLIC / "elderly-population-comunas.json",
        ),
        needs=("radios",),
    ),
    Step(
        "landsat",
        "prepare.landsat_radios",
        inputs=(
            PUBLIC / "radios.geojson",
            PUBLIC / "comunas.json",
            PUBLIC / "surface-temperature.json",
            PUBLIC / "vegetation.json",
        ),
        outputs=(
            PUBLIC / "surface-temperature-radios.json",
            PUBLIC / "vegetation-radios.json",
        ),
        needs=("radios",),
        network=True,
    ),
    Step(
        "street-trees",
        "prepare.street_trees_radios",
        inputs=(STATIC / "arbolado-publico-lineal-2017-2018.csv", PUBLIC / "radios.geojson"),
        outputs=(
            PUBLIC / "street-trees-radios.json",
            PUBLIC / "street-trees-comunas.json",
        ),
        needs=("radios",),
    ),
    Step(
        "access",
        "analysis.access",
        inputs=(
            PUBLIC / "radios.geojson",
            PUBLIC / "cool-spaces.geojson",
            PUBLIC / "refes-hospitals.geojson",
            PUBLIC / "elderly-population-radios.json",
        ),
        outputs=(
            PUBLIC / "access-radios.json",
            PUBLIC / "access-comunas.json",
        ),
        needs=("radios", "elderly", "cool-spaces", "refes"),
    ),
    Step(
        "trees",
        "analysis.trees",
        inputs=(STATIC / "arbolado-publico-lineal-2017-2018.csv", PUBLIC / "radios.geojson"),
        outputs=(OUTPUT / "tree-deficit.json",),
        needs=("radios",),
    ),
    Step(
        "planner",
        "analysis.planner",
        inputs=(
            PUBLIC / "radios.geojson",
            PUBLIC / "elderly-population-radios.json",
            PUBLIC / "cool-spaces.geojson",
            PUBLIC / "refes-hospitals.geojson",
            PUBLIC / "access-comunas.json",
            STATIC / "espacio_verde_publico.geojson",
        ),
        outputs=(OUTPUT / "planner-comunas.json",),
        needs=("access", "cool-spaces", "refes"),
    ),
    Step(
        "publish",
        None,
        inputs=PUBLISHED,
        needs=("access", "elderly", "trees", "planner"),
    ),
]
STEP_BY_NAME = {step.name: step for step in STEPS}


def closure(names):
    """The requested steps plus everything they need, in pipeline order."""
    selected = set()

    def add(name):
        if name in selected:
            return
        for need in STEP_BY_NAME[name].needs:
            add(need)
        selected.add(name)

    for name in names:
        add(name)
    return [step for step in STEPS if step.name in selected]


def missing_inputs(steps):
    """Inputs of `steps` that are neither produced by a step in `steps` nor present on disk."""
    produced = {path for step in steps for path in step.outputs}
    return [
        str(path)
        for step in steps
        for path in step.inputs
        if path not in produced and not Path(path).exists()
    ]


def run_module(step):
    command = [sys.executable, "-m", step.module, *step.args]
    print(f"== {step.name}: {' '.join(command[2:])}", flush=True)
    subprocess.run(command, cwd=DATA_DIR, check=True)


def publish(serving_dir):
    serving_dir.mkdir(parents=True, exist_ok=True)
    for source in PUBLISHED:
        shutil.copy2(source, serving_dir / source.name)
        print(f"published {source.name} -> {serving_dir}", flush=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the data pipeline and publish the backend's files.")
    parser.add_argument("--only", nargs="+", metavar="STEP", choices=list(STEP_BY_NAME))
    parser.add_argument("--network", action="store_true", help="also run steps that use the internet")
    parser.add_argument("--list", action="store_true", help="show the steps and exit")
    parser.add_argument(
        "--serving-dir",
        type=Path,
        default=Path(os.environ.get(SERVING_ENV, DEFAULT_SERVING_DIR)),
        help=f"where publish copies the backend's files (default: ${SERVING_ENV} or backend/data)",
    )
    args = parser.parse_args()

    if args.list:
        for step in STEPS:
            network = " (network)" if step.network else ""
            print(f"{step.name}{network}: needs {', '.join(step.needs) or 'nothing'}")
        return

    selected = closure(args.only or [step.name for step in STEPS])
    skipped = [step.name for step in selected if step.network and not args.network]
    running = [step for step in selected if step.name not in skipped]

    missing = missing_inputs(running)
    if missing:
        print("Missing inputs, nothing was run:", file=sys.stderr)
        for path in missing:
            print(f"  {path}", file=sys.stderr)
        raise SystemExit(1)

    if skipped:
        print(f"Skipping network steps (use --network): {', '.join(skipped)}")
    for step in running:
        if step.module is None:
            publish(args.serving_dir)
        else:
            run_module(step)
    print("Done.")


if __name__ == "__main__":
    main()
