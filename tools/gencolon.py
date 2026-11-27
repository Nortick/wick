# WICK colon breathing: 2x6 px (extra_large ':' ink: cols 0-1, rows 0-1 and 4-5 -> placed at x=cell, y=4),
# 2 s loop at 30 fps, brightness 100% -> 40% -> 100% (cosine ease in-out), transparent elsewhere. One .anim per palette colour
# + cl_blank (1 transparent frame, used to retire the element). True colours (no R<->B swap; check on the Bar).
# Usage: python3 -I gencolon.py OUTDIR [swap]
import json, math, sys, shutil, subprocess, zipfile
from pathlib import Path
from PIL import Image
PAL = ['#FF4A3E', '#FF7A1A', '#FFB030', '#2DE178', '#22D3EE', '#3C7DFF', '#9B5CFF', '#FF4FA3']
FPS, N = 30, 60
out = Path(sys.argv[1]); swap = len(sys.argv) > 2
SEQ = __import__('os').environ.get('BUSY_FW_SCRIPTS', 'scripts')  # BUSY firmware repo: scripts/ with seq2anim.py
import types; sys.modules['colorlog'] = types.ModuleType('colorlog'); sys.path.insert(0, SEQ)
import seq2anim; CONV = seq2anim.BSBAnimConverter()
work = out / 'work'
if work.exists(): shutil.rmtree(work)
work.mkdir(parents=True)
def make(name, frames):
    d = work / name; d.mkdir()
    for i, f in enumerate(frames):
        if swap: r, g, b, a = f.split(); f = Image.merge('RGBA', (b, g, r, a))
        f.save(d / f'frame_{i}.png')
    (d / 'meta.json').write_text(json.dumps({'fps': FPS, 'color_mode': 'argb8888', 'sections': []}))
    z = work / f'{name}.zip'
    with zipfile.ZipFile(z, 'w') as zf:
        for p in sorted(d.iterdir()): zf.write(p, f'{name}/{p.name}')
    CONV.convert_dir(d, out / f'{name}.anim')
for hx in PAL:
    c = tuple(int(hx[i:i + 2], 16) for i in (1, 3, 5)); fr = []
    for i in range(N):
        k = .4 + .6 * (.5 + .5 * math.cos(2 * math.pi * i / N))
        im = Image.new('RGBA', (2, 6), (0, 0, 0, 0)); p = im.load()
        for x in (0, 1):
            for y in (0, 1, 4, 5): p[x, y] = tuple(int(v * k) for v in c) + (255,)
        fr.append(im)
    make('cl_' + hx[1:], fr)
make('cl_blank', [Image.new('RGBA', (2, 6), (0, 0, 0, 0))])
shutil.rmtree(work)
for f in sorted(out.glob('*.anim')): print(f.name, f.stat().st_size)
