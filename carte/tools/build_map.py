"""Builds map-data.js, the pixel grid that app.js draws, from tools/base-map.png.

base-map.png is the untouched pixel art (one PNG pixel per art pixel, indexed
colours). Every edit made to it - logo, landmarks and scenery taken out - lives
in this file, so the map can be tuned and rebuilt:

    python tools/build_map.py [--preview out.png]
"""
import argparse
import base64
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SCENERY_CUT = 0.10
PX, PY, OX, OY = 1.8783, 1.8791, -0.62, -0.468

SEA, DEEP, GRASS_LIGHT, GRASS, SHALLOW, INK, SAND, GRASS_MID, PATH, BANK = range(10)
BORDER, PATH_EDGE, INK2, RIVER, SAND_DARK, FOAM, RIVER_TOP = 10, 12, 13, 14, 19, 23, 24
WATER = [SEA, DEEP, SHALLOW, FOAM]
GROUND = WATER + [GRASS_LIGHT, GRASS, GRASS_MID, SAND, SAND_DARK, PATH, PATH_EDGE, RIVER]
HORSE = [INK, INK2, 16, 21, 29, 36, 39]

# Page-coordinate boxes (x, y, w, h) and level dots (x, y) that scenery thinning never touches.
KEEP_BOXES = [
    [129, 4, 30, 88], [272, 112, 64, 80], [387, 139, 73, 60], [623, 86, 34, 157], [602, 277, 46, 52],
    [793, 240, 87, 36], [853, 100, 40, 124], [581, 437, 57, 66], [794, 462, 31, 58], [446, 469, 82, 50],
    [360, 565, 35, 53], [101, 481, 53, 66], [60, 206, 144, 62], [174, 270, 84, 56], [262, 262, 84, 82],
    [370, 6, 404, 80], [55, 450, 215, 175], [265, 495, 140, 130], [424, 470, 20, 18], [834, 226, 22, 18],
]
KEEP_DOTS = [
    (163.7, 78.5), (301.1, 198.4), (421.3, 207.5), (648.8, 248.5), (622.4, 332.7), (836.6, 283.9), (874.1, 233.4),
    (628.6, 509.4), (808.8, 526.4), (485.5, 526.6), (378, 588), (126.9, 551.6), (102.2, 277.5), (202, 337.3), (312.8, 312.7),
]


def rect(shape, x0, y0, x1, y1):
    m = np.zeros(shape, bool)
    m[max(y0, 0):y1, max(x0, 0):x1] = True
    return m


def grow(m, n=1):
    for _ in range(n):
        r = m.copy()
        r[1:] |= m[:-1]
        r[:-1] |= m[1:]
        m = r.copy()
        m[:, 1:] |= r[:, :-1]
        m[:, :-1] |= r[:, 1:]
    return m


def spread(m, y0, x0, seen):
    stack, pts = [(y0, x0)], []
    seen[y0, x0] = True
    while stack:
        y, x = stack.pop()
        pts.append((y, x))
        for yy in range(max(y - 1, 0), min(y + 2, m.shape[0])):
            for xx in range(max(x - 1, 0), min(x + 2, m.shape[1])):
                if m[yy, xx] and not seen[yy, xx]:
                    seen[yy, xx] = True
                    stack.append((yy, xx))
    return np.array(pts)


def blobs(m):
    seen = np.zeros_like(m)
    return [spread(m, y, x, seen) for y, x in zip(*np.nonzero(m)) if not seen[y, x]]


def fill_nearest(lab, hole, src):
    hy, hx = np.nonzero(hole)
    sy, sx = np.nonzero(src)
    d = (hy[:, None] - sy[None]) ** 2 + (hx[:, None] - sx[None]) ** 2
    lab[hy, hx] = lab[sy, sx][d.argmin(1)]


def remove_logo(lab):
    lab[312:, 458:] = SEA


def fix_edges(lab):
    lab[:, 544:] = lab[:, 543:544]
    lab[339] = lab[338]


def remove_yacht(lab):
    spot = rect(lab.shape, 375, 279, 412, 299)
    land = ~np.isin(lab, WATER) & ~spot
    ly, lx = np.nonzero(land[240:330, 340:450])
    hy, hx = np.nonzero(spot)
    d2 = ((hy[:, None] - ly[None] - 240) ** 2 + (hx[:, None] - lx[None] - 340) ** 2).min(1)
    lab[hy, hx] = np.where(d2 <= 25, SHALLOW, SEA)


