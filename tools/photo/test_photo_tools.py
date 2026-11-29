#!/usr/bin/env python3
"""tools/photo 冒煙測試：合成一張斜拍、泛黃、有灰塵與直向刮痕的「老照片」，修復後拉正立面，檢查：
刮痕與灰塵變少、窗戶沒被抹掉、拉正後 6 扇窗等距。--esrgan：另外測 Real-ESRGAN ONNX 放大（需要先 export_esrgan_onnx.py）。"""
import os, sys, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from restore import restore, descratch, ESRGAN
from rectify import rectify, homography

ok = True
def check(c, m):
    global ok; print(('ok   ' if c else 'FAIL ') + m); ok &= bool(c)

T = tempfile.mkdtemp(); r = np.random.default_rng(1); W, H = 640, 420
# 平的立面（24×12 m，每公尺 30 px）：兩層、每層 6 扇窗，再用真正的透視（單應）投影到照片裡的梯形
flat = Image.new('RGB', (720, 360), (205, 190, 160)); fd = ImageDraw.Draw(flat)
for fl in range(2):
    for k in range(6): fd.rectangle([(k * 4 + 1.2) * 30, (fl * 6 + 1.5) * 30, (k * 4 + 2.8) * 30, (fl * 6 + 4.5) * 30], fill=(60, 55, 50))
q = [(120, 90), (560, 60), (580, 360), (100, 330)]
coef = homography([(0, 0), (720, 0), (720, 360), (0, 360)], q)
im = Image.new('RGB', (W, H), (170, 175, 180))
im.paste(flat.transform((W, H), Image.PERSPECTIVE, tuple(coef), Image.BICUBIC), (0, 0), Image.new('L', (720, 360), 255).transform((W, H), Image.PERSPECTIVE, tuple(coef)))
a = np.asarray(im.filter(ImageFilter.GaussianBlur(1.4)), np.float32) * np.array([1.0, 0.88, 0.66]) * 0.75 + 40 + r.normal(0, 8, (H, W, 3))
for _ in range(900): a[r.integers(0, H), r.integers(0, W)] = 255 if r.random() < .5 else 0
a[:, 300:302] += 90
src = os.path.join(T, 'old.jpg'); Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(src, quality=80)

out = os.path.join(T, 'restored.png'); m = restore(src, out, scale=2, upscaler='lanczos')
R = np.asarray(Image.open(out).convert('L'), np.float32) / 255
check(Image.open(out).size == (W * 2, H * 2), '放大 2 倍')
lum = lambda im: np.asarray(im.convert('L'), np.float32) / 255
scr = lambda L: float(np.median(L[30:390, 299:302].mean(1) - (L[30:390, 294] + L[30:390, 307]) / 2))   # 刮痕那幾欄比兩側亮多少
before = scr(lum(Image.open(src))); fixed, n = descratch(Image.open(src).convert('RGB')); after = scr(lum(fixed))
check(before > 0.15 and after < 0.03 and n > 0, f'直向刮痕補掉（亮度差 {before:.3f} → {after:.3f}）')
win = lum(fixed)[60:200].min()
check(win < 0.35, '窗戶的直邊沒被當成刮痕抹掉')
check(any('去直向刮痕' in s for s in m['steps']) and os.path.exists(out[:-4] + '.json'), '寫出修復紀錄 .json')

fac = os.path.join(T, 'facade.png'); rectify(out, fac, [(240, 180), (1120, 120), (1160, 720), (200, 660)], (24, 12), 30)
F = np.asarray(Image.open(fac).convert('L'), np.float32) / 255
check(F.shape == (360, 720), '立面 24×12 m、每公尺 30 px')
prof = F[45:135].mean(0) < 0.35                                             # 上層窗帶：暗的欄
edges = np.nonzero(np.diff(prof.astype(int)) == 1)[0]
check(len(edges) == 6, f'拉正後看得到 6 扇窗（{len(edges)}）')
if len(edges) == 6:
    gaps = np.diff(edges); check(gaps.std() < 6, f'窗距均勻（{gaps.tolist()} px，期望 120）')

if '--esrgan' in sys.argv:
    check(os.path.exists(ESRGAN), 'Real-ESRGAN ONNX 存在')
    small = os.path.join(T, 'small.png'); Image.open(src).resize((160, 105)).save(small)
    o2 = os.path.join(T, 'esr.png'); m2 = restore(small, o2, scale=4, upscaler='esrgan')
    check(Image.open(o2).size == (640, 420) and 'Real-ESRGAN' in ' '.join(m2['steps']), 'Real-ESRGAN 放大 4 倍')
sys.exit(0 if ok else 1)
