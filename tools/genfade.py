# WICK phase transition overlay (0.5.23): fade.anim 72x16 black with alpha, 30 fps. Sections (all looped by the app, so each
# ends with a long flat tail that never visibly restarts within the transition):
#  out  : 8 frames alpha 0 -> 255 (ease in-out) + 30 frames 255     in  : 8 frames 255 -> 0 + 30 frames 0
#  outf : 5 frames 0 -> 255 + 30 x 255 (fast, skip)                  inf : 5 frames 255 -> 0 + 30 x 0
#  half : 1 frame alpha 128 (probe only)
import json, math, sys, shutil, types
from pathlib import Path
from PIL import Image
OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
SEQ = __import__('os').environ.get('BUSY_FW_SCRIPTS', 'scripts')  # BUSY firmware repo: scripts/ with seq2anim.py
sys.modules['colorlog'] = types.ModuleType('colorlog'); sys.path.insert(0, SEQ)
import seq2anim; CONV = seq2anim.BSBAnimConverter()
d = OUT / 'work' / 'fade'
if d.exists(): shutil.rmtree(d)
d.mkdir(parents=True); fr = []; secs = []
def sec(name, alphas):
    st = len(fr)
    for a in alphas: fr.append(Image.new('RGBA', (72, 16), (0, 0, 0, int(round(a)))))
    secs.append({'name': name, 'start': st, 'end': len(fr) - 1})
ease = lambda x: .5 - .5 * math.cos(math.pi * x)
sec('out', [255 * ease((i + 1) / 8) for i in range(8)] + [255] * 30)
sec('in', [255 * (1 - ease((i + 1) / 8)) for i in range(8)] + [0] * 30)
sec('outf', [255 * ease((i + 1) / 5) for i in range(5)] + [255] * 30)
sec('inf', [255 * (1 - ease((i + 1) / 5)) for i in range(5)] + [0] * 30)
sec('half', [128])
for i, f in enumerate(fr): f.save(d / f'frame_{i}.png')
(d / 'meta.json').write_text(json.dumps({'fps': 30, 'color_mode': 'argb8888', 'sections': secs}))
CONV.convert_dir(d, OUT / 'fade.anim'); print('fade.anim', len(fr), (OUT / 'fade.anim').stat().st_size)
shutil.rmtree(OUT / 'work')
