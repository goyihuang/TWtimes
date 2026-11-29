# 年代建物積木（Blender bpy）：用一份 JSON 規格（量體、層數、窗距、屋頂、塔、門廊）生出 GLB。
# 用法：python3 tools/blender/building_kit.py tools/blender/specs/<id>.json
#   → public/models/<id>.glb（＋ tools/blender/_preview/<id>.png 預覽，加 --no-preview 可略過）
#
# 規格欄位見 docs/asset-pipeline.md。座標：公尺；Blender X＝東、Y＝北（網頁 −z）、Z＝上；
# 模型原點在底面中心，正面朝 +Y（網頁的 −z），與 docs/era-scenes.md 的 model 圖層慣例相同。
# 立面貼圖可以直接用 tools/photo/rectify.py 拉正的老照片（spec.facadeTex），窗距、層高也從那張圖量。
import sys, os, json, math
sys.path.insert(0, os.path.dirname(__file__))
from common import reset, mat, mesh_obj, box, fix_normals, lathe_square, cylinder, export, TEX_DIR, tex_slate, tex_brick, tex_clock
from PIL import Image, ImageDraw, ImageFilter
import random

HERE = os.path.dirname(__file__); MODELS = os.path.join(HERE, '../../public/models')
lin = lambda h: tuple(((int(h[i:i + 2], 16) / 255) ** 2.2) for i in (1, 3, 5))   # '#rrggbb' → 線性色


