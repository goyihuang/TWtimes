#!/usr/bin/env python3
"""立面校正：把老照片裡斜拍的建物立面拉正，輸出已知比例（每公尺幾像素）的立面貼圖，供 Blender 建模量尺寸與貼圖。

用法：
  python3 tools/photo/rectify.py 修復後.png 立面.png --pts 左上x,y 右上x,y 右下x,y 左下x,y --size 寬公尺x高公尺 [--ppm 40]

‧ --pts：照片上立面四個角（像素座標，可用任何看圖軟體量），順序左上、右上、右下、左下。
‧ --size：這四角在現實中的寬、高（公尺）。寬可用 OSM 建物輪廓量，高可用層數推估或文獻。
‧ 輸出旁邊的 .json 記下 px/m、四角與單應矩陣；Blender 腳本可直接讀來當貼圖與量窗距。
"""
import argparse, json, os
import numpy as np
from PIL import Image


def homography(src, dst):
    """四點對四點的單應矩陣（DLT）：dst → src 的映射（PIL 的 PERSPECTIVE 需要輸出座標 → 輸入座標）。"""
    A = []
    for (x, y), (u, v) in zip(dst, src):
        A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
    b = np.array(src, np.float64).reshape(-1)
    return np.linalg.solve(np.array(A, np.float64), b)


def rectify(src, dst, pts, size_m, ppm=40):
    im = Image.open(src).convert('RGBA' if src.lower().endswith('.png') else 'RGB')
    W, H = max(1, round(size_m[0] * ppm)), max(1, round(size_m[1] * ppm))
    out_pts = [(0, 0), (W, 0), (W, H), (0, H)]
    coef = homography(pts, out_pts)
    out = im.transform((W, H), Image.PERSPECTIVE, tuple(coef), Image.BICUBIC)
    os.makedirs(os.path.dirname(os.path.abspath(dst)), exist_ok=True); out.save(dst)
    meta = {'source': os.path.basename(src), 'corners': pts, 'sizeM': size_m, 'pxPerM': ppm, 'outputSize': [W, H],
            'homography': [float(c) for c in coef] + [1.0], 'tool': 'tools/photo/rectify.py'}
    with open(os.path.splitext(dst)[0] + '.json', 'w', encoding='utf-8') as f: json.dump(meta, f, ensure_ascii=False, indent=2)
    return meta


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('src'); ap.add_argument('dst')
    ap.add_argument('--pts', nargs=4, required=True, help='x,y ×4：左上 右上 右下 左下')
    ap.add_argument('--size', required=True, help='寬x高（公尺），例如 24x12.5')
    ap.add_argument('--ppm', type=float, default=40)
    a = ap.parse_args()
    pts = [tuple(float(v) for v in p.split(',')) for p in a.pts]; size = tuple(float(v) for v in a.size.lower().split('x'))
    m = rectify(a.src, a.dst, pts, size, a.ppm); print(f'完成：{a.dst}（{m["outputSize"][0]}×{m["outputSize"][1]} px，每公尺 {a.ppm:g} px）')
