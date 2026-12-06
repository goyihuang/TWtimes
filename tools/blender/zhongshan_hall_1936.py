# 臺北公會堂（1936 落成，今中山堂）可拆層解剖模型：外殼分樓層、內部主要空間，給建物檢視器的「透視／拆層／樓層／標籤」用。
# 用法：python3 tools/blender/zhongshan_hall_1936.py  → public/models/zhongshan-hall-1936.glb
#
# 依據（可信度 C＋）：
#   外觀：1936 落成彩色明信片兩張（綠色面磚、一樓灰色石材基座、大會堂正面上段六扇圓拱長窗＋六個圓窗、階梯狀山牆、白色車寄三連拱）、
#         1945 受降前後照片（車寄、側翼四層）。
#   內部：明信片說明「大廳可容兩千餘人，另有大小食堂與集會室」；空間配置參考今中山堂導覽（中正廳＝大集會室含二樓馬蹄形看台、
#         光復廳＝二樓大廣間列柱廳、三樓食堂）。實際平面圖還沒取得，房間位置是推估。
# 座標：公尺；建模時 +Y＝正面，匯出前整個轉 180°，成品正面朝 −Y（網頁 +z，檢視器預設看得到正面）；原點在大會堂正面中點地面。
# 標籤座標（buildings.json anatomy.labels.at）是成品座標＝建模座標的 (−x, −y, z)。
# 物件群組命名（網頁靠名字分層）：shell_L1…L4（外殼，可透視）、in_L1…L4（內部）。L1＝一樓 0–6 m、L2＝6–11、L3＝11–15、L4＝15 以上與屋頂。
import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
import bpy
from common import reset, mat, box, fix_normals, prism_on_face, arch_outline, boolean_cut, cylinder, world_uv, tex_blocks, TEX_DIR
from PIL import Image, ImageDraw, ImageFilter
import random

OUT = os.path.join(os.path.dirname(__file__), '../../public/models/zhongshan-hall-1936.glb')
BANDS = [(0, 6), (6, 11), (11, 15), (15, 99)]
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
WHITE = mat('porch_white', (.78, .76, .7), rough=.8)
TRIM = mat('trim', (.8, .78, .72), rough=.7)
GLASS = mat('glass', (.05, .07, .09), rough=.2, metal=.3)
ROOF = mat('roof_flat', (.42, .42, .4), rough=.9)
FLOOR = mat('floor_wood', (.5, .36, .22), rough=.7)
TILEF = mat('floor_tile', (.66, .62, .55), rough=.6)
SEAT = mat('seat_red', (.45, .1, .08), rough=.8)
STAGE = mat('stage_wood', (.36, .22, .12), rough=.6)
CURTAIN = mat('curtain', (.5, .08, .08), rough=.9)
GOLD = mat('frame_gold', (.62, .5, .26), rough=.4, metal=.6)
COL = mat('column_white', (.86, .84, .78), rough=.6)
TABLE = mat('table_cloth', (.9, .89, .85), rough=.8)
PART = mat('partition', (.82, .8, .74), rough=.85)

def lvl(z):
    for i, (a, b) in enumerate(BANDS):
        if a <= z < b: return i + 1
    return 4

def tag(ob, kind, z=None):
    ob['grp'] = f"{kind}_L{lvl(z if z is not None else (min(v.co.z for v in ob.data.vertices) + max(v.co.z for v in ob.data.vertices)) / 2)}"
    return ob

def shell(name, x0, x1, y0, y1, z0, z1, m, t=.45, sides='nsew'):
    """外牆：依樓層帶切段的四面牆（中空，才看得到內部）"""
    for a, b in BANDS:
        za, zb = max(z0, a), min(z1, b)
        if zb <= za: continue
        mm = STONE if (m is GREEN and za < 4.4) else m
        segs = []
        if za < 4.4 < zb and m is GREEN: segs = [(za, 4.4, STONE), (4.4, zb, GREEN)]
        else: segs = [(za, zb, mm)]
        for (c0, c1, mt) in segs:
            if 'n' in sides: tag(box(f'{name}_n{a}', x0, x1, y1 - t, y1, c0, c1, mt), 'shell', za)
            if 's' in sides: tag(box(f'{name}_s{a}', x0, x1, y0, y0 + t, c0, c1, mt), 'shell', za)
            if 'w' in sides: tag(box(f'{name}_w{a}', x0, x0 + t, y0, y1, c0, c1, mt), 'shell', za)
            if 'e' in sides: tag(box(f'{name}_e{a}', x1 - t, x1, y0, y1, c0, c1, mt), 'shell', za)

