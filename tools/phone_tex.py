#!/usr/bin/env python3
"""The scanned maps at half size, for phones: web/tex/*.{webp,jpg} -> web/tex/m/.

    python3 tools/phone_tex.py [size]

A phone's frame is drawn at 2x at most on a hand-sized screen, and the 1024 px
maps are 5.6 MB each on the GPU with their mips - 33 of them. At 512 they are
a quarter of that and a third of the download. app.js asks for `tex/m/` on a
phone (`?tex=full` for the big ones). Same names, same formats, same qualities
as tools/slim_tex.py. Run again after any map changes.
"""
import os, sys, glob
from PIL import Image

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SIZE = int(sys.argv[1]) if len(sys.argv) > 1 else 512
SRC = os.path.join(HERE, 'web', 'tex')
OUT = os.path.join(SRC, 'm')
os.makedirs(OUT, exist_ok=True)

tot_a = tot_b = 0
for f in sorted(glob.glob(os.path.join(SRC, '*.webp')) + glob.glob(os.path.join(SRC, '*.jpg'))):
    im = Image.open(f)
    if max(im.size) > SIZE:
        im = im.resize((SIZE, SIZE * im.size[1] // im.size[0]), Image.LANCZOS)
    q = 92 if ('_nor' in f or '_disp' in f) else 82
    out = os.path.join(OUT, os.path.basename(f))
    if f.endswith('.webp'):
        im.save(out, format='WEBP', quality=q, method=6)
    else:
        im.convert('RGB').save(out, format='JPEG', quality=q, optimize=True)
    a, b = os.path.getsize(f), os.path.getsize(out)
    tot_a += a; tot_b += b
    print('  %-26s %6.0f KB -> %6.0f KB' % (os.path.basename(f), a / 1024, b / 1024))
print('total %.2f MB -> %.2f MB' % (tot_a / 1048576, tot_b / 1048576))
