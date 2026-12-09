"""Generates the embroidery maps (height, 0..1) in public/textures/fabric:
merrow_strip.png: the die-cut border as a rounded merrow tube (rows = depth
from the outer edge, columns = along the edge), with a rope stitch inside.
twill_fill.png: seamless 45-degree twill of thick twisted yarn.
Shaped to match a square embroidered patch mockup Tejas sent as reference."""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

out = sys.argv[1] if len(sys.argv) > 1 else "public/textures/fabric"
rng = np.random.default_rng(7)

def fibres(shape, sy, sx):
    n = nd.gaussian_filter(rng.normal(0, 1, shape), (sy, sx), mode="wrap")
    return n / n.std()

# ---- merrow strip
H, P, NW = 80, 8, 520
L = P * NW
v = np.arange(H)[:, None] / H
u = np.arange(L)[None, :].astype(float)
tubeW = 0.8
ph = (u + v * H * 0.45) / P              # wraps lean a little
f = ph - np.floor(ph)
wrap = np.sin(np.pi * f) ** 0.8           # broad rounded wraps, thin gaps
edge = 0.03 + 0.04 * (1 - np.sin(np.pi * ((u / P) % 1)))  # scalloped edge
t = np.clip((v - edge) / (tubeW - edge), 0, 1)
inside = (v > edge) & (v < tubeW)
tube = np.sqrt(np.clip(1 - (2 * t - 1) ** 2, 0, 1)) ** 0.7
# yarn: fine strands along each wrap
strands = 0.5 + 0.5 * np.sin(2 * np.pi * (u * 0.9 + v * H * 2.2) / 3.0)
fb = fibres((H, L), 2.5, 0.6)
merrow = tube * (0.72 + 0.2 * wrap + 0.04 * strands + 0.04 * fb) * inside
# rope stitch just inside the tube
c0, cw = tubeW + 0.015, 0.16
tc = np.clip((v - c0) / cw, 0, 1)
inr = (v >= c0) & (v < c0 + cw)
pc = (u - (v - c0) * H * 1.6) / (P * 1.5)
fc = pc - np.floor(pc)
rope = np.sqrt(np.clip(1 - (2 * tc - 1) ** 2, 0, 1)) * (0.55 + 0.4 * np.sin(np.pi * fc) ** 0.7) * 0.7 * inr
s = nd.gaussian_filter(np.maximum(merrow, rope), 0.6)
Image.fromarray((np.clip(s, 0, 1) * 255).astype(np.uint8)).save(f"{out}/merrow_strip.png", optimize=True)

# ---- twill fill, seamless, ridges run top-left to bottom-right
N, Pr = 520, 26
y, x = np.mgrid[0:N, 0:N].astype(float)
across = ((x - y) % Pr) / Pr              # position across a ridge
along = (x + y)                           # distance along it (x sqrt2)
ridge = np.sin(np.pi * across) ** 0.9     # thick rounded yarn, narrow groove
# twisted plies: strands slanting across the ridge
ply = 0.5 + 0.5 * np.sin(2 * np.pi * (along * 56 / N + across * 2.0))
fb = fibres((N, N), 1.2, 1.2)
fb = (np.roll(fb, 1, (0, 1)) + fb + np.roll(fb, -1, (0, 1)) + np.roll(fb, 2, (0, 1)) + np.roll(fb, -2, (0, 1))) / 5
tw = ridge * (0.72 + 0.2 * ply + 0.08 * fb / fb.std())
tw = (tw - tw.min()) / (tw.max() - tw.min())
Image.fromarray((tw * 255).astype(np.uint8)).save(f"{out}/twill_fill.png", optimize=True)
