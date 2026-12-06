# 1947 年臺北城內四棟歷史建物（戰後初期樣貌），給「臺北府城」街景 1947 年代與建物檢視器用。
# 用法：python3 tools/blender/taipei_1947.py [名稱…]   → public/models/<名稱>.glb
#   monopoly-taipei-branch   專賣局臺北分局（本町，今重慶南路一段彰化銀行）
#   taipei-city-hall-1940    臺北市役所＝戰後臺灣行政長官公署（今行政院）
#   taipei-radio-1931        臺北放送局演奏所＝戰後臺灣廣播電臺（新公園內，今二二八國家紀念館）
#   monopoly-bureau-1922     專賣局廳舍（今臺灣菸酒公司），用 OSM 輪廓擠出
# 只有建物本身與門前少量植栽，不含人物與事件布置。
# 座標：公尺，建模 +X 右、正面朝 −Y；匯出 glTF 後正面朝 three.js 的 +z（場景 yaw 0 ＝ 朝南）。原點＝底面中心（公署例外：原點在轉角）。
# 依據與可信度：
#   分局：辰馬商會店舖正面立面圖、一樓平面圖、日治與 1947 舊照（使用者提供，只當參考）——立面 B、寬深 C。
#   公署：行政院官網（日字形、三層、入口四層、褐色面磚、白柱、翼端圓弧、轉角入口兩根巨柱）＋1940 年代照片——外觀 B、尺寸 C。
#   廣播電臺：現存建築＋舊照（米黃灰泥、一樓三拱前廊、二樓外廊、紅瓦出簷、右側車寄）——B；側翼與後側 C。
#   專賣局：OSM 輪廓（ODbL）＋紅磚白帶辰野式外觀的一般描述——輪廓 A、立面 C。
import sys, os, math, json
sys.path.insert(0, os.path.dirname(__file__))
import bpy
from mathutils import Matrix
from common import reset, mat, box, cylinder, hip_roof, fix_normals, world_uv, tex_brick, tex_blocks, TEX_DIR
from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(__file__), '../..')
OUT = os.path.join(ROOT, 'public/models')

def B(n, x0, y0, z0, x1, y1, z1, m):
    return box(n, min(x0, x1), max(x0, x1), min(y0, y1), max(y0, y1), min(z0, z1), max(z0, z1), m)

