# 臺北公會堂（1936 落成，今中山堂）可拆層解剖模型＋1945 周邊街廓版。
# 用法：python3 tools/blender/zhongshan_hall_1936.py          → public/models/zhongshan-hall-1936.glb（建物本身）
#       python3 tools/blender/zhongshan_hall_1936.py --site   → public/models/zhongshan-hall-1945-site.glb（加前廣場與周邊街廓）
#
# 依據（2026-12-06 第二版，照原設計圖重做）：
#   平面：《臺灣建築會誌》刊載的壹階／貳階平面圖與正面立面圖（使用者提供）。量法：1F 平面放大圖每像素約 0.088 m，
#         主體長約 95 m（前後）、寬約 44 m，一樓樓地板 4,104 m² 對得上。
#   配置（前→後）：白色車寄（三連拱，汽車可穿過）→ 前棟（二樓貴賓室，今堡壘廳，車寄頂是露臺）→ 廣間（大廳）
#         → 大集會室（今中正廳，一樓觀眾席＋二樓前段看台）→ 舞臺 → 後臺 → 後棟（一樓一般食堂、二三樓挑高大食堂＝今光復廳，
#         1945/10/25 受降典禮在這裡）→ 最後面凸出的配膳間；右後方一層廚房附屬棟、左側有附屬棟與雨庇。
#   量體高度：照立面比例（正面寬 44 m）：大會堂山牆肩 17 m、山尖約 19.7 m；兩側階梯塔 15.1 m、外側 14.4 m；
#         前棟 8.7～9.4 m；車寄 5.2 m。大會堂上是前後向的長斜屋頂（剖視圖、1990 年代空拍都看得到）。
#   外觀：淡綠色面磚、一樓灰色石材基座、正面六拱窗＋六圓窗、兩側圓形飾徽（明信片 No.99、1945 照片）。
#   周邊（--site，可信度 C）：1945 美軍航照。正面朝東，前面是大廣場（今中山堂廣場），廣場東邊以弧形收邊接到延平南路方向；
#         後面（西）是中華路與縱貫鐵路、行道樹；北邊有一棟大型兩層官署建物，南、東是兩層街屋。
# 座標：公尺；建模時 +Y＝正面（東），+X＝南；匯出前整個轉 180°，成品正面朝 −Y（網頁 +z，檢視器預設看得到正面）。
# 標籤座標（buildings.json anatomy.labels.at）是成品座標＝建模座標的 (−x, −y, z)。
# 物件群組命名（網頁靠名字分層）：shell_L1…L4（外殼，可透視）、in_L1…L4（內部）、site（周邊，不分層）。
# L1＝一樓 0–6 m、L2＝6–10.6、L3＝10.6–15、L4＝15 以上與屋頂。
import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
import bpy
from mathutils import Matrix
from common import reset, mat, box, mesh_obj, fix_normals, prism_on_face, arch_outline, boolean_cut, cylinder, world_uv, tex_blocks, hip_roof, TEX_DIR
from PIL import Image, ImageDraw, ImageFilter
import random

SITE = '--site' in sys.argv
OUT = os.path.join(os.path.dirname(__file__), '../../public/models/' + ('zhongshan-hall-1945-site.glb' if SITE else 'zhongshan-hall-1936.glb'))
BANDS = [(0, 6), (6, 10.6), (10.6, 15), (15, 99)]
F2, F3 = 6.0, 10.6          # 二樓、三樓樓板
reset()

