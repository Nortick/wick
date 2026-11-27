# WICK fu.anim: the black cover right of the fuse seam as an animation instead of a rectangle, so the pause dust
# (prototype dust() covers the whole screen) also drifts over the drained part. Sections: k = plain black (one frame),
# pz = black + the same 7 specks as gendust.py (24 s loop). 72x16 opaque; the app puts it at x = seam + 5 (the part
# past the screen edge is clipped), z 1.
# Usage: python3 genfu.py OUTDIR -> OUTDIR/fu/frame_N.png + meta.json
import json, math, sys
from pathlib import Path
from PIL import Image
O = Path(sys.argv[1]) / "fu"; O.mkdir(parents=True, exist_ok=True)
DUST = (120, 130, 150); W, H = 72, 16; FPS = 15; L = 24.0
rnd = lambda n: (lambda x: x - math.floor(x))(math.sin(n * 127.1 + 311.7) * 43758.5453)
br = lambda t, per, ph=0: .5 - .5 * math.cos((t / per + ph) * 2 * math.pi)
def frame(t):
    im = Image.new("RGBA", (W, H), (0, 0, 0, 255)); p = im.load()
    if t is None: return im
    for k in range(7):
        age = (t + k * L / 7 + L / 14) % L; env = math.sin(math.pi * age / L)
        x = round(rnd(k * 6.3 + 1) * 80 - 4 + age * 1000 / (1400 + k * 300)) % 80 - 4
        y = round(rnd(k * 5.9 + 2) * 15 + math.sin(t * 1000 / 2600 + k) * .8)
        if 0 <= x < W and 0 <= y < H:
            a = (.35 + .25 * br(t, 3.0, k * .3)) * env; p[x, y] = tuple(round(v * a) for v in DUST) + (255,)
    return im
fr = [frame(None)] + [frame(i / FPS) for i in range(int(L * FPS))]
for i, f in enumerate(fr): f.save(O / f"frame_{i}.png")
(O / "meta.json").write_text(json.dumps({"fps": FPS, "color_mode": "argb8888", "sections": [{"name": "k", "start": 0, "end": 0}, {"name": "pz", "start": 1, "end": len(fr) - 1}]}))
print("fu", len(fr))
