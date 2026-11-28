# 臺北府城五城門（清代閩南式、1966 年改建的北方宮殿式）。
# 執行：python3 tools/blender/taipei_gates.py（需 pip install bpy）→ public/models/tpe-gate-*.glb
#
# 座標：原點在城台中心、地面高 0；x 沿城牆（立面寬）、Blender +Y（＝網頁本地 -z）朝城外。
# 時代層 model 圖層的 rot 給「立面長軸方位」，正面就會朝城外。
#
# 依據（見 docs/epochs.md「臺北府城六時代」）：
#   城台平面尺寸取 OSM 城門輪廓外接矩形（北門 way 238316480、東門 209580573、小南門 246651384；
#   南門 245993047 含外圍台座，城台另依照片縮小；西門無現存，依照片比例推估）。
#   高度以照片中的人（約 1.6 m）與門洞比例推估。
#   清代外形：北門單簷碉堡式（現存原貌）；東門、南門、西門為重簷碉堡式（日治初期照片：封閉城樓、
#   正面中央圓窗、兩側方窗、上層小歇山頂）；小南門為開敞式城樓、燕尾脊（1896 照片）。
#   1966 改建：東門、南門、小南門城台保留，上方改成白色雉堞＋紅柱開敞殿身＋綠琉璃瓦歇山頂、黃色脊飾。
import sys, os, math, random
sys.path.insert(0, os.path.dirname(__file__))
from common import reset, mat, mesh_obj, box, arch_outline, prism_on_face, fix_normals, boolean_cut, export, TEX_DIR, tex_blocks, tex_stripes
import bpy
from PIL import Image, ImageDraw

OUT_DIR = os.path.join(os.path.dirname(__file__), '../../public/models')

def C(h):
    h = h.lstrip('#'); return tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))

def save(im, name):
    p = os.path.join(TEX_DIR, name + '.png'); im.save(p); return p

