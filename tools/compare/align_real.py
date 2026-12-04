#!/usr/bin/env python3
"""今昔對照寫實圖對齊：依 tools/compare/real-align.json 的錨點，把 AI 寫實圖裁切縮放到 3D 同鏡位的構圖。
用法：python3 tools/compare/align_real.py <原圖資料夾> [scene]
規則：先依立面寬度比算縮放，把錨點對到 3D 畫面同一點；原圖不夠大（會露邊）時，就放大到剛好填滿、再把裁切框推回圖內。
輸出 1280×720 JPEG：public/compare/<scene>/real/<era>-<angle>.jpg，並印出每張和理想位置差多少。"""
import json, sys, os
from PIL import Image

W, H = 960, 540   # 錨點座標的基準尺寸
OUT = (1280, 720)

def crop_box(three, src, width):
    s = width[0] / width[1]                       # 原圖 → 3D 的縮放
    s = max(s, 1.0)                               # 只放大不縮小，避免露邊
    cw, ch = W / s, H / s
    L, T = src[0] - three[0] / s, src[1] - three[1] / s
    L2, T2 = min(max(L, 0), W - cw), min(max(T, 0), H - ch)
    off = ((L - L2) * s, (T - T2) * s)            # 推回圖內造成的錨點偏移（3D 畫面像素）
    return (L2, T2, L2 + cw, T2 + ch), s, off

def main():
    src_dir = sys.argv[1]
    only = sys.argv[2] if len(sys.argv) > 2 else None
    cfg = json.load(open(os.path.join(os.path.dirname(__file__), 'real-align.json')))
    for scene, angles in cfg['scenes'].items():
        if only and scene != only: continue
        for angle, eras in angles.items():
            for era, a in eras.items():
                im = Image.open(os.path.join(src_dir, a['file'])).convert('RGB')
                k = im.width / W
                (l, t, r, b), s, off = crop_box(a['three'], a['src'], a['width'])
                out = im.crop((round(l * k), round(t * k), round(r * k), round(b * k))).resize(OUT, Image.LANCZOS)
                d = f'public/compare/{scene}/real'; os.makedirs(d, exist_ok=True)
                out.save(f'{d}/{era}-{angle}.jpg', quality=84, optimize=True, progressive=True)
                print(f'{scene} {era}-{angle}: 放大 {s:.3f}，錨點偏移 {off[0]:+.0f},{off[1]:+.0f} px（960 寬）')

if __name__ == '__main__':
    main()