def tex_tile(name, base, size=(256, 256), tw=16, th=8, seed=4):
    """面磚：小長方磚、細縫"""
    r = random.Random(seed); im = Image.new('RGB', size, tuple(int(v * .82) for v in base)); d = ImageDraw.Draw(im)
    for j, y in enumerate(range(0, size[1], th)):
        off = (tw // 2) * (j % 2)
        for x in range(-tw, size[0] + tw, tw):
            k = r.uniform(.93, 1.07); d.rectangle([x + off + 1, y + 1, x + off + tw - 1, y + th - 1], fill=tuple(min(255, int(v * k)) for v in base))
    p = os.path.join(TEX_DIR, name + '.png'); im.filter(ImageFilter.GaussianBlur(.4)).save(p); return p

GREEN = mat('green_tile', (1, 1, 1), tex_tile('zsh_green', (128, 152, 120)), (1.6, .8))
STONE = mat('stone_base', (1, 1, 1), tex_blocks('zsh_stone', (168, 166, 160), bw=128, bh=48), (2.4, 1.0))
WHITE = mat('porch_white', (.8, .78, .72), rough=.8)
TRIM = mat('trim', (.82, .8, .74), rough=.7)
GLASS = mat('glass', (.05, .07, .09), rough=.2, metal=.3)
ROOF = mat('roof_slate', (.17, .18, .19), rough=.85)
FLAT = mat('roof_flat', (.4, .39, .36), rough=.9)
FLOOR = mat('floor_wood', (.5, .36, .22), rough=.7)
TILEF = mat('floor_tile', (.66, .62, .55), rough=.6)
SEAT = mat('seat_red', (.45, .1, .08), rough=.8)
STAGE = mat('stage_wood', (.36, .22, .12), rough=.6)
CURTAIN = mat('curtain', (.5, .08, .08), rough=.9)
GOLD = mat('frame_gold', (.62, .5, .26), rough=.4, metal=.6)
COL = mat('column_white', (.86, .84, .78), rough=.6)
TABLE = mat('table_cloth', (.9, .89, .85), rough=.8)
PART = mat('partition', (.82, .8, .74), rough=.85)
CEIL = mat('ceiling', (.9, .88, .82), rough=.9)
RUST = mat('medallion', (.55, .22, .12), rough=.6)

def lvl(z):
    for i, (a, b) in enumerate(BANDS):
        if a <= z < b: return i + 1
    return 4

def tag(ob, kind, z=None):
    if kind == 'site': ob['grp'] = 'site'; return ob
    ob['grp'] = f"{kind}_L{lvl(z if z is not None else (min(v.co.z for v in ob.data.vertices) + max(v.co.z for v in ob.data.vertices)) / 2)}"
    return ob

def shell(name, x0, x1, y0, y1, z0, z1, m=None, t=.45, sides='nsew', base=4.0):
    """外牆：依樓層帶切段的四面牆（中空，才看得到內部）；綠色面磚牆一樓 base 高度以下是石材基座"""
    m = m or GREEN
    for a, b in BANDS:
        za, zb = max(z0, a), min(z1, b)
        if zb <= za: continue
        segs = [(za, zb, m)]
        if m is GREEN and za < base < zb: segs = [(za, base, STONE), (base, zb, GREEN)]
        elif m is GREEN and zb <= base: segs = [(za, zb, STONE)]
        for (c0, c1, mt) in segs:
            if 'n' in sides: tag(box(f'{name}_n{a}', x0, x1, y1 - t, y1, c0, c1, mt), 'shell', za)
            if 's' in sides: tag(box(f'{name}_s{a}', x0, x1, y0, y0 + t, c0, c1, mt), 'shell', za)
            if 'w' in sides: tag(box(f'{name}_w{a}', x0, x0 + t, y0 + t, y1 - t, c0, c1, mt), 'shell', za)
            if 'e' in sides: tag(box(f'{name}_e{a}', x1 - t, x1, y0 + t, y1 - t, c0, c1, mt), 'shell', za)

def cap(name, x0, x1, y0, y1, z, flat=True):
    """女兒牆壓頂＋平屋頂"""
    w = .6
    for k, (a0, a1, b0, b1) in enumerate(((x0 - .2, x1 + .2, y0 - .2, y0 + w), (x0 - .2, x1 + .2, y1 - w, y1 + .2),
                                          (x0 - .2, x0 + w, y0 + w, y1 - w), (x1 - w, x1 + .2, y0 + w, y1 - w))):
        tag(box(f'{name}_cap{k}', a0, a1, b0, b1, z, z + .5, TRIM), 'shell', z)
    if flat: tag(box(name + '_roof', x0 + .3, x1 - .3, y0 + .3, y1 - .3, z - .35, z - .15, FLAT), 'shell', z)

def slab(name, x0, x1, y0, y1, z, m, kind='in', th=.25):
    return tag(box(name, x0, x1, y0, y1, z - th, z, m), kind, z + .01)

# 窗：正面（+Y 面，在 y 平面外 6 cm）、側面（±X 面）
def win_y(name, cx, y, z0, w, h, arch=False, kind='shell'):
    o = prism_on_face(name, arch_outline(w, h - w / 2, 8, cx, z0) if arch else [(cx - w / 2, z0), (cx + w / 2, z0), (cx + w / 2, z0 + h), (cx - w / 2, z0 + h)],
                      ((0, y), (1, 0), (0, 1)), .06, GLASS); return tag(o, kind, z0 + h / 2)

def win_x(name, x, cy, z0, w, h, side, arch=False):
    o = prism_on_face(name, arch_outline(w, h - w / 2, 8, 0, z0) if arch else [(-w / 2, z0), (w / 2, z0), (w / 2, z0 + h), (-w / 2, z0 + h)],
                      ((x, cy), (0, 1), (side, 0)), .06, GLASS); return tag(o, 'shell', z0 + h / 2)

def win_rear(name, cx, y, z0, w, h, arch=False):
    o = prism_on_face(name, arch_outline(w, h - w / 2, 8, cx, z0) if arch else [(cx - w / 2, z0), (cx + w / 2, z0), (cx + w / 2, z0 + h), (cx - w / 2, z0 + h)],
                      ((0, y), (1, 0), (0, -1)), .06, GLASS); return tag(o, 'shell', z0 + h / 2)

def disc(name, cx, y, cz, r, m, kind='shell'):
    pts = [(cx + r * math.cos(a * math.pi / 12), cz + r * math.sin(a * math.pi / 12)) for a in range(24)]
    o = prism_on_face(name, pts, ((0, y), (1, 0), (0, 1)), .08, m); return tag(o, kind, cz)

# ════ 外殼 ════
HX = 10.8                    # 大會堂半寬（立面：山牆量體寬約 21.6 m）
# ── 大會堂（含廣間、觀眾席、舞臺）：x ±10.8，y 0～−48，牆高 17 m，前後向長斜屋頂（簷 17、脊 19.7）──
shell('hall', -HX, HX, -48, 0, 0, 17)
roof = prism_on_face('hall_roof', [(-HX - .5, 16.8), (HX + .5, 16.8), (0, 19.75)], ((0, -.45), (1, 0), (0, -1)), 48.0, ROOF)
tag(roof, 'shell', 18)
gable = prism_on_face('gable', [(-HX, 17), (HX, 17), (HX, 17.4), (0, 20.1), (-HX, 17.4)], ((0, 0), (1, 0), (0, -1)), .45, GREEN)
tag(gable, 'shell', 18)
tag(box('gable_shoulderL', -HX - .3, -HX + 1.1, -.6, .25, 16.6, 17.8, TRIM), 'shell', 17); tag(box('gable_shoulderR', HX - 1.1, HX + .3, -.6, .25, 16.6, 17.8, TRIM), 'shell', 17)
tag(box('finial', -.15, .15, -.3, .15, 20.0, 21.4, TRIM), 'shell', 20)
for k in range(6):                                   # 正面上段：六扇圓拱長窗＋六個圓窗
    x = -5.1 + k * 2.04
    win_y(f'gwin{k}', x, 0, 9.8, 1.15, 5.0, arch=True)
    disc(f'oculus{k}', x, 0, 15.7, .45, GLASS)
for s in (-1, 1): disc(f'rosette{s}', s * 8.1, 0, 12.8, .55, RUST)
disc('diamond', 0, 0, 18.3, .35, RUST)
for k in range(7):                                   # 大會堂側面高窗（看台與觀眾席採光）
    for s in (-1, 1): win_x(f'hall_side{s}{k}', s * HX, -16 - k * 3.6, 13.6, 1.0, 2.6, s, arch=True)
# 舞臺上方加高的舞臺塔（後臺量體，平頂）
shell('stagehouse', -16.5, 16.5, -57, -48, 0, 17.6)
cap('stagehouse', -16.5, 16.5, -57, -48, 17.6)
# ── 前段兩側階梯塔（x ±10.8～14.5，高 15.1）與外側量體（±14.5～19.8，高 14.4）──
for s in (-1, 1):
    a0, a1 = sorted((s * HX, s * 14.5)); b0, b1 = sorted((s * 14.5, s * 19.8))
    shell(f'stair{s}', a0, a1, -12, 0, 0, 15.1); cap(f'stair{s}', a0, a1, -12, 0, 15.1)
    win_y(f'stair_tall{s}', s * 12.65, 0, 2.8, .8, 9.4, arch=True)                     # 細長拱窗（樓梯間）
    shell(f'outer{s}', b0, b1, -12, -.8, 0, 14.4); cap(f'outer{s}', b0, b1, -12, -.8, 14.4)
    for fl, z in enumerate((1.4, 6.6, 10.9)):
        for k in (0, 1): win_y(f'outer_w{s}{fl}{k}', s * (16.2 + k * 1.9), -.8, z, .9, 1.9)
    for k in range(3):                                                                  # 外側量體側面窗
        for fl, z in enumerate((1.4, 6.6, 10.9)): win_x(f'outer_sw{s}{k}{fl}', s * 19.8, -3 - k * 3.4, z, 1.1, 1.9, s)
# ── 兩側長條：走廊＋集會室（x ±10.8～21，y −12～−52，三層 13 m）──
for s in (-1, 1):
    a0, a1 = sorted((s * HX, s * 21))
    shell(f'side{s}', a0, a1, -52, -12, 0, 13); cap(f'side{s}', a0, a1, -52, -12, 13)
    for k in range(10):
        for z in (1.4, 6.8, 10.9): win_x(f'side_w{s}{k}{z}', s * 21, -14.5 - k * 3.6, z, 1.3, 1.9, s)
# ── 前棟（二樓貴賓室，今堡壘廳）：x ±11.4，y −2～4.5，高 8.7（中段 ±6.4 到 9.4）──
shell('front2', -11.4, 11.4, 0, 4.5, 0, 8.7, sides='nwe'); cap('front2s', -11.4, 11.4, -.2, 4.5, 8.7)
tag(box('front2_mid', -6.4, 6.4, 4.05, 4.5, 8.7, 9.4, GREEN), 'shell', 9); tag(box('front2_midcap', -6.6, 6.6, 3.85, 4.7, 9.4, 9.75, TRIM), 'shell', 9.5)
for k in range(7): win_y(f'f2win{k}', -5.4 + k * 1.8, 4.5, 6.2, .95, 1.6)
for s in (-1, 1):
    for k in (0, 1): win_y(f'f2side{s}{k}', s * (8.2 + k * 1.8), 4.5, 6.2, .95, 1.6)
    win_y(f'f1side{s}', s * 9.6, 4.5, 1.6, .9, 1.8)
    win_y(f'f2upper{s}', s * 9.6, 0, 9.8, 1.2, 1.6)        # 前棟兩肩上方小窗（立面上的方窗加小簷）
# ── 白色車寄（x ±8，y 4.5～13，高 5.2）：正面三連拱、兩側各一拱讓車穿過；頂上是二樓露臺 ──
def arch_wall(name, u0, u1, arches, plane, depth, top):
    """有拱洞的牆：拱與拱之間是墩柱，拱頂上是拱肩（避免布林運算）。arches=[(中心, 寬, 起拱高)]"""
    edges = [u0] + [e for c, w, h in arches for e in (c - w / 2, c + w / 2)] + [u1]
    for k in range(0, len(edges), 2):
        if edges[k + 1] - edges[k] > .01: tag(prism_on_face(f'{name}_pier{k}', [(edges[k], 0), (edges[k + 1], 0), (edges[k + 1], top), (edges[k], top)], plane, depth, WHITE), 'shell', 2)
    for k, (c, w, h) in enumerate(arches):
        arc = [(c + w / 2 * math.cos(i / 12 * math.pi), h + w / 2 * math.sin(i / 12 * math.pi)) for i in range(13)]
        tag(prism_on_face(f'{name}_spandrel{k}', arc + [(c - w / 2, top), (c + w / 2, top)], plane, depth, WHITE), 'shell', 4.5)
arch_wall('porch_front', -8, 8, [(-4.2, 3.6, 2.2), (0, 3.6, 2.2), (4.2, 3.6, 2.2)], ((0, 13), (1, 0), (0, -1)), .9, 5.2)
for s in (-1, 1): arch_wall(f'porch_side{s}', 4.5, 12.1, [(8.4, 4.0, 2.0)], ((s * 8, 0), (0, 1), (-s, 0)), .9, 5.2)
tag(box('porch_cap', -8.25, 8.25, 4.5, 13.25, 5.2, 5.5, TRIM), 'shell', 5)
for s in (-1, 1): tag(box(f'terrace_rail{s}', s * 8 - .12, s * 8 + .12, 4.5, 13, 5.5, 6.5, TRIM), 'shell', 6.1)
tag(box('terrace_rail_f', -8, 8, 12.76, 13, 5.5, 6.5, TRIM), 'shell', 6.1)
for k in range(4): disc(f'porch_dot{k}', -6.3 + k * 4.2, 13, 4.4, .22, mat('green_dot', (.3, .45, .35)))
tag(box('porch_floor', -7.8, 7.8, 4.5, 12.8, 0, .25, STONE), 'in', .2)
for s in (-1, 1):                                   # 車道坡（立面兩側斜坡）
    o = prism_on_face(f'ramp{s}', [(4.5, 0), (13, 0), (13, .25), (4.5, .25)], ((s * 8, 0), (0, 1), (s, 0)), 6, STONE); tag(o, 'in', .2)
# ── 後棟（一樓一般食堂、二三樓挑高大食堂＝今光復廳）：x ±16.7，y −57～−81，牆 15.5，四坡屋頂 ──
shell('rear', -16.7, 16.7, -81, -57, 0, 15.5)
tag(box('rear_cap', -16.9, 16.9, -81.2, -56.8, 15.5, 15.9, TRIM), 'shell', 15.6)
tag(hip_roof('rear_roof', -16.7, 16.7, -81, -57, 15.9, 2.6, ROOF, overhang=.2), 'shell', 16.5)
for k in range(6):
    y = -59.5 - k * 3.9
    for s in (-1, 1):
        win_x(f'rear_w1{s}{k}', s * 16.7, y, 1.5, 1.3, 2.4, s)
        win_x(f'rear_w2{s}{k}', s * 16.7, y, 8.0, 1.5, 5.6, s, arch=True)     # 光復廳挑高拱窗
for k in range(5):
    win_rear(f'rear_back1{k}', -9 + k * 4.5, -81, 1.5, 1.3, 2.4)
    win_rear(f'rear_back2{k}', -9 + k * 4.5, -81, 8.0, 1.5, 5.6, arch=True)
shell('bay', -8.4, 6.6, -87, -81, 0, 5.5, sides='swe'); cap('bay', -8.4, 6.6, -87, -81, 5.5)   # 最後面凸出的配膳間
# ── 右後方廚房附屬棟（一層，x 17～31，y −57～−93）、左側附屬棟＋雨庇（x −29.7～−21）──
shell('kitchen', 17, 31, -93, -57, 0, 6.0, sides='swe' + 'n'); cap('kitchen', 17, 31, -93, -57, 6.0)
for k in range(8): win_x(f'kitchen_w{k}', 31, -60 - k * 4.2, 1.6, 1.4, 1.8, 1)
shell('annex', -29.7, -21, -62, -43, 0, 4.8); cap('annex', -29.7, -21, -62, -43, 4.8)
tag(box('canopy', -29.7, -21.0, -43, -37, 4.0, 4.3, WHITE), 'shell', 4)
for y in (-38.2,):
    for x in (-29.2, -25.3, -21.5): tag(cylinder(f'canopy_col{x}', x, y, 0, 4.0, .18, COL, 10), 'shell', 2)

# ════ 內部 ════
# ── 一樓：車寄後的玄關、廣間（大廳，兩排列柱）──
slab('entry_floor', -11, 11, -2, 4.1, .12, TILEF)
slab('foyer_floor', -19.4, 19.4, -12, -.4, .12, TILEF)
for x in (-7.5, -3.8, 3.8, 7.5):
    for y in (-3.5, -8.5): tag(cylinder(f'foyer_col{x}{y}', x, y, 0, F2 - .25, .32, COL, 14), 'in', 3)
tag(box('foyer_wall', -HX + .4, HX - .4, -12.2, -12.0, .12, F2 - .25, PART), 'in', 3)     # 廣間與觀眾席之間的牆
# ── 大集會室（今中正廳）：一樓觀眾席面向後方舞臺，前低後高；兩側走廊 ──
slab('aud_floor', -HX + .4, HX - .4, -48, -12, .12, FLOOR)
for r in range(20):
    y = -35.5 + r * 1.05; z = .12 + r * .08
    for side in (-1, 1):
        x0, x1 = (.8, 9.6) if side > 0 else (-9.6, -.8)
        if r < 3: x0, x1 = (x0 + 1.2, x1) if side > 0 else (x0, x1 - 1.2)   # 前排兩角圓弧收窄（平面圖）
        tag(box(f'row{r}{side}', x0, x1, y - .35, y + .35, z, z + .45, SEAT), 'in', 1)
tag(box('stage', -10, 10, -48, -37.7, 0, 1.2, STAGE), 'in', 1)
tag(box('curtain', -7.5, 7.5, -38.7, -38.5, 1.2, 8.6, CURTAIN), 'in', 4)
prosc = box('proscenium', -10.3, 10.3, -37.9, -37.4, 0, 12.5, GOLD)
boolean_cut(prosc, [prism_on_face('pro_cut', arch_outline(15, 5.0, 14, 0, 1.2), ((0, -37.0), (1, 0), (0, -1)), 1.2, GOLD)])
tag(prosc, 'in', 4)
slab('aud_ceiling', -HX + .4, HX - .4, -48, -12, 16.2, CEIL, th=.3)
# 二樓看台（平面圖：在觀眾席前段，靠廣間這側）
tag(box('balcony', -HX + .4, HX - .4, -20, -12, F2 - .35, F2, FLOOR), 'in', F2 + .1)
tag(box('balcony_rail', -HX + .4, HX - .4, -20, -19.85, F2, F2 + 1.0, GOLD), 'in', F2 + .1)
for r in range(7): tag(box(f'balcony_r{r}', -HX + .8, HX - .8, -19.4 + r * 1.0, -18.8 + r * 1.0, F2 + r * .3, F2 + r * .3 + .45, SEAT), 'in', F2 + .1)
# 兩側：走廊隔牆＋集會室隔間（三層）
for s in (-1, 1):
    a0, a1 = sorted((s * (HX + .4), s * 20.6))
    for zf, hh in ((.12, 5.6), (F2, 4.3), (F3, 2.0)):
        slab(f'side_floor{s}{zf}', a0, a1, -51.6, -12.4, zf, TILEF)
        tag(box(f'side_corr{s}{zf}', s * 14.1 - .1, s * 14.1 + .1, -51.6, -12.4, zf, zf + hh, PART), 'in', zf + 1)
        for k in range(5): tag(box(f'side_room{s}{zf}{k}', *sorted((s * 14.2, s * 20.6)), -20 - k * 7.5, -19.8 - k * 7.5, zf, zf + hh, PART), 'in', zf + 1)
# 兩側塔與外側量體樓板
for s in (-1, 1):
    a0, a1 = sorted((s * (HX + .4), s * 19.4))
    for zf in (F2, F3): slab(f'front_floor{s}{zf}', a0, a1, -11.6, -1.2, zf, TILEF)
# ── 二樓前段：廣間上方大廳＋貴賓室（今堡壘廳，正面露臺）──
slab('hall2_floor', -HX + .4, HX - .4, -12, -.4, F2, FLOOR)
slab('vip_floor', -11, 11, -1.6, 4.1, F2, FLOOR)
for k in range(3):
    tag(box(f'vip_table{k}', -6 + k * 6 - 1.6, -6 + k * 6 + 1.6, .6, 1.8, F2, F2 + .75, TABLE), 'in', F2 + .2)
# 三樓：廣間上方小集會室（樓梯上去）
slab('hall3_floor', -HX + .4, HX - .4, -12, -.4, F3, FLOOR)
# ── 後臺（舞臺後方）──
slab('back_floor', -16.1, 16.1, -56.6, -48.3, .12, TILEF)
for zf in (F2, F3): slab(f'back_floor{zf}', -16.1, 16.1, -56.6, -49.5, zf, TILEF)
# ── 後棟：一樓一般食堂（4×6 列柱）、二樓挑高大食堂（今光復廳，1945 受降典禮）──
slab('rear_floor1', -16.3, 16.3, -80.6, -57.4, .12, TILEF)
slab('rear_floor2', -16.3, 16.3, -80.6, -57.4, F2, FLOOR)
slab('rear_ceiling', -16.3, 16.3, -80.6, -57.4, 15.0, CEIL, th=.3)
for i in range(4):
    for j in range(6):
        x, y = -9 + i * 6, -60 + j * -3.9
        tag(cylinder(f'rear_col1{i}{j}', x, y, .12, F2 - .25, .3, COL, 12), 'in', 3)
        tag(cylinder(f'rear_col2{i}{j}', x, y, F2, 14.8, .34, COL, 14), 'in', F2 + 1)
for i in range(3):                                       # 一般食堂餐桌
    for j in range(5): x, y = -6 + i * 6, -62 + j * -3.9; tag(box(f'dtable{i}{j}', x - 1.8, x + 1.8, y - .5, y + .5, .12, .87, TABLE), 'in', .5)
tag(box('kitchen_floor', 17.4, 30.6, -92.6, -57.4, 0, .12, TILEF), 'in', .1)
for k in range(4): tag(box(f'kitchen_bench{k}', 19, 29, -62 - k * 7.5, -61 - k * 7.5, .12, 1.0, PART), 'in', .5)

# ════ 周邊（--site：1945 航照，可信度 C）════
if SITE:
    GROUND = mat('ground', (.36, .35, .31), rough=.95)
    PLAZA = mat('plaza', (.56, .53, .46), rough=.95)
    ROAD = mat('road', (.24, .24, .23), rough=.95)
    GRASS = mat('grass', (.3, .42, .22), rough=.95)
    RAIL = mat('rail', (.25, .2, .17), rough=.6, metal=.4)
    HOUSE = mat('house_wall', (.66, .62, .55), rough=.9)
    HROOF = mat('house_roof', (.26, .22, .2), rough=.9)
    LEAF = mat('leaf', (.2, .32, .16), rough=.95)
    TRUNK = mat('trunk', (.35, .27, .2), rough=.95)
    S = lambda o: tag(o, 'site')
    S(box('ground', -130, 130, -150, 125, -.06, 0, GROUND))
    # 前廣場：正面朝東，南北寬約 140 m，東側弧形收邊，中間往東接街道
    pts = []
    for i in range(25):
        a = -math.pi / 2 + i / 24 * math.pi
        pts.append((62 * math.sin(a) * 1.12, 14 + 40 * math.cos(a)))
    pl = mesh_obj('plaza', [(x, y, .02) for x, y in pts], [tuple(range(len(pts)))], PLAZA)
    S(pl)
    S(box('plaza_back', -70, 70, -2, 14, 0, .02, PLAZA))
    S(box('east_street', -9, 9, 50, 125, 0, .03, ROAD))                     # 往東的街道
    S(box('front_street', -130, 130, 110, 125, 0, .03, ROAD))               # 延平南路方向（示意）
    S(box('north_street', -130, -112, -150, 110, 0, .03, ROAD))
    S(box('south_street', 106, 124, -150, 110, 0, .03, ROAD))
    S(box('chunghwa_rd', -130, 130, -136, -104, 0, .03, ROAD))              # 後方中華路（含縱貫鐵路）
    for k, y in enumerate((-118.6, -117.2, -122.6, -121.2)): S(box(f'rail{k}', -130, 130, y - .05, y + .05, .03, .2, RAIL))
    def tree(name, x, y, r=2.2, h=7):
        S(cylinder(name + 't', x, y, 0, h * .55, .25, TRUNK, 6))
        S(cylinder(name + 'c', x, y, h * .45, h, r, LEAF, 8))
    for k in range(26): tree(f'chtree{k}', -125 + k * 10, -108)
    for k in range(13):                                                     # 廣場弧邊行道樹
        a = -math.pi / 2 + (k + .5) / 13 * math.pi
        if abs(a) < .18: continue
        tree(f'pltree{k}', 62 * 1.12 * math.sin(a) * 1.04, 14 + 43 * math.cos(a), 2.0, 6)
    for s in (-1, 1):                                                       # 車寄旁的兩個草皮島（剖視圖、明信片有棕櫚）
        isl = [(s * 12 + 2.6 * math.cos(a * math.pi / 8), 18 + 6 * math.sin(a * math.pi / 8), .05) for a in range(16)]
        S(mesh_obj(f'island{s}', isl, [tuple(range(16))], GRASS))
        for j in range(3): tree(f'palm{s}{j}', s * 12, 14 + j * 4, 1.6, 6.5)
    def row(name, x0, x1, y0, y1, h, n, axis='y'):
        """兩層街屋一排：n 間、各自四坡頂"""
        L = (y1 - y0) if axis == 'y' else (x1 - x0)
        for i in range(n):
            if axis == 'y': a0, a1, b0, b1 = x0, x1, y0 + L * i / n, y0 + L * (i + 1) / n
            else: a0, a1, b0, b1 = x0 + L * i / n, x0 + L * (i + 1) / n, y0, y1
            hh = h + (i % 3) * .6
            S(box(f'{name}{i}', a0 + .15, a1 - .15, b0 + .15, b1 - .15, 0, hh, HOUSE))
            S(hip_roof(f'{name}r{i}', a0 + .15, a1 - .15, b0 + .15, b1 - .15, hh, 2.0, HROOF, overhang=.3))
    row('se_row', 14, 104, 62, 108, 7.5, 8, 'x')         # 廣場東南的街屋
    row('ne_row', -110, -14, 62, 108, 7.5, 8, 'x')       # 廣場東北
    row('s_row', 82, 104, -100, 50, 7.5, 12)              # 南側
    row('sw_row', 26, 70, -100, -60, 6.5, 4)             # 西南（航照上的雜屋）
    # 北鄰大型兩層官署（航照上有雙翼與內庭）
    S(box('north_bldg_a', -104, -76, -40, 40, 0, 10, HOUSE)); S(hip_roof('north_bldg_ar', -104, -76, -40, 40, 10, 3.5, HROOF, overhang=.5))
    S(box('north_bldg_b', -76, -52, 22, 40, 0, 10, HOUSE)); S(hip_roof('north_bldg_br', -76, -52, 22, 40, 10, 3.0, HROOF, overhang=.5))
    S(box('north_bldg_c', -76, -56, -40, -24, 0, 8, HOUSE)); S(hip_roof('north_bldg_cr', -76, -56, -40, -24, 8, 2.6, HROOF, overhang=.5))
    row('nw_row', -104, -40, -100, -60, 6.5, 6, 'x')

# ── 物件位移先套進頂點，再整個轉 180°：正面改朝 −Y（網頁 +z），檢視器預設等角視角才會看到正面 ──
for o in bpy.data.objects:
    if o.type == 'MESH':
        o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4)
        for v in o.data.vertices: v.co.x, v.co.y = -v.co.x, -v.co.y
        fix_normals(o)
# ── 依群組合併、匯出 ──
world_uv()
groups = {}
for o in list(bpy.data.objects):
    if o.type != 'MESH': continue
    g = o.get('grp')
    if not g: print('未分群：', o.name); g = 'shell_L1'
    groups.setdefault(g, []).append(o)
for g, obs in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join()
    j = bpy.context.active_object; j.name = g; j.data.name = g
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_image_format='JPEG', export_jpeg_quality=85)
print('groups', sorted(groups), 'OK', OUT)