def tex_tiles(name, base, size=256, rows=8):
    """筒瓦：直向瓦壟（u 沿簷口、v 沿坡面）"""
    im = Image.new('RGB', (size, size), tuple(int(v * 0.62) for v in base)); d = ImageDraw.Draw(im); w = size // rows
    for i in range(rows):
        x = i * w; d.rectangle([x + 2, 0, x + w - 3, size], fill=base)
        d.rectangle([x + w // 2 - 2, 0, x + w // 2 + 1, size], fill=tuple(min(255, int(v * 1.18)) for v in base))
    return save(im, name)

def tex_brackets(name):
    """斗栱彩畫帶：青綠底、金色線框"""
    S = 256; im = Image.new('RGB', (S, 64), (38, 84, 88)); d = ImageDraw.Draw(im)
    for x in range(0, S, 32):
        d.rectangle([x + 3, 8, x + 28, 56], outline=(196, 160, 72), width=2); d.ellipse([x + 10, 22, x + 21, 42], fill=(64, 120, 150))
    d.rectangle([0, 0, S, 5], fill=(150, 40, 34)); d.rectangle([0, 59, S, 64], fill=(150, 40, 34))
    return save(im, name)

def materials():
    M = {}
    M['stone'] = mat('stone', tex=tex_blocks('tpe_stone', (126, 122, 112), bw=96, bh=48, seed=8), scale=(3.2, 1.6), rough=0.95)
    M['stone_dark'] = mat('stone_dark', tex=tex_blocks('tpe_stone_dk', (92, 90, 86), bw=96, bh=48, seed=9), scale=(3.2, 1.6), rough=0.95)
    M['red'] = mat('red_plaster', C('#8f3a2a'), rough=0.9)          # 北門城樓紅磚牆（今貌、上色照片）
    M['plaster'] = mat('grey_plaster', C('#b9b2a2'), rough=0.9)     # 東、南、西門城樓灰白牆（日治照片）
    M['dark'] = mat('opening', C('#1d1a18'), rough=1)
    M['tile_q'] = mat('tile_qing', tex=tex_tiles('tpe_tile_q', (92, 82, 74)), scale=(1.6, 1.6), rough=0.8)
    M['ridge_q'] = mat('ridge_qing', C('#6f5e52'), rough=0.8)
    M['wood'] = mat('wood', C('#5b3a2a'), rough=0.8)
    M['tile_g'] = mat('tile_green', tex=tex_tiles('tpe_tile_g', (78, 150, 98)), scale=(1.6, 1.6), rough=0.35)
    M['ridge_y'] = mat('ridge_yellow', C('#c9962e'), rough=0.4, metal=0.1)
    M['col'] = mat('column_red', C('#9a2b22'), rough=0.6)
    M['white'] = mat('parapet_white', C('#ecebe4'), rough=0.85)
    M['band'] = mat('bracket_band', tex=tex_brackets('tpe_band'), scale=(3.0, 0.75), rough=0.7)
    M['inner'] = mat('inner_wall', C('#b59b6e'), rough=0.9)
    M['plaque'] = mat('plaque', C('#7a2a1e'), rough=0.6)
    for m in M.values(): m.use_backface_culling = False
    return M

# ── 屋頂：歇山（四坡＋山花），簷角起翹 ──
def xieshan(name, x0, x1, y0, y1, z, rise, m, overhang=1.0, lift=0.8, gable=0.45, n=12):
    x0 -= overhang; x1 += overhang; y0 -= overhang; y1 += overhang
    L, D = x1 - x0, y1 - y0; cy = (y0 + y1) / 2; cx = (x0 + x1) / 2
    zr = z + rise; ex, fx = cx - (L - D) / 2 * 1.0 - D * 0.12, cx + (L - D) / 2 + D * 0.12   # 正脊比四坡頂長一些（歇山）
    up = lambda t: lift * abs(t) ** 2.4                                                     # t∈[-1,1]，簷角起翹
    eave = lambda x, y, t: (x, y, z + up(t))
    verts, faces = [], []
    def strip(eaves, ridge):
        b = len(verts); verts.extend(eaves); verts.extend(ridge); k = len(eaves)
        for i in range(k - 1): faces.append((b + i, b + i + 1, b + k + i + 1, b + k + i))
    xs = [x0 + (x1 - x0) * i / n for i in range(n + 1)]
    ts = [-1 + 2 * i / n for i in range(n + 1)]
    strip([eave(x, y0, t) for x, t in zip(xs, ts)], [(min(max(x, ex), fx), cy, zr) for x in xs])           # 後坡
    strip([eave(x, y1, t) for x, t in zip(reversed(xs), reversed(ts))], [(min(max(x, ex), fx), cy, zr) for x in reversed(xs)])  # 前坡
    ys = [y0 + (y1 - y0) * i / n for i in range(n + 1)]
    strip([eave(x1, y, t) for y, t in zip(ys, ts)], [(fx, cy, zr)] * (n + 1))                              # 右山
    strip([eave(x0, y, t) for y, t in zip(reversed(ys), reversed(ts))], [(ex, cy, zr)] * (n + 1))          # 左山
    ob = mesh_obj(name, verts, faces, m)
    # 山花（垂直三角）
    sl = rise / (D / 2); g = D / 2 * gable
    for gx, sgn in ((ex + 0.05, 1), (fx - 0.05, -1)):
        mesh_obj(name + '_gable', [(gx, cy - g, zr - g * sl), (gx, cy + g, zr - g * sl), (gx, cy, zr)], [(0, 1, 2)], m)
    return ob, (ex, fx, cy, zr, y0, y1, x0, x1, z)

def ridge_swallow(name, ex, fx, cy, zr, m, h=0.55, horn=1.6, curl=1.3):
    """閩南燕尾脊：正脊兩端向外上翹分叉"""
    box(name, ex, fx, cy - 0.18, cy + 0.18, zr - 0.05, zr + h, m)
    for x, s in ((ex, -1), (fx, 1)):
        steps = 6
        for i in range(steps):
            a, b = i / steps, (i + 1) / steps
            xa, xb = x + s * horn * a, x + s * horn * b
            za, zb = zr + h * 0.5 + curl * a ** 2, zr + h * 0.5 + curl * b ** 2
            for dy in (-0.16, 0.16):
                v = [(xa, cy + dy - 0.1, za - 0.25), (xb, cy + dy - 0.1, zb - 0.22), (xb, cy + dy + 0.1, zb - 0.22), (xa, cy + dy + 0.1, za - 0.25),
                     (xa, cy + dy - 0.1, za + 0.2), (xb, cy + dy - 0.1, zb + 0.18), (xb, cy + dy + 0.1, zb + 0.18), (xa, cy + dy + 0.1, za + 0.2)]
                o = mesh_obj(name + '_horn', v, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m); fix_normals(o)

def ridge_palace(name, ex, fx, cy, zr, m, h=0.7):
    """宮殿式：直正脊＋兩端鴟吻"""
    box(name, ex, fx, cy - 0.25, cy + 0.25, zr - 0.05, zr + h, m)
    for x, s in ((ex, -1), (fx, 1)):
        box(name + '_wen', x - 0.45, x + 0.45, cy - 0.3, cy + 0.3, zr, zr + h + 1.2, m)
        box(name + '_wen2', x + s * 0.2 - 0.35, x + s * 0.2 + 0.35, cy - 0.28, cy + 0.28, zr + h + 1.0, zr + h + 1.8, m)

def eave_ornaments(name, info, m, k=0.9):
    """宮殿式簷角走獸（以小方塊示意）"""
    ex, fx, cy, zr, y0, y1, x0, x1, z = info
    for (cx, cyy) in ((x0, y0), (x1, y0), (x0, y1), (x1, y1)):
        box(name, cx - 0.25, cx + 0.25, cyy - 0.25, cyy + 0.25, z + 0.8, z + 0.8 + k, m)

# ── 城台（含門洞）──
def platform(W, D, H, M, arch_w=4.0, arch_h=2.8, m='stone'):
    base = box('base', -W / 2, W / 2, -D / 2, D / 2, 0, H, M[m])
    cut = prism_on_face('arch', arch_outline(arch_w, arch_h, n=14, z0=-0.5), ((0, D / 2 + 1), (1, 0), (0, -1)), D + 2, M['dark'])
    boolean_cut(base, [cut])
    # 門洞內壁暗色（薄片）與拱圈石
    prism_on_face('arch_ring', [(x * 1.12, z * 1.04 + 0.02) for x, z in arch_outline(arch_w, arch_h, n=14)], ((0, D / 2 + 0.06), (1, 0), (0, -1)), 0.05, M['stone_dark'])
    prism_on_face('arch_ring_b', [(x * 1.12, z * 1.04 + 0.02) for x, z in arch_outline(arch_w, arch_h, n=14)], ((0, -D / 2 - 0.06), (1, 0), (0, 1)), 0.05, M['stone_dark'])
    return base

def openings(y, W, z0, h, M, face=1, round_r=0.8, side=True):
    """碉堡城樓正面：中央圓窗、兩側方窗（深色嵌片）"""
    import bmesh
    n = 20; ring = [(round_r * math.cos(a * 2 * math.pi / n), z0 + h * 0.55 + round_r * math.sin(a * 2 * math.pi / n)) for a in range(n)]
    prism_on_face('oc', ring, ((0, y), (face, 0), (0, face)), 0.06, M['dark'])
    if side:
        for u in (-W * 0.3, W * 0.3):
            prism_on_face('os', [(u - 0.55, z0 + h * 0.3), (u + 0.55, z0 + h * 0.3), (u + 0.55, z0 + h * 0.75), (u - 0.55, z0 + h * 0.75)], ((0, y), (face, 0), (0, face)), 0.06, M['dark'])

def plaque(y, z, w, M, face=1):
    prism_on_face('plaque', [(-w / 2, z), (w / 2, z), (w / 2, z + 0.9), (-w / 2, z + 0.9)], ((0, y), (face, 0), (0, face)), 0.12, M['plaque'])

def parapet_qing(W, D, H, M, inset=0.0):
    """清代城台頂女兒牆（低矮磚牆）"""
    t = 0.45; h = 1.0
    for (a, b, c, d) in ((-W / 2, W / 2, D / 2 - t, D / 2), (-W / 2, W / 2, -D / 2, -D / 2 + t), (-W / 2, -W / 2 + t, -D / 2, D / 2), (W / 2 - t, W / 2, -D / 2, D / 2)):
        box('parapet', a, b, c, d, H, H + h, M['stone'])

# ── 清代碉堡式（北門單簷；東、南、西門重簷）──
def qing_fort(W, D, H, M, wall='red', fw=None, fd=None, fh=5.0, double=False, roof_rise=3.2, arch=(4.0, 2.8)):
    platform(W, D, H, M, *arch)
    fw = fw or W - 1.6; fd = fd or D - 3.0
    y1 = D / 2 - 0.4; y0 = y1 - fd          # 城樓正面幾乎貼齊城台外緣（照片）
    parapet_qing(W, D, H, M)
    box('fort', -fw / 2, fw / 2, y0, y1, H, H + fh, M[wall])
    openings(y1 + 0.01, fw, H, fh, M, 1)
    openings(y0 - 0.01, fw, H, fh, M, -1)
    plaque(y1 + 0.01, H - 1.4, 3.2, M)
    _, info = xieshan('roof1', -fw / 2, fw / 2, y0, y1, H + fh, roof_rise if not double else roof_rise * 0.55, M['tile_q'], overhang=1.1, lift=0.7)
    ex, fx, cy, zr = info[:4]
    if not double:
        ridge_swallow('ridge', ex, fx, cy, zr, M['ridge_q'])
        return
    # 重簷：下簷之上再起一層較小的閣樓與歇山頂
    z2 = H + fh + roof_rise * 0.35; aw, ad, ah = fw * 0.62, fd * 0.6, 2.2
    box('attic', -aw / 2, aw / 2, cy - ad / 2, cy + ad / 2, z2 - 0.5, z2 + ah, M[wall])
    for u in [-aw * 0.3 + aw * 0.6 * i / 3 for i in range(4)]:
        prism_on_face('aw', [(u - 0.35, z2 + 0.6), (u + 0.35, z2 + 0.6), (u + 0.35, z2 + 1.5), (u - 0.35, z2 + 1.5)], ((0, cy + ad / 2 + 0.01), (1, 0), (0, 1)), 0.05, M['dark'])
    _, info2 = xieshan('roof2', -aw / 2, aw / 2, cy - ad / 2, cy + ad / 2, z2 + ah, roof_rise * 0.8, M['tile_q'], overhang=1.0, lift=0.75)
    ridge_swallow('ridge2', *info2[:4], M['ridge_q'])

# ── 清代開敞式（小南門）──
def qing_pavilion(W, D, H, M, arch=(3.4, 2.4)):
    platform(W, D, H, M, *arch)
    # 城台上的欄杆矮牆（正面）與兩側登城步道矮牆
    hw, hd = W * 0.42, D * 0.36
    box('rail_f', -hw - 0.6, hw + 0.6, D / 2 - 1.0, D / 2 - 0.6, H, H + 1.1, M['plaster'])
    box('rail_b', -hw - 0.6, hw + 0.6, -D / 2 + 0.6, -D / 2 + 1.0, H, H + 1.1, M['plaster'])
    box('room', -hw * 0.55, hw * 0.55, -hd * 0.6, hd * 0.6, H, H + 3.0, M['plaster'])     # 城樓內的小室
    for u in (-hw * 0.2, hw * 0.2):
        prism_on_face('door', [(u - 0.45, H), (u + 0.45, H), (u + 0.45, H + 2.1), (u - 0.45, H + 2.1)], ((0, hd * 0.6 + 0.01), (1, 0), (0, 1)), 0.05, M['dark'])
    ch = 3.3
    for x in [-hw + 2 * hw * i / 4 for i in range(5)]:
        for y in (-hd, hd):
            cyl(x, y, H, H + ch, 0.22, M['wood'])
    for y in [-hd + 2 * hd * i / 3 for i in (1, 2)]:
        for x in (-hw, hw): cyl(x, y, H, H + ch, 0.22, M['wood'])
    box('beam', -hw - 0.3, hw + 0.3, -hd - 0.3, hd + 0.3, H + ch, H + ch + 0.5, M['wood'])
    _, info = xieshan('roof', -hw, hw, -hd, hd, H + ch + 0.4, 2.6, M['tile_q'], overhang=1.4, lift=1.0)
    ridge_swallow('ridge', *info[:4], M['ridge_q'], horn=1.4, curl=1.5)

def cyl(x, y, z0, z1, r, m, seg=10):
    v = []
    for z in (z0, z1):
        for i in range(seg): a = i / seg * 2 * math.pi; v.append((x + r * math.cos(a), y + r * math.sin(a), z))
    f = [tuple(range(seg - 1, -1, -1)), tuple(range(seg, 2 * seg))]
    for i in range(seg): j = (i + 1) % seg; f.append((i, j, seg + j, seg + i))
    return mesh_obj('col', v, f, m)

# ── 1966 北方宮殿式（東門、南門、小南門）──
def palace(W, D, H, M, hall_w=None, hall_d=None, ch=4.2, rise=4.0, arch=(4.0, 2.8)):
    platform(W, D, H, M, *arch)
    # 白色雉堞：城台頂一圈，正面中央留匾
    box('cap', -W / 2 - 0.15, W / 2 + 0.15, -D / 2 - 0.15, D / 2 + 0.15, H, H + 0.35, M['white'])
    t = 0.5; ph = 1.1; mw = 1.4; gap = 1.6
    def merlons(a, b, y, horiz=True):
        L = b - a; k = max(1, int(L // (mw + gap)))
        box('par', a if horiz else y - t / 2, b if horiz else y + t / 2, y - t / 2 if horiz else a, y + t / 2 if horiz else b, H + 0.35, H + 0.35 + ph * 0.55, M['white'])
        for i in range(k + 1):
            c = a + (L) * i / k
            if horiz: box('mer', c - mw / 2, c + mw / 2, y - t / 2, y + t / 2, H + 0.35, H + 0.35 + ph * 1.25, M['white'])
            else: box('mer', y - t / 2, y + t / 2, c - mw / 2, c + mw / 2, H + 0.35, H + 0.35 + ph * 1.25, M['white'])
    merlons(-W / 2 + 0.3, W / 2 - 0.3, D / 2 - 0.25); merlons(-W / 2 + 0.3, W / 2 - 0.3, -D / 2 + 0.25)
    merlons(-D / 2 + 0.3, D / 2 - 0.3, -W / 2 + 0.25, False); merlons(-D / 2 + 0.3, D / 2 - 0.3, W / 2 - 0.25, False)
    plaque(D / 2 + 0.01, H - 0.2, min(4.2, W * 0.25), M)
    box('plaque_frame', -min(4.2, W * 0.25) / 2 - 0.15, min(4.2, W * 0.25) / 2 + 0.15, D / 2 - 0.2, D / 2 + 0.02, H - 0.35, H + 0.85, M['ridge_y'])
    hw = (hall_w or W * 0.72) / 2; hd = (hall_d or D * 0.62) / 2; z = H + 0.35
    box('hall_floor', -hw - 0.6, hw + 0.6, -hd - 0.6, hd + 0.6, z, z + 0.3, M['white'])
    box('hall_wall', -hw + 1.2, hw - 1.2, -hd + 1.0, hd - 1.0, z + 0.3, z + ch, M['inner'])
    nx = max(4, int(round(hw * 2 / 2.6)))
    for i in range(nx + 1):
        x = -hw + 2 * hw * i / nx
        for y in (-hd, hd): cyl(x, y, z + 0.3, z + 0.3 + ch, 0.3, M['col'])
    for y in [-hd + 2 * hd * i / 3 for i in (1, 2)]:
        for x in (-hw, hw): cyl(x, y, z + 0.3, z + 0.3 + ch, 0.3, M['col'])
    zb = z + 0.3 + ch
    box('band', -hw - 0.4, hw + 0.4, -hd - 0.4, hd + 0.4, zb, zb + 1.2, M['band'])
    _, info = xieshan('roof', -hw - 0.4, hw + 0.4, -hd - 0.4, hd + 0.4, zb + 1.1, rise, M['tile_g'], overhang=2.2, lift=1.1, gable=0.5)
    ridge_palace('ridge', *info[:4], M['ridge_y'])
    eave_ornaments('beast', info, M['ridge_y'])

def wengcheng_note(): pass  # 甕城由時代層以 wall 圖層畫（隨年代拆除），不在模型內

GATES = {
    # 名稱: (函式, 參數)
    'tpe-gate-beimen':         lambda M: qing_fort(15.0, 11.4, 6.2, M, wall='red', fh=5.2, roof_rise=3.0, arch=(3.8, 2.7)),
    'tpe-gate-dongmen-qing':   lambda M: qing_fort(17.6, 13.5, 6.4, M, wall='plaster', fh=4.6, double=True, roof_rise=3.4),
    'tpe-gate-nanmen-qing':    lambda M: qing_fort(21.0, 15.0, 6.8, M, wall='plaster', fh=5.0, double=True, roof_rise=3.6, arch=(4.2, 3.0)),
    'tpe-gate-ximen-qing':     lambda M: qing_fort(17.0, 13.0, 6.4, M, wall='plaster', fh=4.6, double=True, roof_rise=3.4),
    'tpe-gate-xiaonanmen-qing': lambda M: qing_pavilion(13.5, 12.5, 5.8, M),
    'tpe-gate-dongmen-1966':   lambda M: palace(17.6, 13.5, 6.4, M),
    'tpe-gate-nanmen-1966':    lambda M: palace(21.0, 15.0, 6.8, M, arch=(4.2, 3.0), rise=4.4, ch=4.4),
    'tpe-gate-xiaonanmen-1966': lambda M: palace(13.5, 12.5, 5.8, M, hall_w=10.4, hall_d=8.0, ch=3.8, rise=3.4, arch=(3.4, 2.4)),
}

if __name__ == '__main__':
    only = [a for a in sys.argv[1:] if a in GATES]
    for name, fn in GATES.items():
        if only and name not in only: continue
        reset(); M = materials(); fn(M)
        export(os.path.join(OUT_DIR, name + '.glb')); print('→', name)
