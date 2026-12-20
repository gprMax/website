#!/usr/bin/env python3
"""The wavefield on the home page: snapshots -> looping video.

Reads the Ez snapshots and the material map written by hero_wavefield.py
and writes, for the light and the dark theme, an MP4, a WebM and a poster
frame into images/hero/.

    python tools/figures/render_hero.py --work /path/used/for/the/run
    python tools/figures/render_hero.py --work ... --sheet   # contact sheet only

What is and is not the simulation: every pixel of the wave pattern is Ez as
gprMax computed it. Two display choices sit on top, both ordinary in radar
plots and both stated in the caption on the page: a gain that rises with
time, so reflections stay visible as the pulse spreads and weakens, and a
compressed colour scale. The last frames fade out so the loop restarts
cleanly.

Needs numpy, h5py, Pillow and an ffmpeg with libx264 and libvpx-vp9.
"""

import argparse
import glob
import subprocess
from pathlib import Path

import h5py
import numpy as np
from PIL import Image, ImageDraw

import hero_wavefield as model

SITE = Path(__file__).resolve().parents[2]
SCALE = 2                     # output pixels per cell: 900 x 600
FPS = 30
FADE = 24                     # frames of fade-out at the end of the loop
T_REF = 1.6e-9                # the pulse has just left the source
GAMMA = 0.64                  # colour-scale compression (1 = linear)
POSTER = 104                  # the frame shown before the video plays

# Colours are the site's own tokens (css/main.css, section 1): the wave is
# the brand blue and magenta, the ground a step either side of --surface.
THEMES = {
    "light": dict(air="#ffffff", soil="#f1edf7", wet="#e2dbee", line="#cfc7dd",
                  pec="#55037f", pos="#c42b91", neg="#1656b8", alpha=0.92),
    "dark": dict(air="#111827", soil="#182033", wet="#212b42", line="#414d69",
                 pec="#c9b8e8", pos="#ff9bca", neg="#3b8cff", alpha=0.92),
}


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], dtype=np.float32)


def load(work):
    files = sorted(glob.glob(str(work / "hero_snaps" / "frame*.h5")))
    if not files:
        raise SystemExit(f"no snapshots under {work}/hero_snaps: run hero_wavefield.py first")
    frames, times = [], []
    for f in files:
        with h5py.File(f, "r") as h:
            frames.append(h["Ez"][:, :, 0].T[::-1])      # rows: top of the model first
            times.append(h.attrs["time"])
    with h5py.File(work / "geometry.h5", "r") as g:
        geo = g["data"][:, :, 0].T[::-1]
        keys = [k.decode() for k in g["material_keys"][()]]
    return np.array(frames), np.array(times), geo, keys


def normalise(frames, times):
    """A gain that rises with time and a compressed signed scale: values in -1..1.

    A pulse spreading in two dimensions weakens as 1/sqrt(distance), so the
    gain is sqrt(time): the outgoing wavefront keeps its strength on screen
    and everything else is shown relative to it.
    """
    t = np.maximum(times, T_REF)
    ref = np.percentile(np.abs(frames[np.argmin(np.abs(times - T_REF))]), 99.8)
    v = frames * np.sqrt(t / T_REF)[:, None, None] / ref
    v = np.sign(v) * np.abs(np.clip(v, -1, 1)) ** GAMMA
    fade = np.ones(len(frames))
    fade[-FADE:] = np.linspace(1, 0, FADE) ** 1.5
    return v * fade[:, None, None]


