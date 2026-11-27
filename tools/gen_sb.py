# WICK selector background sb.anim: one opaque 72x16 frame per palette colour (edge gradient in the track colour,
# black centre), 8 sections named after the colours (red, orange, amber, green, cyan, blue, purple, pink), 30 fps so a
# section switch lands in the same frame as the name. Brightness k(x) = 0.6 * max(0, 1 - d/16)^1.6, d = distance to the
# nearer edge in px (0..35): full 60 % at the edges, black from 16 px inwards.
# Usage: BUSY_FW_SCRIPTS=<firmware repo>/scripts python3 gen_sb.py OUTDIR   (needs Pillow and seq2anim.py)
import json, os, sys, shutil, types
from pathlib import Path
from PIL import Image
OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
sys.modules['colorlog'] = types.ModuleType('colorlog'); sys.path.insert(0, os.environ.get('BUSY_FW_SCRIPTS', 'scripts'))
import seq2anim
PAL = {'red': (255, 74, 62), 'orange': (255, 122, 26), 'amber': (255, 176, 48), 'green': (45, 225, 120),
       'cyan': (34, 211, 238), 'blue': (60, 125, 255), 'purple': (155, 92, 255), 'pink': (255, 79, 163)}
d = OUT / 'work' / 'sb'
if d.exists(): shutil.rmtree(d)
d.mkdir(parents=True); secs = []
for i, (c, col) in enumerate(PAL.items()):
    im = Image.new('RGB', (72, 16)); px = im.load()
    for x in range(72):
        k = max(0.0, 1 - min(x, 71 - x) / 16) ** 1.6 * .6
        for y in range(16): px[x, y] = tuple(int(v * k) for v in col)
    im.save(d / f'frame_{i}.png'); secs.append({'name': c, 'start': i, 'end': i})
(d / 'meta.json').write_text(json.dumps({'fps': 30, 'color_mode': 'rgb888', 'sections': secs}))
seq2anim.BSBAnimConverter().convert_dir(d, OUT / 'sb.anim'); shutil.rmtree(OUT / 'work'); print('sb.anim')
