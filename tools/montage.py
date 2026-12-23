"""python3 tools/montage.py out.png height a.png b.png ...  puts screenshots side by side (wraps at 2000 px)."""
import sys
from PIL import Image
out, h, files = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
ims = [Image.open(f).convert('RGB') for f in files]
ims = [i.resize((max(1, round(i.width * h / i.height)), h), Image.LANCZOS) for i in ims]
rows, cur, w = [], [], 0
for i in ims:
    if cur and w + i.width > 2000: rows.append(cur); cur, w = [], 0
    cur.append(i); w += i.width + 6
rows.append(cur)
W = max(sum(i.width + 6 for i in r) for r in rows)
o = Image.new('RGB', (W, len(rows) * (h + 6)), (30, 30, 30))
for y, r in enumerate(rows):
    x = 0
    for i in r: o.paste(i, (x, y * (h + 6))); x += i.width + 6
o.save(out)
