# WICK backgrounds exactly after prototype v6 (proto-core.js edges(), proto-app.js tankFuse()/dust()), 72x16, 30 fps.
#  w_<c>   select: three-point gradient, track colour at both edges, black centre, k = .75 * (.7 + .3 breath 3 s)
#  n_<c>   messages: the same at full strength (k = 1, alarm .74..1 at 1 Hz - no strobe)
#  b_green break: green edges, k = .85 * (.55 + .45 breath 5 s)
#  tk_<c>  timer: the liquid lying along the fuse (whole width; the app hides the part right of the seam)
#  p_grey  pause: the same liquid in cold grey, frozen, a few cold specks drift (dust)
#  tkf_<c> / tkf_grey: 10 px strip at x = seam - 5: the wavy bright front of the liquid, black right of it, 4 embers
#          rising off the seam (prototype countdown embers); the app puts a black rectangle from seam + 5 to the edge
# 15 fps, alpha in 32 steps (keeps the package small).
# Sections: w_/n_/b_/tk_/p_ "in" (fade from black, loop tail) + "loop"; tkf_ one "loop".
# Usage: python3 genbg5.py OUTDIR -> OUTDIR/<name>/frame_N.png + meta.json (true colours, no R<->B swap)
import json, math, sys, shutil
from pathlib import Path
from PIL import Image
W, H, FPS, NIN = 72, 16, 15, 8
cl = lambda v: max(0.0, min(1.0, v))
ease = lambda v: 1 - (1 - cl(v)) ** 3
def rnd(n):
    x = math.sin(n * 127.1 + 311.7) * 43758.5453; return x - math.floor(x)
br = lambda t, per, ph=0: .5 - .5 * math.cos((t / per + ph) * 2 * math.pi)
PAL = {"red": (255, 74, 62), "orange": (255, 122, 26), "amber": (255, 176, 48), "green": (45, 225, 120),
       "cyan": (34, 211, 238), "blue": (60, 125, 255), "purple": (155, 92, 255), "pink": (255, 79, 163)}
GREY = (150, 156, 170)
TK = 1.5  # the LEDs have no bloom: the liquid 1.5x the prototype, select edges .75 instead of .5
def img(): im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); return im, im.load()
def put(p, x, y, c, a, w=W):
    if 0 <= x < w and 0 <= y < H and a > .004:
        r, g, b, a0 = p[x, y]; A = min(255, int(round(cl(a) * 32)) * 8)  # 32 steps: smaller .anim
        if A > a0: p[x, y] = tuple(c) + (A,)
def edges(c, k, t, per):  # t in ms; wobble period = loop period so it joins
    im, p = img()
    for x in range(W):
        d = abs(x - 35.5) / 35.5
        for y in range(H):
            dw = d + .045 * math.sin(y * .55 + 2 * math.pi * t / per + (0 if x < 36 else 2.1))
            put(p, x, y, c, k * (.86 + .14 * br(t, per)) * cl((dw - .3) / .7) ** 1.6)
    return im
def tank(c, t, per, strength=1):  # interior of tankFuse: .07 + .04 * shimmer
    im, p = img()
    for y in range(H):
        for x in range(W):
            sh = .5 + .5 * math.sin(x * .5 + y * .8 - 2 * math.pi * t / per)
            put(p, x, y, c, (.07 + .04 * sh) * strength * TK)
    return im