def slab(name, x0, x1, y0, y1, z, m, kind='in', th=.25):
    return tag(box(name, x0, x1, y0, y1, z - th, z, m), kind, z + .01)

def front_arch_win(name, cx, y, z0, w, h, kind='shell'):
    o = prism_on_face(name, arch_outline(w, h, 10, cx, z0), ((0, y), (1, 0), (0, 1)), .06, GLASS); return tag(o, kind, z0 + h / 2)

def front_rect_win(name, cx, y, z0, w, h, normal=1):
    o = box(name, cx - w / 2, cx + w / 2, y - .03 if normal > 0 else y - .06, y + .06 if normal > 0 else y + .03, z0, z0 + h, GLASS); return tag(o, 'shell', z0 + h / 2)

def disc(name, cx, y, cz, r, m, kind='shell'):
    pts = [(cx + r * math.cos(a * math.pi / 12), cz + r * math.sin(a * math.pi / 12)) for a in range(24)]
    o = prism_on_face(name, pts, ((0, y), (1, 0), (0, 1)), .06, m); return tag(o, kind, cz)

# ── 大會堂量體（x -17～17，y -40～0，高 26，頂部兩階山牆）──
shell('hall', -17, 17, -40, 0, 0, 26, GREEN)
shell('crown1', -9, 9, -40, 0, 26, 29, GREEN); shell('crown2', -4.5, 4.5, -40, 0, 29, 30.5, GREEN)
for k, (x0, x1, z) in enumerate(((-17, 17, 26), (-9, 9, 29), (-4.5, 4.5, 30.5))):
    tag(box(f'cap{k}', x0 - .25, x1 + .25, -40.25, .25, z, z + .4, TRIM), 'shell', z)
for k in range(6): front_arch_win(f'hall_win{k}', -10 + k * 4.0, 0, 15.2, 1.7, 3.8)           # 六扇圓拱長窗
for k in range(6): disc(f'oculus{k}', -10 + k * 4.0, 0, 22.4, .75, GLASS)                      # 六個圓窗
disc('medallion', 13.6, 0, 18.0, 1.1, mat('medallion', (.55, .22, .12), rough=.6))             # 正面右側圓形飾徽
tag(box('roof_hall', -16.6, 16.6, -39.6, -.4, 25.6, 25.8, ROOF), 'shell', 26)
tag(box('roof_crown', -8.6, 8.6, -39.6, -.4, 30.2, 30.4, ROOF), 'shell', 30)
# ── 側翼（四層，x ±17～36，y -44～2）＋前段階梯塔 ──
for s in (-1, 1):
    x0, x1 = (17, 36) if s > 0 else (-36, -17)
    shell(f'wing{s}', x0, x1, -44, 2, 0, 18, GREEN, sides='nsew' if True else '')
    tag(box(f'wing_cap{s}', x0 - .2, x1 + .2, -44.2, 2.2, 18, 18.45, TRIM), 'shell', 18)
    tag(box(f'wing_roof{s}', x0 + .4, x1 - .4, -43.6, 1.6, 17.7, 17.9, ROOF), 'shell', 18)
    tx0, tx1 = (17, 25) if s > 0 else (-25, -17)
    shell(f'tower{s}', tx0, tx1, -6, 4, 0, 21.5, GREEN, sides='nsew')
    tag(box(f'tower_cap{s}', tx0 - .2, tx1 + .2, -6.2, 4.2, 21.5, 21.95, TRIM), 'shell', 21.5)
    for fl in range(4):
        z = 1.3 + fl * 4.3
        for k in range(3): front_rect_win(f'ww{s}{fl}{k}', (x0 + 10.4 + k * 3.6) if s > 0 else (x0 + 1.6 + k * 3.6), 2, z, 1.5, 2.3)
        front_rect_win(f'tw{s}{fl}', (tx0 + tx1) / 2, 4, z + .2, 1.4, 2.1)
        for k in range(9):   # 側面窗（東西兩面）
            y = -40 + k * 4.6; xx = x1 if s > 0 else x0
            o = box(f'sw{s}{fl}{k}', xx - .06, xx + .06, y - .7, y + .7, z, z + 2.3, GLASS); tag(o, 'shell', z + 1)