def finish(name, recenter=None):
    """把物件變換套進頂點；recenter=(cx,cy) 時把該點移到原點；合併後匯出"""
    for o in bpy.data.objects:
        if o.type == 'MESH':
            o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4)
            if recenter:
                for v in o.data.vertices: v.co.x -= recenter[0]; v.co.y -= recenter[1]
            fix_normals(o)
    world_uv()
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes: o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]; bpy.ops.object.join()
    j = bpy.context.active_object; j.name = name
    zs = [v.co.z for v in j.data.vertices]; xs = [v.co.x for v in j.data.vertices]; ys = [v.co.y for v in j.data.vertices]
    path = os.path.join(OUT, name + '.glb'); os.makedirs(OUT, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=True, export_image_format='JPEG', export_jpeg_quality=82)
    print(name, 'size', round(max(xs) - min(xs), 1), round(max(ys) - min(ys), 1), round(max(zs), 1), 'faces', len(j.data.polygons), os.path.getsize(path) // 1024, 'KB')

# ── 專賣局臺北分局：三層磚造、騎樓五粗紋方柱、白腰帶、成對直窗、三樓兩端圓窗、女兒牆上兩座小塔 ──
def monopoly_branch():
    reset()
    brick = mat('brick_red', (1, 1, 1), tex_brick('mb_brick', (150, 82, 58)), (2.0, 1.0))
    white = mat('white_band', (.84, .82, .76), rough=.7)
    rust = mat('rusticated', (1, 1, 1), tex_blocks('mb_rust', (184, 178, 164), bw=128, bh=40), (1.6, .6))
    dark = mat('window_dark', (.05, .06, .07), rough=.2, metal=.3)
    wood = mat('shopfront', (.24, .16, .1), rough=.6)
    W, D, H1, H2, H3 = 9.0, 24.0, 4.6, 8.6, 12.4
    B('ground', -W, 4, 0, W, D, H1, brick); B('upper', -W, 0, H1, W, D, H3, brick)
    B('arc_ceil', -W, 0, H1 - .25, W, 4, H1, white); B('shopfront', -W + .6, 3.9, 0, W - .6, 4.0, 3.6, wood)
    for k, x in enumerate((-6.5, -2.2, 2.2, 6.5)): B(f'door{k}', x - 1.2, 3.85, 0, x + 1.2, 3.9, 3.0, dark)
    for k, x in enumerate((-W, -4.5, 0, 4.5, W)):
        x0, x1 = max(-W, x - .65), min(W, x + .65)
        B(f'pier{k}', x0, -.05, 0, x1, 1.2, H1, rust); B(f'pcap{k}', x0 - .08, -.12, H1 - .6, x1 + .08, 1.25, H1 - .3, white)
    B('beam', -W - .1, -.15, H1, W + .1, .25, H1 + .7, white); B('band2', -W - .1, -.12, H2, W + .1, .2, H2 + .35, white)
    B('cornice', -W - .3, -.35, H3, W + .3, .4, H3 + .45, white)
    B('parapet', -W, 0, H3 + .45, W, D, H3 + 1.3, brick); B('parapet_cap', -W - .1, -.1, H3 + 1.3, W + .1, D, H3 + 1.45, white)
    for k, x in enumerate((-5.2, 5.2)):
        B(f'tower{k}', x - 1.3, 1.5, H3 + 1.3, x + 1.3, 4.5, H3 + 3.0, white); B(f'tower_win{k}', x - .5, 1.45, H3 + 1.8, x + .5, 1.5, H3 + 2.6, dark)
    B('signboard', -4.2, -.2, H1 + .1, 4.2, -.16, H1 + .6, mat('sign', (.13, .11, .09), rough=.6))
    for fl, (z0, z1) in enumerate(((H1 + 1.2, H2 - .3), (H2 + .8, H3 - .5))):
        xs = (-5.8, -4.8, -1.0, 0, 1.0, 4.8, 5.8) if fl == 0 else (-5.8, -4.8, -3.8, -1.0, 0, 1.0, 3.8, 4.8, 5.8)
        for k, x in enumerate(xs):
            B(f'win{fl}_{k}', x - .38, -.04, z0, x + .38, .02, z1, dark); B(f'sill{fl}_{k}', x - .5, -.15, z0 - .15, x + .5, .02, z0, white)
        if fl == 0:
            for k, x in enumerate((-7.8, 7.8)): B(f'win_end{k}', x - .4, -.04, z0, x + .4, .02, z1, dark)
    for k, x in enumerate((-7.8, 7.8)):     # 三樓兩端圓窗（八角近似）
        B(f'oculus{k}', x - .42, -.05, H2 + 1.6, x + .42, .02, H2 + 2.44, dark); B(f'oculus_frame{k}', x - .6, -.08, H2 + 1.45, x + .6, -.04, H2 + 1.6, white)
    for k, x in enumerate((-5.3, 5.3)): B(f'balcony{k}', x - 1.3, -.6, H1 + 1.0, x + 1.3, 0, H1 + 1.2, white)
    # 側牆與背面窗（簡化）
    for fl, z in enumerate((H1 + 1.2, H2 + .8)):
        for k in range(5):
            y = 7 + k * 3.6
            for sx in (-1, 1): B(f'side{fl}_{k}_{sx}', sx * W - .02, y - .4, z, sx * W + .02, y + .4, z + 2.6, dark)
    finish('monopoly-taipei-branch', recenter=(0, D / 2))

# ── 臺北市役所／長官公署：日字形，兩翼三層、內凹陽台白柱列、翼端圓弧；轉角入口棟四層斜 45°、兩根白色巨柱 ──
def city_hall():
    reset()
    tile = mat('brown_tile', (1, 1, 1), tex_brick('ch_tile', (112, 76, 52), size=(256, 256), course=8, brick=24, mortar=(150, 128, 104)), (1.2, .6))
    white = mat('white_stucco', (.86, .84, .79), rough=.6)
    glass = mat('window_glass', (.08, .1, .12), rough=.15, metal=.3)
    grass = mat('lawn', (.26, .34, .18), rough=.95)
    roof = mat('roof_flat', (.42, .4, .37), rough=.9)
    H3, H4 = 13.5, 19.0
    def wing(n, axis, a0, a1):
        def W(nm, u0, v0, z0, u1, v1, z1, m): return B(nm, u0, v0, z0, u1, v1, z1, m) if axis == 'x' else B(nm, v0, u0, z0, v1, u1, z1, m)
        W(n + '_core', a0, 2.4, 0, a1, 14, H3, tile); W(n + '_base', a0, 0, 0, a1, 2.4, 4.6, tile)
        W(n + '_cornice', a0 - .3, -.3, H3, a1 + .3, 14.3, H3 + .6, white)
        for fl, z in ((1, 4.6), (2, 9.0)):
            W(f'{n}_slab{fl}', a0, -.2, z, a1, 2.4, z + .3, white); W(f'{n}_rail{fl}', a0, -.2, z + .3, a1, 0, z + 1.2, white)
        nc = int((a1 - a0) / 4.2)
        for k in range(nc + 1):
            u = a0 + k * (a1 - a0) / nc
            W(f'{n}_col{k}', u - .3, -.1, 4.6, u + .3, .5, H3, white)
            if k < nc:
                for fl in range(3): W(f'{n}_win{fl}_{k}', u + .9, (2.34 if fl else -.04), .9 + fl * 4.4, u + 3.3, (2.42 if fl else .04), 3.4 + fl * 4.4, glass)
        cx, cy = (a1, 7) if axis == 'x' else (7, a1)
        cylinder(n + '_roundend', cx, cy, 0, H3, 7.0, tile, seg=32)
        for fl, z in ((1, 4.6), (2, 9.0)): cylinder(f'{n}_roundslab{fl}', cx, cy, z, z + .3, 7.2, white, seg=32)
        cylinder(n + '_roundcap', cx, cy, H3, H3 + .6, 7.3, white, seg=32)
    wing('wingN', 'x', 12, 82); wing('wingW', 'y', 12, 72)
    B('wingE', 82, 0, 0, 96, 70, H3, tile); B('wingS', 0, 72, 0, 82, 86, H3, tile); B('wingMid', 40, 14, 0, 54, 72, H3, tile)
    for k, (x0, y0, x1, y1) in enumerate(((82, 0, 96, 70), (0, 72, 82, 86), (40, 14, 54, 72))):
        B(f'roofE{k}', x0, y0, H3, x1, y1, H3 + .3, roof)
    for k, y in enumerate(range(6, 66, 5)):       # 東翼、後翼窗列
        for fl in range(3): B(f'ewin{fl}_{k}', 95.98, y, 1 + fl * 4.4, 96.04, y + 2.2, 3.4 + fl * 4.4, glass)
    for k, x in enumerate(range(4, 80, 5)):
        for fl in range(3): B(f'swin{fl}_{k}', x, 85.98, 1 + fl * 4.4, x + 2.2, 86.04, 3.4 + fl * 4.4, glass)
    # 轉角入口棟（建好再整組旋轉 −45°）
    before = set(bpy.data.objects)
    B('ent_body', -12, 0, 0, 12, 16, H4, tile); B('ent_cornice', -12.3, -.3, H4, 12.3, 16.3, H4 + .7, white)
    B('ent_bay', -7, -.08, 5.2, 7, .02, H4 - 1.2, glass); B('ent_door', -4, -.08, 0, 4, .02, 4.4, mat('door_wood', (.22, .13, .08), rough=.4))
    B('ent_canopy', -8, -6, 4.6, 8, 0, 5.2, white); B('steps', -8, -6.5, 0, 8, 0, .5, white)
    for k in range(4): B(f'ent_pier{k}', -6.6 + k * 4.2, -.4, 5.2, -5.9 + k * 4.2, .1, H4 - 1.2, white)
    for sx in (-1, 1): B(f'pillar{sx}', sx * 6.0 - 1.1, -5.6, 0, sx * 6.0 + 1.1, -3.4, H4 - 1.2, white)
    rot = Matrix.Translation((4.5, 4.5, 0)) @ Matrix.Rotation(math.radians(-45), 4, 'Z')
    for o in set(bpy.data.objects) - before: o.matrix_world = rot @ o.matrix_world
    # 門前：圓環草坪、四塊草地、椰子樹
    cylinder('roundabout', -9, -9, 0, .25, 6.5, grass, seg=40)
    for k, (x, y) in enumerate(((-3, -16), (-16, -3), (10, -14), (-14, 10))): B(f'lawn{k}', x - 5, y - 4, 0, x + 5, y + 4, .2, grass)
    trunk, leaf = mat('palm', (.42, .36, .28)), mat('leaf', (.2, .32, .13), rough=.9)
    for k, (x, y) in enumerate(((-9, -9), (-1, -17), (-17, -1), (12, -14), (-14, 12), (20, -15), (-15, 20))):
        cylinder(f'palm{k}', x, y, 0, 10, .25, trunk, seg=8)
        for a in range(6):   # 六片葉
            t = a / 6 * 2 * math.pi
            B(f'frond{k}_{a}', x - .25, y, 9.6, x + .25, y + 2.6, 9.9, leaf).matrix_world = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(t, 4, 'Z') @ Matrix.Translation((-x, -y, 0))
    finish('taipei-city-hall-1940')   # 原點在轉角（翼正面交點）

# ── 臺北放送局演奏所／臺灣廣播電臺 ──
def radio():
    reset()
    stuc = mat('stucco_cream', (.8, .74, .6), rough=.85)
    trim = mat('trim_white', (.87, .85, .8), rough=.7)
    tile = mat('roof_tile', (1, 1, 1), tex_brick('rd_tile', (122, 60, 44), size=(256, 256), course=10, brick=20, mortar=(90, 44, 32)), (1.0, .5))
    dark = mat('window_dark', (.05, .06, .07), rough=.2, metal=.3)
    H1, H2 = 4.4, 8.4
    def arcade(n, x0, x1, y0, y1, centers, w, h, z0=0, top=None, m=stuc):
        """有圓拱開口的牆：墩柱＋拱肩（拱頂用三層階梯近似）"""
        top = top if top is not None else H1
        edges = [x0] + [c for cx in centers for c in (cx - w / 2, cx + w / 2)] + [x1]
        for i in range(0, len(edges), 2): B(f'{n}_pier{i}', edges[i], y0, z0, edges[i + 1], y1, top, m)
        for k, cx in enumerate(centers):
            for s, (dw, dz) in enumerate(((0, h), (w * .18, h + w * .22), (w * .34, h + w * .38))):
                B(f'{n}_sp{k}_{s}', cx - w / 2, y0, z0 + dz, cx - w / 2 + dw + .01, y1, top, m); B(f'{n}_sq{k}_{s}', cx + w / 2 - dw - .01, y0, z0 + dz, cx + w / 2, y1, top, m)
            B(f'{n}_key{k}', cx - w / 2, y0, z0 + h + w * .5, cx + w / 2, y1, top, m)
    B('main_g_back', -12, 3, 0, 8, 14, H1, stuc)
    arcade('front', -11.5, -.5, -.1, .5, (-9.2, -6.0, -2.8), 2.6, 3.0)
    B('loggia_end', -12, 0, 0, -11.5, 3, H1, stuc)
    for k, x in enumerate((-9.2, -6.0, -2.8)): B(f'loggia_door{k}', x - .7, 2.85, 0, x + .7, 2.9, 2.6, dark)
    B('loggia_floor', -11.5, 0, 0, -.5, 3, .3, trim); B('main_g_right', -.5, 0, 0, 8, 3, H1, stuc)
    for k, x in enumerate((1.2, 3.4, 6.2)): B(f'gwin{k}', x - .5, -.04, 1.0, x + .5, .02, 2.8, dark)
    B('main_u_wall', -12, 2.4, H1, 8, 14, H2, stuc); B('veranda_floor', -11.5, 0, H1, 8, 2.4, H1 + .25, trim)
    for k in range(7): B(f'veranda_col{k}', -11.4 + k * 3.15, .05, H1 + .25, -11.1 + k * 3.15, .35, H2 - .2, trim)
    B('veranda_rail', -11.5, 0, H1 + .9, 8, .12, H1 + 1.05, trim)
    for k in range(40): B(f'bal{k}', -11.4 + k * .48, .03, H1 + .25, -11.32 + k * .48, .09, H1 + .9, trim)
    for k, x in enumerate((-9.6, -6.4, -3.2, 0, 3.2, 6.2)): B(f'uwin{k}', x - .55, 2.35, H1 + .6, x + .55, 2.4, H2 - .8, dark)
    hip_roof('roof_main', -12, 8, 0, 14, H2, 2.4, tile, overhang=.8); B('eave_main', -12.8, -.8, H2 - .25, 8.8, 14.8, H2, trim)
    B('west_block', -16, -1.0, 0, -12, 13, H2 + 2.0, stuc)
    arcade('west_gable', -16, -12, -1.2, -.9, (-15.0, -14.0, -13.0), .6, 1.6, z0=H1 + 1.2, top=H2 + 1.2)
    for k, cx in enumerate((-15.0, -14.0, -13.0)): B(f'west_glass{k}', cx - .3, -1.0, H1 + 1.2, cx + .3, -.95, H1 + 3.0, dark)
    B('west_lower', -16, -1.2, 0, -12, -.9, H1 + 1.2, stuc)
    hip_roof('roof_west', -16, -12, -1, 13, H2 + 2.0, 1.6, tile, overhang=.5)
    for k, (x, y) in enumerate(((8.6, -5.0), (13.4, -5.0), (8.6, -.6), (13.4, -.6))): B(f'porch_col{k}', x - .25, y - .25, 0, x + .25, y + .25, 3.6, trim)
    B('porch_beam', 8.1, -5.5, 3.6, 13.9, -.1, 4.0, trim); hip_roof('porch_roof', 8.1, 13.9, -5.5, -.1, 4.0, 1.2, tile, overhang=.5)
    B('entry_block', 8, 0, 0, 14, 12, H1 + 2.6, stuc); B('entry_door', 9.8, -.05, 0, 12.2, 0, 3.0, dark)
    for k, x in enumerate((9.6, 12.4)): B(f'entry_uwin{k}', x - .5, -.05, H1 + .5, x + .5, 0, H1 + 2.0, dark)
    hip_roof('roof_entry', 8, 14, 0, 12, H1 + 2.6, 1.6, tile, overhang=.6)
    B('tower', 9.5, 6, 0, 12.5, 9, H2 + 3.5, stuc); hip_roof('roof_tower', 9.5, 12.5, 6, 9, H2 + 3.5, 1.8, tile, overhang=.4)
    for k, x in enumerate((10.4, 11.6)): B(f'tower_win{k}', x - .3, 5.95, H2 + 1.0, x + .3, 6, H2 + 2.6, dark)
    B('east_wing', 14, 2, 0, 30, 12, 4.6, stuc); hip_roof('roof_east', 14, 30, 2, 12, 4.6, 1.4, tile, overhang=.5)
    for k in range(6): B(f'ewin{k}', 15.5 + k * 2.4, 1.95, 1.0, 16.5 + k * 2.4, 2, 3.0, dark)
    finish('taipei-radio-1931', recenter=(7, 6.5))

# ── 專賣局廳舍（今臺灣菸酒公司）：OSM 輪廓擠出兩層、紅磚白帶、轉角高起 ──
def monopoly_hq():
    reset()
    src = open(os.path.join(ROOT, 'public/taipeicity-map.js'), encoding='utf8').read()
    M = json.loads(src[src.index('{'):src.rindex('}') + 1])
    poly = next(b['points'] for b in M['buildings'] if b.get('name') == '臺灣菸酒公司')   # 本地公尺 [x, z]（z 往南），OSM way 270025390
    cx = sum(p[0] for p in poly) / len(poly); cz = sum(p[1] for p in poly) / len(poly)
    P = [(x - cx, -(z - cz)) for x, z in poly]   # 轉成 Blender：y 往北
    # 立面貼圖：紅磚、每層白帶、直窗
    im = Image.new('RGB', (256, 512), (150, 76, 54)); d = ImageDraw.Draw(im)
    for y in range(0, 512, 12): d.line([(0, y), (256, y)], fill=(130, 64, 46))
    for fy in (0, 256):
        d.rectangle([0, fy + 236, 256, fy + 256], fill=(214, 206, 188))        # 白色腰帶
        d.rectangle([84, fy + 70, 172, fy + 210], fill=(30, 34, 38))            # 直窗
        d.rectangle([76, fy + 62, 180, fy + 70], fill=(214, 206, 188))          # 窗楣
    p = os.path.join(TEX_DIR, 'mh_facade.png'); im.transpose(Image.FLIP_TOP_BOTTOM).save(p)
    facade = mat('facade_brick', (1, 1, 1), p, (4.0, 10.0))
    roof = mat('roof_slate', (.24, .25, .27), rough=.85); white = mat('white_band', (.84, .82, .76), rough=.7)
    import bmesh
    def prism(n, pts, z0, z1, m):
        me = bpy.data.meshes.new(n); bm = bmesh.new()
        lo = [bm.verts.new((x, y, z0)) for x, y in pts]; hi = [bm.verts.new((x, y, z1)) for x, y in pts]
        bm.faces.new(lo[::-1]); bm.faces.new(hi)
        for i in range(len(pts)): j = (i + 1) % len(pts); bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
        bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new(n, me); bpy.context.collection.objects.link(ob); ob.data.materials.append(m); return ob
    prism('body', P, 0, 10.0, facade); prism('cornice', P, 10.0, 10.6, white); prism('roofslab', P, 10.6, 10.8, roof)
    # 轉角塔：離中心最遠的頂點（輪廓轉角）上加一座方塔
    far = max(P, key=lambda q: q[0] ** 2 + q[1] ** 2); k = .82
    tx, ty = far[0] * k, far[1] * k
    B('corner_tower', tx - 4, ty - 4, 0, tx + 4, ty + 4, 16.0, mat('tower_brick', (1, 1, 1), p, (4.0, 10.0)))
    B('tower_cap', tx - 4.4, ty - 4.4, 16.0, tx + 4.4, ty + 4.4, 16.6, white)
    hip_roof('tower_roof', tx - 4.2, tx + 4.2, ty - 4.2, ty + 4.2, 16.6, 3.2, roof, overhang=.2)
    finish('monopoly-bureau-1922')
    print('monopoly-bureau-1922 tower at', round(tx, 1), round(ty, 1))

JOBS = {'monopoly-taipei-branch': monopoly_branch, 'taipei-city-hall-1940': city_hall, 'taipei-radio-1931': radio, 'monopoly-bureau-1922': monopoly_hq}
for n in ([a for a in sys.argv[1:] if not a.startswith('-')] or JOBS): JOBS[n]()
