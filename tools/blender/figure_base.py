# 3D 年代行人「素體」（人物造型庫第二期）：手工低面數人形＋骨架＋自動蒙皮權重 → public/models/figure-<m|f>.glb
#
# 做法（全程 Blender 內建、免費，不用 AI 生成模型）：
#   1. 關節點連成骨架線，Skin 修改器長出身體（每段給前後、左右半徑＝手工捏體型），頭、鼻、耳、手掌另外加
#   2. Subdivision 一次讓肩膀、膝蓋圓順，再 Decimate 到每人約 1,000 三角面
#   3. 建 12 根骨頭（臀、軀幹、頭、上臂、前臂、大腿、小腿），用 Blender「自動權重」（熱擴散）蒙皮
#   4. 匯出 GLB（只要網格＋權重；骨頭位置網站端 src/shared/figure.js 依同一組關節座標算）
# 關節座標（公尺、人高約 1.66 m）要和 src/shared/figure.js 的 JOINTS 一致。
# 用法：python3 tools/blender/figure_base.py   （pip install bpy；輸出 public/models/figure-m.glb、figure-f.glb 與 tools/blender/_preview/figure-*.png）
import bpy, bmesh, math, os, sys
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'public', 'models')
PREV = os.path.join(os.path.dirname(os.path.abspath(__file__)), '_preview')
os.makedirs(PREV, exist_ok=True)

# 關節（Blender 座標：x 右、-y 臉朝向、z 上）；網站座標 = (x, z, -y)
JOINTS = {
    'hips': (0, 0, 0.88), 'torso': (0, 0, 0.88), 'head': (0, 0, 1.5),
    'armL': (-0.2, 0, 1.43), 'armR': (0.2, 0, 1.43), 'foreL': (-0.2, 0, 1.14), 'foreR': (0.2, 0, 1.14),
    'thighL': (-0.088, 0, 0.9), 'thighR': (0.088, 0, 0.9), 'shinL': (-0.088, 0, 0.44), 'shinR': (0.088, 0, 0.44),
}
# 骨頭：名稱、頭、尾、父
BONES = [
    ('hips', (0, 0, 0.80), (0, 0, 0.88), None),
    ('torso', (0, 0, 0.88), (0, 0, 1.45), 'hips'),
    ('head', (0, 0, 1.5), (0, 0, 1.72), 'torso'),
    ('armL', (-0.2, 0, 1.43), (-0.2, 0, 1.14), 'torso'), ('foreL', (-0.2, 0, 1.14), (-0.2, 0, 0.8), 'armL'),
    ('armR', (0.2, 0, 1.43), (0.2, 0, 1.14), 'torso'), ('foreR', (0.2, 0, 1.14), (0.2, 0, 0.8), 'armR'),
    ('thighL', (-0.088, 0, 0.9), (-0.088, 0, 0.44), 'hips'), ('shinL', (-0.088, 0, 0.44), (-0.088, 0, 0.04), 'thighL'),
    ('thighR', (0.088, 0, 0.9), (0.088, 0, 0.44), 'hips'), ('shinR', (0.088, 0, 0.44), (0.088, 0, 0.04), 'thighR'),
]

# 體型：每個點 (x, y, z, 左右半徑, 前後半徑)；f＝女性（肩窄、腰細、臀寬、略矮由網站縮放）
def body_points(f):
    sh = 0.175 if f else 0.19
    P = {
        'pelvis': (0, 0, 0.9, 0.16 if f else 0.15, 0.105),
        'waist': (0, 0, 1.03, 0.125 if f else 0.14, 0.09),
        'chest': (0, -0.008 if f else -0.004, 1.25, 0.15 if f else 0.165, 0.112 if f else 0.1),
        'upchest': (0, 0, 1.38, 0.14 if f else 0.155, 0.085),
        'neck0': (0, 0.005, 1.45, 0.055, 0.05), 'neck1': (0, 0.008, 1.52, 0.045, 0.045),
    }
    for s, k in ((-1, 'L'), (1, 'R')):
        P['sh' + k] = (s * sh, 0.004, 1.415, 0.058, 0.055)
        P['elb' + k] = (s * 0.2, 0.004, 1.14, 0.04 if f else 0.045, 0.04 if f else 0.045)
        P['wri' + k] = (s * 0.205, -0.005, 0.835, 0.03, 0.026)
        P['hip' + k] = (s * 0.088, 0, 0.86, 0.09 if f else 0.085, 0.09)
        P['kne' + k] = (s * 0.088, -0.006, 0.45, 0.058, 0.06)
        P['cal' + k] = (s * 0.088, 0.008, 0.3, 0.055, 0.058)
        P['ank' + k] = (s * 0.088, 0.005, 0.075, 0.036, 0.04)
        P['toe' + k] = (s * 0.09, -0.15, 0.03, 0.042, 0.03)
    return P

