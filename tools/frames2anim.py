# Convert frame folders made by genbg5.py / genpz.py / gendust.py / genfu.py (frame_N.png + meta.json) into .anim files.
# Usage: BUSY_FW_SCRIPTS=<firmware>/scripts python3 frames2anim.py FRAMES_DIR OUT_DIR
import os, sys, types
from pathlib import Path
sys.modules['colorlog'] = types.ModuleType('colorlog'); sys.path.insert(0, os.environ.get('BUSY_FW_SCRIPTS', 'scripts'))
import seq2anim
src, out = Path(sys.argv[1]), Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True); conv = seq2anim.BSBAnimConverter()
for d in sorted(p for p in src.iterdir() if (p / 'meta.json').exists()):
    conv.convert_dir(d, out / (d.name + '.anim')); print(d.name + '.anim')