def remove_horse(lab):
    """Takes out the Kentucky horse and its level dot, then redraws what it hid:
    the river bend behind it, two state borders and the plain path under its hooves."""
    area = rect(lab.shape, 345, 148, 399, 176) & ~rect(lab.shape, 398, 160, 399, 176)
    body = np.zeros(lab.shape, bool)
    pts = spread(np.isin(lab, HORSE) & area, 160, 380, np.zeros(lab.shape, bool))
    body[pts[:, 0], pts[:, 1]] = True
    cut = grow(body, 2) & area & ~np.isin(lab, [PATH, PATH_EDGE])
    lab[cut] = np.where(np.arange(lab.shape[1])[None, :] < 356, GRASS_LIGHT, GRASS).repeat(lab.shape[0], 0)[cut]

    lab[172:176, 367:379] = GRASS
    lab[174:176, 379:387] = GRASS
    lab[171, 371:386] = GRASS
    lab[176:180, 370:379] = PATH
    lab[180:183, 371:379] = GRASS

    lab[154, 371:397] = BANK
    lab[155, 369:397] = RIVER_TOP
    lab[156:158, 369:399] = RIVER
    lab[152:156, 397:399] = RIVER
    lab[158:172, 369:371] = RIVER
    lab[171, 367:369] = RIVER_TOP
    lab[172:174, 363:371] = RIVER

    lab[158:163, 356] = BORDER
    lab[163:167, 357] = BORDER
    lab[149:154, 379] = BORDER