EDGES = [('pelvis', 'waist'), ('waist', 'chest'), ('chest', 'upchest'), ('upchest', 'neck0'), ('neck0', 'neck1'),
         ('upchest', 'shL'), ('shL', 'elbL'), ('elbL', 'wriL'), ('upchest', 'shR'), ('shR', 'elbR'), ('elbR', 'wriR'),
         ('pelvis', 'hipL'), ('hipL', 'kneL'), ('kneL', 'calL'), ('calL', 'ankL'), ('ankL', 'toeL'),
         ('pelvis', 'hipR'), ('hipR', 'kneR'), ('kneR', 'calR'), ('calR', 'ankR'), ('ankR', 'toeR')]

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def skin_body(f):
    P = body_points(f); names = list(P)
    me = bpy.data.meshes.new('body'); ob = bpy.data.objects.new('body', me); bpy.context.collection.objects.link(ob)
    me.from_pydata([P[n][:3] for n in names], [(names.index(a), names.index(b)) for a, b in EDGES], [])
    mod = ob.modifiers.new('skin', 'SKIN'); mod.use_smooth_shade = True
    for i, n in enumerate(names):
        me.skin_vertices[0].data[i].radius = (P[n][3], P[n][4])
    me.skin_vertices[0].data[names.index('pelvis')].use_root = True
    sub = ob.modifiers.new('sub', 'SUBSURF'); sub.levels = 1; sub.render_levels = 1
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.modifier_apply(modifier='skin'); bpy.ops.object.modifier_apply(modifier='sub')
    return ob

def add_part(name, make, loc, scale=(1, 1, 1), rot=(0, 0, 0)):
    make(location=loc, rotation=rot)
    ob = bpy.context.active_object; ob.name = name; ob.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return ob

def build(f):
    reset()
    body = skin_body(f)
    parts = [body]
    # 頭（略長的球）、下巴、鼻、耳
    parts.append(add_part('head', lambda **k: bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.1, **k), (0, 0, 1.6), (0.9, 0.97, 1.1)))
    parts.append(add_part('nose', lambda **k: bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.016, depth=0.03, **k), (0, -0.098, 1.595), (1, 1, 1), (math.radians(80), 0, math.radians(45))))
    for s in (-1, 1):
        parts.append(add_part('ear', lambda **k: bpy.ops.mesh.primitive_uv_sphere_add(segments=6, ring_count=4, radius=0.022, **k), (s * 0.09, 0.0, 1.6), (0.45, 0.8, 1.2)))
        # 手掌（略扁）
        parts.append(add_part('hand', lambda **k: bpy.ops.mesh.primitive_uv_sphere_add(segments=7, ring_count=5, radius=0.045, **k), (s * 0.207, -0.008, 0.785), (0.55, 0.9, 1.25)))
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = body; bpy.ops.object.join()
    ob = bpy.context.active_object; ob.name = 'figure-' + ('f' if f else 'm')
    # 減面：每人約 1,000 三角面（220 人一畫面約 22 萬面）
    dec = ob.modifiers.new('dec', 'DECIMATE'); dec.ratio = 0.5
    bpy.ops.object.modifier_apply(modifier='dec')
    bpy.ops.object.shade_smooth()
    # 骨架
    arm = bpy.data.armatures.new('rig'); rig = bpy.data.objects.new('rig', arm); bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
    eb = {}
    for n, h, t, p in BONES:
        b = arm.edit_bones.new(n); b.head = h; b.tail = t
        if p: b.parent = eb[p]
        eb[n] = b
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); rig.select_set(True); bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    # 頭、鼻、耳只跟頭動；手掌只跟前臂（自動權重偶爾會把耳朵分給肩膀）
    fix_weights(ob)
    return ob, rig

def fix_weights(ob):
    vg = {g.name: g.index for g in ob.vertex_groups}
    for v in ob.data.vertices:
        z, x = v.co.z, v.co.x
        if z > 1.53 and abs(x) < 0.13:
            for g in list(v.groups): ob.vertex_groups[g.group].remove([v.index])
            ob.vertex_groups['head'].add([v.index], 1.0, 'REPLACE')
        elif z < 0.88 and abs(x) > 0.16:
            k = 'foreL' if x < 0 else 'foreR'
            for g in list(v.groups): ob.vertex_groups[g.group].remove([v.index])
            ob.vertex_groups[k].add([v.index], 1.0, 'REPLACE')

def preview(ob, path):
    # 雲端沒有 GPU：用 Cycles CPU 低取樣出一張檢查圖
    scn = bpy.context.scene; scn.render.engine = 'CYCLES'; scn.cycles.device = 'CPU'; scn.cycles.samples = 24
    scn.render.resolution_x = 420; scn.render.resolution_y = 620
    m = bpy.data.materials.new('clay'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.75, 0.58, 0.46, 1)
    ob.data.materials.clear(); ob.data.materials.append(m)
    w = bpy.data.worlds.new('w'); scn.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.9, 0.88, 0.84, 1); w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.6
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.5; sun.rotation_euler = (math.radians(50), 0, math.radians(30)); scn.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scn.collection.objects.link(cam); scn.camera = cam
    cam.location = (1.6, -3.3, 1.0); cam.rotation_euler = (math.radians(88), 0, math.radians(26)); cam.data.lens = 45
    scn.render.filepath = path; bpy.ops.render.render(write_still=True)
    ob.data.materials.clear()

def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)

if __name__ == '__main__':
    for f in (False, True):
        ob, rig = build(f)
        key = 'f' if f else 'm'
        print(key, 'tris', tri_count(ob), 'verts', len(ob.data.vertices), 'groups', [g.name for g in ob.vertex_groups])
        preview(ob, os.path.join(PREV, f'figure-{key}.png'))
        bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); rig.select_set(True)
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'figure-{key}.glb'), export_format='GLB', use_selection=True,
                                  export_skins=True, export_animations=False, export_materials='NONE', export_normals=True,
                                  export_texcoords=False, export_apply=False)
