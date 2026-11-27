# WICK pause without new files: adds a "pause" look as extra sections to files the timer already shows, so pausing
# only switches sections (a new animation element costs the Bar 2-3x more than a section change).
#  dg_<colour> += z0<ch>, z1<ch> (frozen half-tone digits, copied from dg_frost)
#  tk_<colour> += pz (the liquid frozen in cold grey, one frame)   tkf_<colour> += pz (grey front strip, no embers)
# Usage: python3 genpz.py OUTDIR - OUTDIR holds the folders made by gendig3.py and genbg5.py (frame_N.png + meta.json)
import json, math, sys
from pathlib import Path
from PIL import Image
O = Path(sys.argv[1]); GREY = (150, 156, 170); TK = 1.5; W, H = 72, 16
def add(d, frames, names):
    m = json.loads((d / "meta.json").read_text()); n = len(list(d.glob("frame_*.png")))
    for i, (f, s) in enumerate(zip(frames, names)):
        f.save(d / f"frame_{n + i}.png"); m["sections"].append({"name": s, "start": n + i, "end": n + i})
    (d / "meta.json").write_text(json.dumps(m)); print(d.name, n, "+", len(frames))
def tank():
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); p = im.load()
    for y in range(H):
        for x in range(W):
            sh = .5 + .5 * math.sin(x * .5 + y * .8)
            a = max(0.0, min(1.0, (.07 + .04 * sh) * .8 * TK)); A = min(255, int(round(a * 32)) * 8)
            if A: p[x, y] = GREY + (A,)
    return im
def front():
    im = Image.new("RGBA", (10, H), (0, 0, 0, 0)); p = im.load()
    for y in range(H):
        fx = 5 + math.sin(y * .7) * .7 + math.sin(y * .23) * .5
        for i in range(10):
            d = fx - i
            if d < 0: p[i, y] = (0, 0, 0, 255); continue
            sh = .5 + .5 * math.sin(i * .5 + y * .8)
            a = .2 if d < 1 else .14 - (d - 1) * .02 if d < 3 else .07 + .04 * sh
            v = max(0.0, min(1.0, a * .8 * TK)); p[i, y] = tuple(round(q * v) for q in GREY) + (255,)
    return im
fz = O / "dg_frost"; fm = json.loads((fz / "meta.json").read_text())
zf = [Image.open(fz / f"frame_{s['start']}.png").copy() for s in fm["sections"]]; zn = [s["name"] for s in fm["sections"]]
for d in sorted(O.glob("dg_*")):
    if d.is_dir() and d.name != "dg_frost": add(d, zf, zn)
for d in sorted(O.glob("tk_*")):
    if d.is_dir(): add(d, [tank()], ["pz"])
for d in sorted(O.glob("tkf_*")):
    if d.is_dir() and d.name != "tkf_grey": add(d, [front()], ["pz"])
