#!/usr/bin/env python3
"""The wavefield on the home page: the gprMax model behind it.

A 2D (TMz) ground-penetrating radar scene. A 1.2 GHz pulse is launched at
the surface of a soil, over a metal pipe, an air-filled void and a dipping
wet layer. Ez is saved as a sequence of snapshots, which render_hero.py
turns into the looping video.

    python tools/figures/hero_wavefield.py --work /path/outside/the/repo

Runs in a few seconds on a desktop CPU. Needs gprMax 4.
"""

import argparse
import os
from pathlib import Path

inf = float("inf")  # the invariant axis of a 2D model

# Geometry, in metres. The picture is the region inside the 10-cell PML.
DL = 0.002
PML = 10 * DL
WIDTH, HEIGHT = 0.90, 0.60                     # the region that is rendered
SURFACE = PML + 0.46                           # ground surface
PIPE = (PML + 0.62, PML + 0.27, 0.020)         # x, y, radius
VOID = (PML + 0.27, PML + 0.23, 0.030)
WET_LEFT, WET_RIGHT = PML + 0.17, PML + 0.07   # top of the wet layer at each side
SOURCE_X = PML + 0.40

TIME_WINDOW = 7.5e-9
FRAMES = 225             # 7.5 s at 30 frames a second: one nanosecond a second


def build():
    import gprMax

    x1, y1 = WIDTH + 2 * PML, HEIGHT + 2 * PML

    scene = gprMax.Scene()
    scene.add(gprMax.Title(name="gprMax website hero wavefield"))
    scene.add(gprMax.DomainMode("TM"))
    scene.add(gprMax.Domain(p1=(x1, y1, inf)))
    scene.add(gprMax.Discretisation(p1=(DL, DL, DL)))
    scene.add(gprMax.TimeWindow(time=TIME_WINDOW))

    scene.add(gprMax.Material(er=5, se=0.005, mr=1, sm=0, id="soil"))
    scene.add(gprMax.Material(er=12, se=0.02, mr=1, sm=0, id="wet"))

    scene.add(gprMax.Box(p1=(0, 0, 0), p2=(x1, SURFACE, inf), material_id="soil"))
    scene.add(gprMax.Box(p1=(0, 0, 0), p2=(x1, WET_RIGHT, inf), material_id="wet"))
    scene.add(
        gprMax.Triangle(
            p1=(0, WET_RIGHT, 0), p2=(x1, WET_RIGHT, 0), p3=(0, WET_LEFT, 0),
            thickness=DL, material_id="wet",
        )
    )
    scene.add(gprMax.Cylinder(p1=(PIPE[0], PIPE[1], 0), p2=(PIPE[0], PIPE[1], inf), r=PIPE[2], material_id="pec"))
    scene.add(gprMax.Cylinder(p1=(VOID[0], VOID[1], 0), p2=(VOID[0], VOID[1], inf), r=VOID[2], material_id="free_space"))

    scene.add(gprMax.Waveform(wave_type="ricker", amp=1, freq=1.2e9, id="pulse"))
    scene.add(gprMax.HertzianDipole(polarisation="z", p1=(SOURCE_X, SURFACE, inf), waveform_id="pulse"))

    for k in range(FRAMES):
        scene.add(
            gprMax.Snapshot(
                p1=(PML, PML, 0), p2=(PML + WIDTH, PML + HEIGHT, inf), dl=(DL, DL, DL),
                time=k * TIME_WINDOW / FRAMES,
                filename=f"frame{k:03d}", fileext=".h5", outputs=["Ez"],
            )
        )
    # The material map, so the renderer draws the geometry the solver used.
    scene.add(gprMax.GeometryObjectsWrite(p1=(PML, PML, 0), p2=(PML + WIDTH, PML + HEIGHT, inf), filename="geometry"))

    gprMax.run(scenes=[scene], n=1, outputfile="hero")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--work", required=True, type=Path,
                    help="directory for the run's output (about 130 MB); keep it outside the repository")
    args = ap.parse_args()
    args.work.mkdir(parents=True, exist_ok=True)
    os.chdir(args.work)
    build()