def background(geo, keys, t, size):
    """The model's own material map, drawn at output size."""
    w, h = size
    names = [k.split("_", 2)[2] for k in keys]          # material_003_soil -> soil
    col = np.zeros(geo.shape + (3,), dtype=np.float32)
    for i, n in enumerate(names):
        c = {"free_space": t["air"], "soil": t["soil"], "wet": t["wet"], "pec": t["pec"]}.get(n)
        if c:
            col[geo == i] = rgb(c)
    img = Image.fromarray(col.astype(np.uint8)).resize((w * 2, h * 2), Image.BICUBIC)
    # Crisp edges for the surface and the two targets, from the model's parameters.
    d = ImageDraw.Draw(img)
    s = SCALE * 2 / model.DL
    top = model.PML + model.HEIGHT

    def px(x, y):
        return ((x - model.PML) * s, (top - y) * s)

    ys = px(0, model.SURFACE)[1]
    d.line([(0, ys), (w * 2, ys)], fill=t["line"], width=3)
    x, y, r = model.VOID
    cx, cy = px(x, y)
    d.ellipse([cx - r * s, cy - r * s, cx + r * s, cy + r * s], fill=t["air"], outline=t["line"], width=3)
    x, y, r = model.PIPE
    cx, cy = px(x, y)
    d.ellipse([cx - r * s, cy - r * s, cx + r * s, cy + r * s], fill=t["pec"])
    return np.asarray(img.resize((w, h), Image.LANCZOS), dtype=np.float32)


def compose(v, bg, t, size):
    a = np.asarray(Image.fromarray(v.astype(np.float32), mode="F").resize(size, Image.BICUBIC))
    alpha = (np.clip(np.abs(a), 0, 1) * t["alpha"])[..., None]
    colour = np.where((a > 0)[..., None], rgb(t["pos"]), rgb(t["neg"]))
    return (bg * (1 - alpha) + colour * alpha).clip(0, 255).astype(np.uint8)


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--work", required=True, type=Path, help="directory hero_wavefield.py wrote to")
    ap.add_argument("--out", type=Path, default=SITE / "images" / "hero")
    ap.add_argument("--sheet", action="store_true", help="write a contact sheet into --work and stop")
    args = ap.parse_args()

    frames, times, geo, keys = load(args.work)
    v = normalise(frames, times)
    h, w = geo.shape
    size = (w * SCALE, h * SCALE)

    if args.sheet:
        picks = [22, 45, 68, 90, 110, 130, 150, 170, 185, 200, 210, 220]
        for name, t in THEMES.items():
            bg = background(geo, keys, t, size)
            sheet = Image.new("RGB", (size[0] * 4 + 30, size[1] * 3 + 20), t["line"])
            for i, k in enumerate(picks):
                sheet.paste(Image.fromarray(compose(v[k], bg, t, size)),
                            ((i % 4) * (size[0] + 10), (i // 4) * (size[1] + 10)))
            sheet.resize((sheet.width // 2, sheet.height // 2), Image.LANCZOS).save(args.work / f"sheet-{name}.png")
        print("times (ns):", np.round(times[picks] * 1e9, 2))
        return

    args.out.mkdir(parents=True, exist_ok=True)
    # Say what the pixels are, so every browser converts them back the same way.
    tags = ["-vf", "scale=out_color_matrix=bt709:out_range=tv", "-pix_fmt", "yuv420p",
            "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"]
    for name, t in THEMES.items():
        bg = background(geo, keys, t, size)
        raw = b"".join(compose(f, bg, t, size).tobytes() for f in v)
        src = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
               "-s", f"{size[0]}x{size[1]}", "-r", str(FPS), "-i", "-", "-an"]
        subprocess.run(src + tags + ["-c:v", "libx264", "-preset", "veryslow", "-crf", "27",
                                     "-movflags", "+faststart", str(args.out / f"wavefield-{name}.mp4")],
                       input=raw, check=True)
        subprocess.run(src + tags + ["-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "40", "-row-mt", "1",
                                     str(args.out / f"wavefield-{name}.webm")],
                       input=raw, check=True)
        Image.fromarray(compose(v[POSTER], bg, t, size)).save(
            args.out / f"wavefield-{name}.webp", quality=82, method=6)
    print(f"{len(v)} frames, {size[0]}x{size[1]}, {len(v) / FPS} s -> {args.out}")


if __name__ == "__main__":
    main()