SW = 10
def front(c, t, per, embers=True, strength=1):
    im = Image.new("RGBA", (SW, H), (0, 0, 0, 0)); p = im.load()
    for y in range(H):
        fx = 5 + math.sin(y * .7 + 2 * math.pi * t / per * 2) * .7 + math.sin(y * .23 - 2 * math.pi * t / per) * .5
        for i in range(SW):
            d = fx - i
            if d < 0: p[i, y] = (0, 0, 0, 255); continue
            sh = .5 + .5 * math.sin(i * .5 + y * .8 - 2 * math.pi * t / per)
            a = .2 if d < 1 else .14 - (d - 1) * .02 if d < 3 else .07 + .04 * sh
            v = cl(a * strength * TK); p[i, y] = tuple(round(q * v) for q in c) + (255,)  # opaque: hides the mask edge
    if embers:
        hot = tuple(round(q + (255 - q) * .5) for q in c)
        for k in range(4):
            ph = ((t + k * 337) % 1100) / 1100
            ex = 5 + round(math.sin(k * 2.3 + 2 * math.pi * t / per) * 1.5 + ph * 2); ey = round(12 - ph * 12)
            if 0 <= ex < SW and 0 <= ey < H:
                a = (1 - ph) * .8; r, g, b, _ = p[ex, ey]
                p[ex, ey] = tuple(round(o + (h - o) * a) for o, h in zip((r, g, b), hot)) + (255,)
    return im
def save(name, frames, nin):
    d = Path(sys.argv[1]) / name
    if d.exists(): shutil.rmtree(d)
    d.mkdir(parents=True)
    for i, f in enumerate(frames): f.save(d / f"frame_{i}.png")
    secs = [{"name": "in", "start": 0, "end": nin - 1}, {"name": "loop", "start": nin, "end": len(frames) - 1}] if nin else [{"name": "loop", "start": 0, "end": len(frames) - 1}]
    (d / "meta.json").write_text(json.dumps({"fps": FPS, "color_mode": "argb8888", "sections": secs}))
    print(name, len(frames))
def withIn(loop):
    n = len(loop); fr = []
    for j in range(NIN):
        f = loop[(n - NIN + j) % n].copy(); k = ease((j + 1) / NIN); px = f.load()
        for x in range(f.size[0]):
            for y in range(H):
                r, g, b, a = px[x, y]
                if a: px[x, y] = (r, g, b, int(a * k))
        fr.append(f)
    return fr + loop
def loopf(fn, per_s):
    n = round(per_s * FPS); return [fn(i * 1000 / FPS, per_s * 1000) for i in range(n)]
only = sys.argv[2].split(",") if len(sys.argv) > 2 else None
J = {}
for k, c in PAL.items():
    J["w_" + k] = lambda c=c: withIn(loopf(lambda t, per: edges(c, .75 * (.7 + .3 * br(t, per)), t, per), 3.0))
    J["tk_" + k] = lambda c=c: withIn(loopf(lambda t, per: tank(c, t, per), 2.0))
    J["tkf_" + k] = lambda c=c: loopf(lambda t, per: front(c, t, per), 2.2)
J["tkf_grey"] = lambda: [front(GREY, 0, 2200, False, .8)] * 2
def _pg(t, per):
    im = tank(GREY, 0, 2000, .8); p = im.load()
    for k in range(7):
        x = (rnd(k * 4.7) * 80 + 80 * t / per * (1 + k % 2)) % 80 - 4
        y = rnd(k * 9.1) * 16 + math.sin(2 * math.pi * t / per + k) * .8
        put(p, round(x), round(y), (120, 130, 150), .35 + .25 * br(t, per / 2, k * .3))
    return im
J["p_grey"] = lambda: withIn(loopf(_pg, 8.0))
for k, c, per in (("blue", (60, 125, 255), 3.0), ("amber", (255, 176, 48), 3.0), ("green", (45, 225, 120), 3.0)):
    J["n_" + k] = lambda c=c, per=per: withIn(loopf(lambda t, P: edges(c, 1, t, P), per))
J["n_red"] = lambda: withIn(loopf(lambda t, P: edges((255, 45, 45), .74 + .26 * math.cos(2 * math.pi * t / 1000), t, P), 3.0))
J["b_green"] = lambda: withIn(loopf(lambda t, P: edges((45, 225, 120), .85 * (.55 + .45 * br(t, P)), t, P), 5.0))
for name, fn in J.items():
    if only and name not in only: continue
    fr = fn(); save(name, fr, 0 if name.startswith("tkf_") else NIN)