# ── 白色車寄（x -15～15，y 0～12，高 8.2）：正面三連圓拱＋兩側各一拱 ──
porch = box('porch_body', -15, 15, 0, 12, 0, 8.2, WHITE)
cut = []
for cx in (-9.0, 0.0, 9.0): cut.append(prism_on_face(f'pc{cx}', arch_outline(5.4, 3.7, 12, cx, -.1), ((0, 12.5), (1, 0), (0, -1)), 9.5, WHITE))
for sx in (-15.5, 15.5):
    cut.append(prism_on_face(f'ps{sx}', arch_outline(4.4, 3.3, 12, 6.5, -.1), ((sx, 0), (0, 1), (1 if sx < 0 else -1, 0)), 31, WHITE))
boolean_cut(porch, cut)
tag(porch, 'shell', 3)
tag(box('porch_cap', -15.3, 15.3, -.3, 12.3, 8.2, 8.7, TRIM), 'shell', 6.5)
tag(box('porch_floor', -14.6, 14.6, 0, 11.6, 0, .3, STONE), 'in', .2)
for k, x in enumerate((-12.5, 12.5)): disc(f'porch_dot{k}', x, 12, 6.2, .45, mat('green_dot', (.3, .45, .35)))
# ── 一樓：門廳、大集會室（觀眾席面向舞臺，舞臺在後方）──
slab('lobby_floor', -16.5, 16.5, -9, -.4, .15, TILEF)
for k, x in enumerate((-10, -5, 5, 10)):
    for j, y in enumerate((-7, -2.5)): tag(cylinder(f'lobby_col{k}{j}', x, y, 0, 6, .4, COL, 16), 'in', 3)
slab('aud_floor', -16.5, 16.5, -39.5, -9, .15, FLOOR)
for r in range(18):                    # 一樓觀眾席：每排一長條座椅，往後（靠門廳）漸高
    y = -27 + r * .95; z = .15 + r * .09
    for side in (-1, 1):
        x0, x1 = (1.0, 13.5) if side > 0 else (-13.5, -1.0)
        tag(box(f'row{r}{side}', x0, x1, y - .35, y + .35, z, z + .45, SEAT), 'in', 1)
tag(box('stage', -14, 14, -39.5, -31, 0, 1.2, STAGE), 'in', 1)
tag(box('curtain', -10, 10, -32.4, -32.2, 1.2, 9.5, CURTAIN), 'in', 4)
prosc = box('proscenium', -13, 13, -31.2, -30.6, 0, 11.5, GOLD)
boolean_cut(prosc, [prism_on_face('pro_cut', arch_outline(20, 7.5, 14, 0, 1.2), ((0, -30.2), (1, 0), (0, -1)), 1.4, GOLD)])
tag(prosc, 'in', 4)
for s in (-1, 1):   # 側翼一樓：走廊隔牆＋辦公室
    x0, x1 = (17.4, 35.6) if s > 0 else (-35.6, -17.4)
    slab(f'wing_floor1{s}', x0, x1, -43.6, 1.6, .15, TILEF)
    xm = (x0 + x1) / 2
    for k in range(5): tag(box(f'office_wall{s}{k}', x0, x1, -40 + k * 8.5, -39.8 + k * 8.5, .15, 4.0, PART), 'in', 2)
    tag(box(f'corridor{s}', xm - .1 + s * 3, xm + .1 + s * 3, -43, 1, .15, 4.0, PART), 'in', 2)