def tex_stucco(name, base, size=256, seed=5):
    """洗石子／灰泥：細顆粒＋淡淡的水漬"""
    r = random.Random(seed); im = Image.new('RGB', (size, size), base); d = ImageDraw.Draw(im)
    for _ in range(size * size // 6):
        k = r.uniform(0.9, 1.06); x, y = r.randrange(size), r.randrange(size); d.point((x, y), fill=tuple(min(255, int(v * k)) for v in base))
    for _ in range(6):
        x = r.randrange(size); d.rectangle([x, 0, x + r.randrange(6, 20), size], fill=tuple(int(v * 0.96) for v in base))
    p = os.path.join(TEX_DIR, name + '.png'); im.filter(ImageFilter.GaussianBlur(0.7)).save(p); return p


class Kit:
    def __init__(s, spec):
        s.spec = spec; M = spec.get('materials', {})
        g = lambda k, d: M.get(k, d)
        wall = g('wall', {'color': '#e9dfc8'}); roof = g('roof', {'color': '#4d5458'})
        s.wall = mat('wall', (1, 1, 1), tex_stucco('kit_wall', tuple(int(wall['color'][i:i + 2], 16) for i in (1, 3, 5))), (3, 3))
        if spec.get('facadeTex'): s.wall = mat('wall', (1, 1, 1), os.path.join(HERE, spec['facadeTex']), tuple(spec.get('facadeTile', (4, 4))))
        brick = g('brick', {'color': '#9c4a32'}); s.brickm = mat('brick', (1, 1, 1), tex_brick('kit_brick', tuple(int(brick['color'][i:i + 2], 16) for i in (1, 3, 5)), mortar=(205, 196, 182)), (2.4, 1.2))
        s.trim = mat('trim', lin(g('trim', {'color': '#f4efe2'})['color']), rough=0.8)
        s.base = mat('base', lin(g('base', {'color': '#8f8a80'})['color']), rough=0.95)
        s.roof = mat('roof', (1, 1, 1), tex_slate('kit_roof', tuple(int(roof['color'][i:i + 2], 16) for i in (1, 3, 5)), row=20, w=30), (2, 2), rough=0.7)
        s.glass = mat('glass', lin(g('glass', {'color': '#28323a'})['color']), rough=0.25, metal=0.2)
        s.frame = mat('frame', lin(g('frame', {'color': '#efe9dc'})['color']), rough=0.7)
        s.metal = mat('metal', lin(g('metal', {'color': '#5f7a6e'})['color']), rough=0.5, metal=0.6)
        s.n = 0

    def nm(s, k): s.n += 1; return f'{k}{s.n}'

    # ── 量體：牆、基座、樓層線、簷口 ──
    def block(s, b):
        x0, x1, y0, y1 = b['x0'], b['x1'], b['y0'], b['y1']; base = b.get('base', 0.9); fh = b.get('floorH', 5.0); fl = b.get('floors', 2)
        top = base + fh * fl
        box(s.nm('base'), x0 - 0.15, x1 + 0.15, y0 - 0.15, y1 + 0.15, 0, base, s.base)
        box(s.nm('wall'), x0, x1, y0, y1, base, top, s.brickm if b.get('wall') == 'brick' else s.wall)
        for k in range(1, fl): s.band(x0, x1, y0, y1, base + fh * k - 0.15, 0.3, 0.12)            # 樓層線
        for z in b.get('bands', []): s.band(x0, x1, y0, y1, z, b.get('bandH', 0.32), 0.04)        # 辰野式白色飾帶
        if b.get('quoins'):                                                                            # 轉角隅石（白石與紅磚交錯）
            q, h = 0.75, 0.55
            for cx, cy in ((x0, y0), (x1, y0), (x1, y1), (x0, y1)):
                for k in range(int((top - base) / (h * 2))):
                    z = base + k * h * 2 + h * 0.5; w = q if k % 2 else q * 0.6
                    box(s.nm('qn'), cx - w if cx == x1 else cx - 0.05, cx + 0.05 if cx == x1 else cx + w, cy - w if cy == y1 else cy - 0.05, cy + 0.05 if cy == y1 else cy + w, z, z + h, s.trim)
        if b.get('gable'): s.gable(b, top, b['gable'])
        s.band(x0, x1, y0, y1, top - 0.1, 0.75, 0.45)                                              # 簷口
        if b.get('parapet'): box(s.nm('para'), x0 - 0.1, x1 + 0.1, y0 - 0.1, y1 + 0.1, top + 0.65, top + 0.65 + b['parapet'], s.wall)
        s.windows(b, base, fh, fl)
        for d in b.get('doors', []): s.door(b, base, d)
        s.roof_of(b, top + (0.65 + b['parapet'] if b.get('parapet') else 0.65))
        return top

    def band(s, x0, x1, y0, y1, z, h, out):
        box(s.nm('band'), x0 - out, x1 + out, y0 - out, y1 + out, z, z + h, s.trim)

    # ── 窗：每個開間一扇（直立長窗＋窗框＋窗楣），開間之間壁柱 ──
    def windows(s, b, base, fh, fl):
        W = b.get('windows', {}); bay = W.get('bay', 4.0); ww = W.get('w', 1.4); wh = W.get('h', 2.6); sill = W.get('sill', 1.1)
        pil = W.get('pilaster', 0.5); arch = W.get('arch', False); skip = set(W.get('skip', []))
        sides = W.get('sides', ['front', 'back', 'left', 'right'])
        for side in sides:
            if side in ('front', 'back'): a, c, fixed, axis, nrm = b['x0'], b['x1'], b['y1'] if side == 'front' else b['y0'], 'x', 1 if side == 'front' else -1
            else: a, c, fixed, axis, nrm = b['y0'], b['y1'], b['x1'] if side == 'right' else b['x0'], 'y', 1 if side == 'right' else -1
            L = c - a; nb = max(1, int(L // bay)); step = L / nb
            for i in range(nb + 1):                       # 壁柱
                u = a + i * step
                if W.get('pilasterStyle') == 'quoin':      # 辰野式：紅磚壁柱上白石塊長短交錯
                    s.slab(axis, fixed, nrm, u - pil / 2, u + pil / 2, base, base + fh * fl, 0.12, s.brickm)
                    for k in range(int(fh * fl / 0.9)):
                        z = base + 0.3 + k * 0.9; hw = pil / 2 + (0.18 if k % 2 else 0.05)
                        s.slab(axis, fixed, nrm, u - hw, u + hw, z, z + 0.4, 0.16, s.trim)
                else: s.slab(axis, fixed, nrm, u - pil / 2, u + pil / 2, base, base + fh * fl, 0.18, s.trim)
            for i in range(nb):
                if f'{side}{i}' in skip: continue
                u = a + (i + 0.5) * step
                for k in range(fl):
                    if f'{side}{i}@{k}' in skip: continue            # 只略過某一層（例如一樓改成大門）
                    z = base + fh * k + sill; h = wh * (1.12 if k == 0 else 1)
                    s.slab(axis, fixed, nrm, u - ww / 2, u + ww / 2, z, z + h, 0.04, s.glass)                         # 玻璃（略凸出牆面，避免閃爍）
                    s.frame_rect(axis, fixed, nrm, u, ww, z, h)
                    if arch != 'round': s.slab(axis, fixed, nrm, u - ww / 2 - 0.25, u + ww / 2 + 0.25, z + h + 0.12, z + h + 0.42, 0.22, s.trim)   # 窗楣
                    s.slab(axis, fixed, nrm, u - ww / 2 - 0.15, u + ww / 2 + 0.15, z - 0.16, z, 0.16, s.trim)              # 窗臺
                    if arch == 'round':                                                                      # 半圓拱窗：玻璃上方扇形窗＋白色拱圈
                        r = ww / 2; n = 8
                        for j in range(n):
                            a0, a1 = math.pi * j / n, math.pi * (j + 1) / n; c0, c1 = sorted((u + r * math.cos(a0), u + r * math.cos(a1)))
                            zt = z + h + r * max(math.sin(a0), math.sin(a1))
                            s.slab(axis, fixed, nrm, c0, c1, z + h, zt - 0.08, 0.04, s.glass)
                            s.slab(axis, fixed, nrm, c0 - 0.08, c1 + 0.08, zt - 0.08, zt + 0.22, 0.2, s.trim)
                        s.slab(axis, fixed, nrm, u - 0.22, u + 0.22, z + h + r - 0.05, z + h + r + 0.45, 0.26, s.trim)
                    elif arch: s.slab(axis, fixed, nrm, u - 0.22, u + 0.22, z + h + 0.12, z + h + 0.62, 0.26, s.trim)      # 拱心石

    # ── 大門：拱形門洞（深色門扇＋白色拱框＋拱心石），side 與 u（沿牆位置）指定 ──
    def door(s, b, base, d):
        side = d.get('side', 'front'); w, h = d.get('w', 3.0), d.get('h', 3.6); u = d.get('u', (b['x0'] + b['x1']) / 2)
        if side in ('front', 'back'): fixed, axis, nrm = (b['y1'] if side == 'front' else b['y0']), 'x', (1 if side == 'front' else -1)
        else: fixed, axis, nrm = (b['x1'] if side == 'right' else b['x0']), 'y', (1 if side == 'right' else -1)
        s.slab(axis, fixed, nrm, u - w / 2, u + w / 2, base, base + h, 0.05, s.frame)                  # 門扇（淺色木門）
        s.slab(axis, fixed, nrm, u - 0.05, u + 0.05, base, base + h, 0.09, s.glass)                    # 中縫
        for k in range(1, 4): s.slab(axis, fixed, nrm, u - w / 2, u + w / 2, base + h * k / 4, base + h * k / 4 + 0.07, 0.08, s.glass)
        r = w / 2 + 0.25; n = 9                                                                          # 半圓拱框（分段）
        for i in range(n):
            a0 = math.pi * i / n; a1 = math.pi * (i + 1) / n
            u0, u1 = sorted((u + r * math.cos(a0), u + r * math.cos(a1))); zt = base + h + r * max(math.sin(a0), math.sin(a1)) * 0.55
            s.slab(axis, fixed, nrm, u0, u1, base + h, zt + 0.3, 0.14, s.trim)
        s.slab(axis, fixed, nrm, u - w / 2 - 0.35, u - w / 2, base, base + h, 0.16, s.trim)
        s.slab(axis, fixed, nrm, u + w / 2, u + w / 2 + 0.35, base, base + h, 0.16, s.trim)

    def slab(s, axis, fixed, nrm, u0, u1, z0, z1, d, m):
        """貼在牆面上、往外凸 d 的薄板"""
        if axis == 'x': y0, y1 = (fixed, fixed + d) if nrm > 0 else (fixed - d, fixed); return box(s.nm('s'), u0, u1, y0, y1, z0, z1, m)
        x0, x1 = (fixed, fixed + d) if nrm > 0 else (fixed - d, fixed); return box(s.nm('s'), x0, x1, u0, u1, z0, z1, m)

    def frame_rect(s, axis, fixed, nrm, u, w, z, h, t=0.12, d=0.1):
        for (u0, u1, z0, z1) in ((u - w / 2 - t, u - w / 2, z, z + h), (u + w / 2, u + w / 2 + t, z, z + h), (u - w / 2, u + w / 2, z + h - t, z + h), (u - 0.04, u + 0.04, z, z + h), (u - w / 2, u + w / 2, z + h * 0.62, z + h * 0.62 + 0.06)):
            s.slab(axis, fixed, nrm, u0, u1, z0, z1, d, s.frame)

    # ── 屋頂：寄棟（hip）、馬薩（mansard，下段陡、上段緩，陡坡上開老虎窗）、平頂 ──
    def roof_of(s, b, z):
        R = b.get('roof', {'type': 'hip'}); t = R.get('type', 'hip'); x0, x1, y0, y1 = b['x0'] - 0.4, b['x1'] + 0.4, b['y0'] - 0.4, b['y1'] + 0.4
        if t == 'flat': return
        if t == 'hip': return s.hip(x0, x1, y0, y1, z, R.get('rise', 4))
        # mansard
        inset, r1 = R.get('inset', 1.6), R.get('rise', 4.5)
        v = [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), (x0 + inset, y0 + inset, z + r1), (x1 - inset, y0 + inset, z + r1), (x1 - inset, y1 - inset, z + r1), (x0 + inset, y1 - inset, z + r1)]
        f = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        ob = mesh_obj(s.nm('mans'), v, f, s.roof); fix_normals(ob)
        s.hip(x0 + inset, x1 - inset, y0 + inset, y1 - inset, z + r1, R.get('top', 1.2), over=0)
        box(s.nm('crest'), x0 + inset - 0.2, x1 - inset + 0.2, y0 + inset - 0.2, y1 - inset + 0.2, z + r1 - 0.05, z + r1 + 0.18, s.trim)
        if R.get('cresting'): s.cresting(x0 + inset - 0.1, x1 - inset + 0.1, y0 + inset - 0.1, y1 - inset + 0.1, z + r1 + 0.18, R['cresting'])
        for (dx, dy, n) in ((0, 1, 'front'), (0, -1, 'back')) if R.get('dormers', True) else ():
            L = x1 - x0 - 2 * inset; nd = max(1, int(L // R.get('dormerBay', 6)))
            for i in range(nd):
                u = x0 + inset + (i + 0.5) * L / nd; yy = y1 - inset * 0.55 if dy > 0 else y0 + inset * 0.55
                s.dormer(u, yy, z + r1 * 0.3, dy, R.get('dormerW', 1.5), R.get('dormerH', 1.7), s.roof if R.get('dormerBody') == 'roof' else s.trim)

    def hip(s, x0, x1, y0, y1, z, rise, over=0.0):
        L, D = x1 - x0, y1 - y0; cy, cx = (y0 + y1) / 2, (x0 + x1) / 2
        if L >= D: h = (L - D) / 2; e, f2 = (cx - h, cy, z + rise), (cx + h, cy, z + rise); faces = [(0, 1, 5, 4), (1, 2, 5), (2, 3, 4, 5), (3, 0, 4)]
        else: h = (D - L) / 2; e, f2 = (cx, cy - h, z + rise), (cx, cy + h, z + rise); faces = [(0, 1, 4), (1, 2, 5, 4), (2, 3, 5), (3, 0, 4, 5)]
        ob = mesh_obj(s.nm('hip'), [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), e, f2], faces, s.roof); fix_normals(ob)

    def dormer(s, x, y, z, dy, w=1.5, h=1.7, body=None):
        d = 1.2 * dy; y0, y1 = sorted((y, y + d))
        box(s.nm('dorm'), x - w / 2, x + w / 2, y0, y1, z, z + h, body or s.trim)
        fy = y1 if dy > 0 else y0; g0, g1 = sorted((fy, fy + 0.04 * dy))
        box(s.nm('dg'), x - w / 2 + 0.25, x + w / 2 - 0.25, g0, g1, z + 0.25, z + h - 0.3, s.glass)
        v = [(x - w / 2 - 0.15, y0, z + h), (x + w / 2 + 0.15, y0, z + h), (x + w / 2 + 0.15, y1, z + h), (x - w / 2 - 0.15, y1, z + h), (x, y0, z + h + 0.8), (x, y1, z + h + 0.8)]
        ob = mesh_obj(s.nm('dr'), v, [(0, 1, 2, 3), (0, 4, 5, 3), (1, 2, 5, 4), (0, 1, 4), (3, 5, 2)], s.roof); fix_normals(ob)

    # ── 塔：方形馬薩圓頂（鐘形斷面）＋燈籠亭＋尖頂 ──
    def dome(s, d):
        x, y, z, hw, h = d['x'], d['y'], d['z'], d['half'], d['h']
        box(s.nm('drum'), x - hw, x + hw, y - hw, y + hw, z, z + d.get('drum', 2.0), s.wall)
        s.band(x - hw, x + hw, y - hw, y + hw, z + d.get('drum', 2.0) - 0.1, 0.5, 0.3)
        z0 = z + d.get('drum', 2.0) + 0.4; prof = []
        for i in range(9):
            t = i / 8; prof.append((z0 + h * t, hw * (1.02 - 0.82 * t ** 1.6) + 0.35 * math.sin(math.pi * t) * hw * 0.25))
        lathe_square(s.nm('dome'), x, y, prof, s.roof)
        for side in (-1, 1):                         # 圓窗（牛眼窗）
            for ax in ('x', 'y'):
                cx, cy = (x, y + side * hw * 0.93) if ax == 'x' else (x + side * hw * 0.93, y)
                if ax == 'x': box(s.nm('oe'), cx - 0.7, cx + 0.7, cy - 0.35, cy + 0.35, z0 + h * 0.18, z0 + h * 0.18 + 1.4, s.trim)
                else: box(s.nm('oe'), cx - 0.35, cx + 0.35, cy - 0.7, cy + 0.7, z0 + h * 0.18, z0 + h * 0.18 + 1.4, s.trim)
        zt = z0 + h; lt = d.get('lantern', hw * 0.28)
        box(s.nm('lant'), x - lt, x + lt, y - lt, y + lt, zt, zt + lt * 2.2, s.trim)
        lathe_square(s.nm('spire'), x, y, [(zt + lt * 2.2, lt * 1.15), (zt + lt * 2.4, lt * 1.15), (zt + lt * 4.2, 0.08)], s.metal)
        cylinder(s.nm('pole'), x, y, zt + lt * 4.0, zt + lt * 4.0 + d.get('finial', 2.5), 0.06, s.metal, seg=6)

    # ── 門廊：列柱＋簷部＋欄杆 ──
    def porch(s, p):
        x0, x1, y, dep, h = p['x0'], p['x1'], p['y'], p['depth'], p['h']; n = p.get('columns', 4); base = p.get('base', 0.9)
        if p.get('iron'):                         # 鑄鐵門廊：柱間上方加格子花飾（簡化成斜格薄板）
            for i in range(int((x1 - x0) / 0.35)):
                u = x0 + 0.2 + i * 0.35; ob = box(s.nm('lat'), -0.025, 0.025, -0.02, 0.02, -0.9, 0.9, s.metal); ob.location = (u, y + dep - 0.4, base + h - 1.0); ob.rotation_euler = (0, math.radians(45 if i % 2 else -45), 0)
        box(s.nm('pst'), x0 - 0.6, x1 + 0.6, y, y + dep + 2.5, 0, base * 0.66, s.base); box(s.nm('pst'), x0 - 0.6, x1 + 0.6, y, y + dep + 1.2, base * 0.66, base, s.base)
        for i in range(n):
            u = x0 + 0.5 + i * (x1 - x0 - 1) / (n - 1)
            cm = s.metal if p.get('iron') else s.trim; cr = 0.16 if p.get('iron') else 0.38
            cylinder(s.nm('col'), u, y + dep - 0.45, base + 0.35, base + h - 0.45, cr, cm, seg=14)
            box(s.nm('cb'), u - 0.55, u + 0.55, y + dep - 1.0, y + dep + 0.1, base, base + 0.35, s.trim)
            box(s.nm('cc'), u - 0.6, u + 0.6, y + dep - 1.05, y + dep + 0.15, base + h - 0.45, base + h, s.trim)
        box(s.nm('ent'), x0 - 0.3, x1 + 0.3, y, y + dep + 0.3, base + h, base + h + 1.1, s.trim)
        if p.get('balcony', True):
            for i in range(int((x1 - x0) / 0.5)): box(s.nm('bal'), x0 + i * 0.5, x0 + i * 0.5 + 0.18, y + dep + 0.05, y + dep + 0.23, base + h + 1.1, base + h + 2.0, s.trim)
            box(s.nm('rail'), x0 - 0.3, x1 + 0.3, y + dep - 0.05, y + dep + 0.3, base + h + 2.0, base + h + 2.2, s.trim)

    # ── 屋脊鐵飾（cresting）：馬薩屋頂平頂四周的鑄鐵欄，細柱＋上下橫桿＋尖頭 ──
    def cresting(s, x0, x1, y0, y1, z, h, step=0.45):
        for (a, b2, fixed, ax) in ((x0, x1, y0, 'x'), (x0, x1, y1, 'x'), (y0, y1, x0, 'y'), (y0, y1, x1, 'y')):
            n = max(2, int((b2 - a) / step))
            for i in range(n + 1):
                u = a + (b2 - a) * i / n; hh = h * (1.25 if i % 4 == 0 else 1)
                if ax == 'x': box(s.nm('cr'), u - 0.03, u + 0.03, fixed - 0.03, fixed + 0.03, z, z + hh, s.metal)
                else: box(s.nm('cr'), fixed - 0.03, fixed + 0.03, u - 0.03, u + 0.03, z, z + hh, s.metal)
            for zz in (z + 0.08, z + h * 0.72):
                if ax == 'x': box(s.nm('crr'), a, b2, fixed - 0.04, fixed + 0.04, zz, zz + 0.07, s.metal)
                else: box(s.nm('crr'), fixed - 0.04, fixed + 0.04, a, b2, zz, zz + 0.07, s.metal)

    # ── 正面山牆（pediment）：簷口上方的三角牆，白色框邊，中央圓窗 ──
    def gable(s, b, z, G):
        w, h, d = G['w'], G['h'], G.get('depth', 1.2); cx = (b['x0'] + b['x1']) / 2; y1 = b['y1'] + G.get('out', 0.1)
        v = [(cx - w / 2, y1, z), (cx + w / 2, y1, z), (cx, y1, z + h), (cx - w / 2, y1 - d, z), (cx + w / 2, y1 - d, z), (cx, y1 - d, z + h)]
        ob = mesh_obj(s.nm('gab'), v, [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], s.brickm if G.get('wall', b.get('wall')) == 'brick' else s.wall); fix_normals(ob)
        sl = math.atan2(h, w / 2); L = math.hypot(w / 2, h) + 0.3
        for sgn in (-1, 1):                         # 斜邊飾框
            ob = box(s.nm('gt'), -L / 2, L / 2, -0.25, 0.12, -0.12, 0.2, s.trim)
            ob.rotation_euler = (0, sgn * sl, 0); ob.location = (cx + sgn * w / 4, y1, z + h / 2 + 0.05)
        box(s.nm('gb'), cx - w / 2 - 0.2, cx + w / 2 + 0.2, y1 - 0.2, y1 + 0.15, z - 0.05, z + 0.25, s.trim)
        cylinder(s.nm('gocc'), cx, y1 + 0.02, z + h * 0.35 - 0.4, z + h * 0.35 + 0.4, 0.42, s.trim, seg=16).rotation_euler = (math.pi / 2, 0, 0)

    # ── 鐘塔：方形塔身（四面時鐘）＋四角錐尖頂＋避雷針 ──
    def tower(s, t):
        x, y, z, hw, h = t['x'], t['y'], t['z'], t['half'], t['h']
        box(s.nm('tb'), x - hw - 0.25, x + hw + 0.25, y - hw - 0.25, y + hw + 0.25, z, z + 0.5, s.trim)
        box(s.nm('tw'), x - hw, x + hw, y - hw, y + hw, z + 0.5, z + h, s.brickm if t.get('wall') == 'brick' else s.wall)
        for k in (0.5, h - 0.35): box(s.nm('tbd'), x - hw - 0.12, x + hw + 0.12, y - hw - 0.12, y + hw + 0.12, z + k, z + k + 0.3, s.trim)
        if t.get('clock', True):
            cm = mat('clock', (1, 1, 1), tex_clock('kit_clock'), (2 * hw * 0.7, 2 * hw * 0.7)); r = hw * 0.62; zc = z + 0.5 + (h - 0.5) * 0.55
            for (dx, dy) in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                if dy: v = [(x - r, y + dy * (hw + 0.03), zc - r), (x + r, y + dy * (hw + 0.03), zc - r), (x + r, y + dy * (hw + 0.03), zc + r), (x - r, y + dy * (hw + 0.03), zc + r)]
                else: v = [(x + dx * (hw + 0.03), y - r, zc - r), (x + dx * (hw + 0.03), y + r, zc - r), (x + dx * (hw + 0.03), y + r, zc + r), (x + dx * (hw + 0.03), y - r, zc + r)]
                ob = mesh_obj(s.nm('clk'), v, [(0, 1, 2, 3)], cm); fix_normals(ob)
                s.quad_uv(ob, (dx, dy), (x, y, zc), r)
                ob['keep_uv'] = True
        zt = z + h; sp = t.get('spire', 4.0)
        lathe_square(s.nm('sp'), x, y, [(zt, hw + 0.35), (zt + 0.3, hw + 0.35), (zt + sp * 0.35, hw * 0.55), (zt + sp, 0.06)], s.roof)
        cylinder(s.nm('rod'), x, y, zt + sp - 0.2, zt + sp + t.get('finial', 1.8), 0.05, s.metal, seg=6)

    @staticmethod
    def quad_uv(ob, n, c, r):
        """牆面上的方形整張貼圖，從外面看不左右顛倒（用 bmesh 建 UV 層，與 world_uv 同名，合併時才不會掉）
        n：朝外的水平方向 (dx, dy)；c：中心；r：半邊長"""
        import bmesh
        me = ob.data; bm = bmesh.new(); bm.from_mesh(me); uvl = bm.loops.layers.uv.verify()
        rx, ry = -n[1], n[0]                          # 從外面看的「右」（面向 −n 時的右手邊）
        for f in bm.faces:
            for l in f.loops:
                p = l.vert.co; l[uvl].uv = (((p.x - c[0]) * rx + (p.y - c[1]) * ry) / (2 * r) + 0.5, (p.z - c[2]) / (2 * r) + 0.5)
        bm.to_mesh(me); bm.free()

    # ── 雨庇長廊（veranda）：沿立面的單坡鋼浪板屋頂、鑄鐵柱與斜撐、簷口垂飾 ──
    def veranda(s, v):
        x0, x1, yf, dep, h, side = v['x0'], v['x1'], v['y'], v['depth'], v['h'], v.get('side', 'front')
        sg = 1 if side == 'front' else -1; drop = v.get('drop', 0.8)
        y_in, y_out = yf, yf + sg * dep
        pts = [(x0, y_in, h + drop), (x1, y_in, h + drop), (x1, y_out, h), (x0, y_out, h)]
        for dz, m in ((0.0, s.roof), (-0.08, s.frame)):
            ob = mesh_obj(s.nm('vr'), [(a, b2, c + dz) for a, b2, c in pts], [(0, 1, 2, 3)], m); fix_normals(ob)
        box(s.nm('vf'), x0, x1, *sorted((y_out - sg * 0.05, y_out + sg * 0.05)), h - 0.45, h + 0.05, s.trim)          # 簷口垂飾板
        bay = v.get('bay', 5.5); n = max(1, round((x1 - x0) / bay))
        for i in range(n + 1):
            u = x0 + (x1 - x0) * i / n; yc = y_out - sg * 0.35
            cylinder(s.nm('vc'), u, yc, 0, h, 0.11, s.metal, seg=8)
            box(s.nm('vcb'), u - 0.2, u + 0.2, yc - 0.2, yc + 0.2, 0, 0.35, s.metal)
            br = box(s.nm('vbr'), -0.04, 0.04, -dep * 0.33, 0, -0.04, 0.04, s.metal)                          # 斜撐
            br.location = (u, yc, h - 0.65); br.rotation_euler = (sg * math.radians(-40), 0, 0)
            if side == 'front' or True: br.scale = (1, 1 if sg > 0 else -1, 1)

    def build(s):
        for b in s.spec['blocks']: s.block(b)
        for t in s.spec.get('towers', []): s.tower(t)
        for v in s.spec.get('verandas', []): s.veranda(v)
        for d in s.spec.get('domes', []): s.dome(d)
        if s.spec.get('porch'): s.porch(s.spec['porch'])


def preview(path):
    """Cycles CPU 算一張預覽（無頭環境也能跑）：西南上空斜看正面"""
    import bpy
    from mathutils import Vector
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720; sc.render.film_transparent = False
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.62, 0.72, 0.85, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
    bpy.ops.object.light_add(type='SUN', rotation=(math.radians(50), 0, math.radians(-35))); bpy.context.active_object.data.energy = 4
    bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, -0.01)); g = bpy.context.active_object; g.data.materials.append(mat('ground', (0.32, 0.33, 0.30)))
    objs = [o for o in bpy.data.objects if o.type == 'MESH' and o != g]
    lo = Vector((min(v[0] for o in objs for v in o.bound_box), min(v[1] for o in objs for v in o.bound_box), 0)); hi = Vector((max(v[0] for o in objs for v in o.bound_box), max(v[1] for o in objs for v in o.bound_box), max(v[2] for o in objs for v in o.bound_box)))
    c = (lo + hi) / 2; R = (hi - lo).length
    bpy.ops.object.camera_add(location=(c.x - R * 0.55, c.y + R * 0.95, R * 0.42)); cam = bpy.context.active_object
    cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = 35; sc.camera = cam
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)
    # 正立面正投影：與 1/200 立面圖、拉正後的老照片直接疊圖比對
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = max(hi.x - lo.x, hi.z * 16 / 9) * 1.08
    cam.location = (c.x, hi.y + 200, hi.z / 2); cam.rotation_euler = (math.radians(90), 0, math.radians(180))
    sc.render.filepath = path.replace('.png', '-front.png'); bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    spec = json.load(open(args[0], encoding='utf-8')); reset()
    Kit(spec).build()
    out = os.path.join(MODELS, spec['id'] + '.glb')
    if '--no-preview' not in sys.argv:
        import bpy
        pv = os.path.join(HERE, '_preview', spec['id'] + '.png'); os.makedirs(os.path.dirname(pv), exist_ok=True)
        export(out)                                     # export 會把網格合併；預覽在合併後再加燈光地面
        preview(pv); print('預覽：', pv)
    else: export(out)
    print('完成：', out)
