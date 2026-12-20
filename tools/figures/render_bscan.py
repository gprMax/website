#!/usr/bin/env python3
"""The B-scan beside the quick start on the home page.

downloads/bscan.py is the script shown on the page. Run it, merge its 60
traces, then draw the merged file in the site's colours:

    python bscan.py
    python -m gprMax.toolboxes.Utilities.outputfiles_merge bscan
    python tools/figures/render_bscan.py bscan_merged.h5

The image is Ez at the receiver on a linear scale, symmetric about zero and
running to the largest value in the file. The axes are drawn by the page
(index.html), from the numbers this script prints.

Needs numpy, h5py and Pillow.
"""

import argparse
from pathlib import Path

import h5py
import numpy as np
from PIL import Image

SITE = Path(__file__).resolve().parents[2]
SIZE = (720, 540)

# Zero is the page colour, so the plot sits in the page in either theme.
THEMES = {
    "light": dict(zero="#ffffff", pos="#c42b91", neg="#1656b8"),
    "dark": dict(zero="#111827", pos="#ff9bca", neg="#3b8cff"),
}


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], dtype=np.float32)


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("merged", type=Path, help="bscan_merged.h5")
    ap.add_argument("--out", type=Path, default=SITE / "images" / "quickstart")
    args = ap.parse_args()

    with h5py.File(args.merged, "r") as f:
        ez = f["rxs/rx1/Ez"][()]                    # time samples x traces
        dt = float(f.attrs["dt"])
        version = f.attrs["gprMax"]
    peak = float(np.abs(ez).max())
    v = Image.fromarray((ez / peak).astype(np.float32), mode="F").resize(SIZE, Image.BICUBIC)
    v = np.clip(np.asarray(v), -1, 1)

    args.out.mkdir(parents=True, exist_ok=True)
    for name, t in THEMES.items():
        alpha = np.abs(v)[..., None]
        colour = np.where((v > 0)[..., None], rgb(t["pos"]), rgb(t["neg"]))
        img = (rgb(t["zero"]) * (1 - alpha) + colour * alpha).clip(0, 255).astype(np.uint8)
        Image.fromarray(img).save(args.out / f"bscan-{name}.webp", quality=90, method=6)

    print(f"gprMax {version}: {ez.shape[1]} traces, {ez.shape[0]} samples, "
          f"time window {ez.shape[0] * dt * 1e9:.2f} ns, colour scale +/-{peak:.0f} V/m")


if __name__ == "__main__":
    main()