# ── 二樓：馬蹄形看台（包住觀眾席後段與兩側）、大廣間（十二根列柱）──
bal_z = 7.2
def bal_seg(name, x0, x1, y0, y1, rows, axis):
    tag(box(name, x0, x1, y0, y1, bal_z - .35, bal_z, FLOOR), 'in', bal_z)
    tag(box(name + '_rail', x0 if axis == 'y' else x0, x1 if axis == 'y' else x0 + .15, y0, y0 + .15 if axis == 'y' else y1, bal_z, bal_z + 1.0, GOLD), 'in', bal_z)
    for r in range(rows):
        if axis == 'y': tag(box(f'{name}_r{r}', x0 + .3, x1 - .3, y0 + .5 + r * .9, y0 + 1.1 + r * .9, bal_z + r * .25, bal_z + r * .25 + .45, SEAT), 'in', bal_z)
        else: tag(box(f'{name}_r{r}', x0 + .5 + r * .9, x0 + 1.1 + r * .9, y0 + .3, y1 - .3, bal_z + r * .25, bal_z + r * .25 + .45, SEAT), 'in', bal_z)
bal_seg('balcony_back', -15, 15, -15, -9, 6, 'y')
for s in (-1, 1):
    x0, x1 = (12, 16.5) if s > 0 else (-16.5, -12)
    tag(box(f'balcony_side{s}', x0, x1, -28, -15, bal_z - .35, bal_z, FLOOR), 'in', bal_z)
    tag(box(f'balcony_side_rail{s}', (x0 if s > 0 else x1 - .15), (x0 + .15 if s > 0 else x1), -28, -15, bal_z, bal_z + 1.0, GOLD), 'in', bal_z)
    for r in range(4):
        xx = (x0 + .4 + r * 1.0) if s > 0 else (x1 - 1.0 - r * 1.0)
        tag(box(f'balcony_side_row{s}{r}', xx, xx + .6, -27.5, -15.5, bal_z + r * .25, bal_z + r * .25 + .45, SEAT), 'in', bal_z)
slab('hall2_floor', -16.5, 16.5, -9, -.4, 6.2, FLOOR)
for k in range(6):                     # 大廣間：兩排各六根列柱
    for y in (-7.0, -2.4): tag(cylinder(f'hall2_col{k}{y}', -12.5 + k * 5, y, 6.2, 10.8, .32, COL, 16), 'in', 8)
for s in (-1, 1):
    x0, x1 = (17.4, 35.6) if s > 0 else (-35.6, -17.4)
    slab(f'wing_floor2{s}', x0, x1, -43.6, 1.6, 6.2, TILEF)
    for k in range(5): tag(box(f'room2_wall{s}{k}', x0, x1, -40 + k * 8.5, -39.8 + k * 8.5, 6.2, 10, PART), 'in', 8)
# ── 三樓：大食堂（正面上方）、側翼小食堂 ──
slab('dining_floor', -16.5, 16.5, -9, -.4, 11.2, FLOOR)
for i in range(4):
    for j in range(2):
        x, y = -10.5 + i * 7, -6.6 + j * 3.6
        tag(box(f'dtable{i}{j}', x - 2.4, x + 2.4, y - .55, y + .55, 11.2, 11.95, TABLE), 'in', 12)
for s in (-1, 1):
    x0, x1 = (17.4, 35.6) if s > 0 else (-35.6, -17.4)
    slab(f'wing_floor3{s}', x0, x1, -43.6, 1.6, 11.2, TILEF)
    if s < 0:
        for i in range(3):
            for j in range(4): x, y = x0 + 3.5 + i * 5.5, -34 + j * 8; tag(box(f'stable{i}{j}', x - 1.6, x + 1.6, y - .6, y + .6, 11.2, 11.95, TABLE), 'in', 12)
    else:
        for k in range(5): tag(box(f'room3_wall{s}{k}', x0, x1, -40 + k * 8.5, -39.8 + k * 8.5, 11.2, 14.8, PART), 'in', 12)
    slab(f'wing_floor4{s}', x0, x1, -43.6, 1.6, 15.2, TILEF)
# 大集會室天花板（L4）
slab('aud_ceiling', -16.5, 16.5, -39.5, -9, 18.5, mat('ceiling', (.9, .88, .82), rough=.9), th=.3)

# ── 轉 180°：正面改朝 −Y（網頁 +z），檢視器預設等角視角才會看到正面 ──
for o in bpy.data.objects:
    if o.type == 'MESH':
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
