# WICK pause dust (prototype dust()): the pause section pz of tk_<colour> becomes a 24 s loop - the frozen grey
# liquid with 7 cold specks drifting slowly right (1 px per 1.4-3.2 s) and breathing (.35 + .25 breath 3 s).
# Each speck lives the whole loop with a sine fade at both ends, staggered, so the loop seam is invisible.
# Usage: python3 gendust.py OUTDIR - after genpz.py (replaces the one-frame pz section of every tk_<colour>).
import json, math, sys
from pathlib import Path
from PIL import Image
O = Path(sys.argv[1]); GREY = (150, 156, 170); DUST = (120, 130, 150); TK = 1.5; W, H = 72, 16; FPS = 15; L = 24.0
rnd = lambda n: (lambda x: x - math.floor(x))(math.sin(n * 127.1 + 311.7) * 43758.5453)
br = lambda t, per, ph=0: .5 - .5 * math.cos((t / per + ph) * 2 * math.pi)
def q(a): return min(255, int(round(max(0.0, min(1.0, a)) * 32)) * 8)
def tank():
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); p = im.load()
    for y in range(H):
        for x in range(W):
            sh = .5 + .5 * math.sin(x * .5 + y * .8); A = q((.07 + .04 * sh) * .8 * TK)
            if A: p[x, y] = GREY + (A,)
    return im
def frame(t, base):
    im = base.copy(); p = im.load()
    for k in range(7):
        age = (t + k * L / 7) % L; env = math.sin(math.pi * age / L)
        x = round(rnd(k * 4.7) * 80 - 4 + age * 1000 / (1400 + k * 300)) % 80 - 4
        y = round(rnd(k * 9.1) * 15 + math.sin(t * 1000 / 2600 + k) * .8)
        if 0 <= x < W and 0 <= y < H:
            A = q((.35 + .25 * br(t, 3.0, k * .3)) * env)
            if A > p[x, y][3]: p[x, y] = DUST + (A,)
    return im
base = tank(); fr = [frame(i / FPS, base) for i in range(int(L * FPS))]
for d in sorted(O.glob("tk_*")):
    if not d.is_dir(): continue
    m = json.loads((d / "meta.json").read_text()); s = [x for x in m["sections"] if x["name"] == "pz"][0]
    assert s["start"] == s["end"] and s["end"] == len(list(d.glob("frame_*.png"))) - 1, d
    for i, f in enumerate(fr): f.save(d / f"frame_{s['start'] + i}.png")
    s["end"] = s["start"] + len(fr) - 1; (d / "meta.json").write_text(json.dumps(m)); print(d.name, len(fr))