def thin_scenery(lab, share):
    """Drops `share` of the small free-standing scenery (houses, trees, rocks),
    most crowded spots first, and paints the ground back in."""
    h, w = lab.shape
    keep = np.zeros(lab.shape, bool)
    for x, y, bw, bh in KEEP_BOXES:
        keep |= rect(lab.shape, int((x - OX) // PX) - 2, int((y - OY) // PY) - 2, int((x + bw - OX) // PX) + 3, int((y + bh - OY) // PY) + 3)
    for x, y in KEEP_DOTS:
        keep |= rect(lab.shape, int((x - OX) / PX) - 5, int((y - OY) / PY) - 4, int((x - OX) / PX) + 6, int((y - OY) / PY) + 5)

    things = ~np.isin(lab, GROUND)
    items = []
    for pts in blobs(grow(~grow(~things))):
        ys, xs = pts[:, 0], pts[:, 1]
        if len(pts) < 12 or np.ptp(xs) > 14 or np.ptp(ys) > 14:
            continue
        m = np.zeros(lab.shape, bool)
        m[ys, xs] = True
        if (m & keep).any():
            continue
        m = grow(grow(m) & things) & things
        items.append({'mask': m, 'at': (xs.mean(), ys.mean()), 'attached': bool((grow(m) & things & ~m).any())})

    track = np.isin(lab, [PATH, PATH_EDGE, RIVER])
    for pts in blobs(track):
        if len(pts) < 40:
            track[pts[:, 0], pts[:, 1]] = False

    at = np.array([i['at'] for i in items])
    alive = np.ones(len(items), bool)
    gone = []
    while len(gone) < round(share * len(items)):
        best = None
        for attached in (False, True):
            for k, item in enumerate(items):
                if alive[k] and item['attached'] == attached:
                    d = np.sqrt(((at - at[k]) ** 2).sum(1))
                    d[k] = d[~alive] = 1e9
                    if best is None or d.min() < best[0]:
                        best = (d.min(), k)
            if best:
                break
        alive[best[1]] = False
        gone.append(best[1])

    for k in gone:
        m = items[k]['mask']
        hole = grow(m, 2) & ~(things & ~m) & ~track
        ring = grow(m, 5) & ~grow(m, 2) & np.isin(lab, [GRASS_LIGHT, GRASS, GRASS_MID, SAND])
        if not ring.any():
            ring = grow(m, 8) & ~things & ~hole
        vals, cnt = np.unique(lab[ring], return_counts=True)
        fill_nearest(lab, hole, ring & np.isin(lab, vals[cnt >= max(0.35 * cnt.sum(), cnt.max())] if cnt.max() >= 0.65 * cnt.sum() else vals[cnt >= 0.35 * cnt.sum()]))
    return len(gone), len(items)


MONUMENTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13]
WHOLE_BOX = [4, 12]


def remove_monuments(lab):
    """Takes every landmark out (level dots stay) and paints the ground back in."""
    ink = np.isin(lab, [INK, INK2])
    solid = ~np.isin(lab, GROUND + [INK, INK2, 10, 11, 18, 30])
    base = [SEA, DEEP, SHALLOW, GRASS_LIGHT, GRASS, GRASS_MID, SAND]
    dots = np.zeros(lab.shape, bool)
    for x, y in KEEP_DOTS:
        dots |= rect(lab.shape, int((x - OX) / PX) - 4, int((y - OY) / PY) - 3, int((x - OX) / PX) + 5, int((y - OY) / PY) + 4)
    for i in MONUMENTS:
        x, y, bw, bh = KEEP_BOXES[i]
        x0, y0, x1, y1 = int((x - OX) // PX), int((y - OY) // PY), int((x + bw - OX) // PX) + 2, int((y + bh - OY) // PY) + 2
        box = rect(lab.shape, x0, y0, x1, y1)
        body = (solid | (ink & grow(solid))) & box & ~dots
        sx, sy = (0, 0) if i in WHOLE_BOX else ((x1 - x0) // 4, (y1 - y0) // 4)
        seed = rect(lab.shape, x0 + sx, y0 + sy, x1 - sx, y1 - sy)
        m = np.zeros(lab.shape, bool)
        for pts in blobs(body):
            if len(pts) >= 30 and seed[pts[:, 0], pts[:, 1]].any():
                m[pts[:, 0], pts[:, 1]] = True
        for _ in range(4):
            m |= grow(m) & ink & box
        hole = (m | (grow(m, 3) & box & ~np.isin(lab, GROUND))) & ~dots
        hole |= ~grow(~grow(hole, 4), 4) & box & ~dots
        hole |= grow(hole) & ~np.isin(lab, base) & ~dots
        ground = base + [20] if i == 11 else base
        fill_nearest(lab, hole, grow(hole, 10) & ~hole & np.isin(lab, ground))


def export(lab, pal, path):
    flat = lab.ravel()
    cuts = np.flatnonzero(np.diff(flat)) + 1
    runs = bytearray()
    for a, b in zip(np.concatenate([[0], cuts]), np.concatenate([cuts, [len(flat)]])):
        for n in [255] * ((b - a) // 255) + [(b - a) % 255]:
            if n:
                runs += bytes((int(flat[a]), n))
    colours = ', '.join("'#%02x%02x%02x'" % tuple(c) for c in pal)
    path.write_text(
        '// Generated by tools/build_map.py - do not edit by hand.\n'
        'window.USA_MAP = {\n'
        f'  w: {lab.shape[1]}, h: {lab.shape[0]},\n'
        f'  px: {PX}, py: {PY}, ox: {OX}, oy: {OY},\n'
        f'  sea: [{SEA}, {DEEP}, {SHALLOW}],\n'
        f'  palette: [{colours}],\n'
        f"  rle: '{base64.b64encode(bytes(runs)).decode()}',\n"
        '};\n', encoding='ascii', newline='\n')
    return len(runs) // 2


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--preview', help='also save the edited map as a 2x PNG')
    args = ap.parse_args()

    im = Image.open(ROOT / 'tools' / 'base-map.png')
    lab = np.array(im)
    pal = np.array(im.getpalette()[:3 * (int(lab.max()) + 1)]).reshape(-1, 3)
    before = lab.copy()

    remove_logo(lab)
    fix_edges(lab)
    remove_yacht(lab)
    remove_horse(lab)
    gone, total = thin_scenery(lab, SCENERY_CUT)
    remove_monuments(lab)
    runs = export(lab, pal, ROOT / 'map-data.js')

    print(f'scenery: removed {gone} of {total} small items; {int((lab != before).sum())} art pixels changed')
    print(f'map-data.js: {lab.shape[1]}x{lab.shape[0]}, {len(pal)} colours, {runs} runs, {(ROOT / "map-data.js").stat().st_size} bytes')
    if args.preview:
        Image.fromarray(pal[lab].astype(np.uint8)).resize((lab.shape[1] * 2, lab.shape[0] * 2), Image.NEAREST).save(args.preview)


if __name__ == '__main__':
    main()
