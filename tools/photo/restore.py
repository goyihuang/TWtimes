#!/usr/bin/env python3
"""老照片修復：去灰塵刮痕、降噪、自動色階與局部對比、放大（Real-ESRGAN 或 Lanczos）、去背（rembg）。

用法：
  python3 tools/photo/restore.py 原圖.jpg 輸出.png [--scale 2] [--gray] [--cutout] [--upscaler auto|esrgan|lanczos]

‧ 只讀原圖，不改原檔；輸出旁邊寫一份同名 .json，記下來源與每一步（出處卡、素材追溯用）。
‧ Real-ESRGAN：放一份 ONNX 模型在 tools/photo/models/realesrgan-x4.onnx（用 export_esrgan_onnx.py 產生，
  或讓 GitHub Actions「photo-tools」工作流程產生），就用 onnxruntime 分塊推論；沒有模型時退回 Lanczos＋銳化。
‧ 去背：pip install rembg（預設用小模型 u2netp，約 5 MB，第一次執行會下載）。
修復是「讓細節看得清楚」，不是補畫不存在的東西；做 3D 時仍以原圖為準（見 docs/asset-pipeline.md）。
"""
import argparse, json, os, sys, time
import numpy as np
from PIL import Image, ImageFilter, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__))
ESRGAN = os.path.join(HERE, 'models', 'realesrgan-x4.onnx')


def to_np(im): return np.asarray(im, dtype=np.float32) / 255.0
def to_im(a, mode=None): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), mode)


def neutralize(im, gray):
    """泛黃、褪色：轉灰階（--gray）或把整體色偏拉回中性（各通道各自做灰世界平衡，保留一點原本的暖色）。"""
    if gray: return ImageOps.grayscale(im).convert('RGB')
    a = to_np(im); m = a.reshape(-1, 3).mean(0); g = m.mean()
    a = a * (g / np.maximum(m, 1e-3)) * 0.7 + a * 0.3
    return to_im(a)


def despeckle(im, k=5, thr=0.16):
    """灰塵、刮痕：跟中值濾波差太多的小點換成中值（只動異常點，其餘保持原樣）。回傳（圖, 修掉的比例）。"""
    a = to_np(im); med = to_np(im.filter(ImageFilter.MedianFilter(k)))
    lum = lambda x: x @ np.array([0.299, 0.587, 0.114], np.float32)
    bad = np.abs(lum(a) - lum(med)) > thr
    # 只修小的點：大片差異（真實的邊緣、文字）通常連成線，用 3×3 鄰域內異常點數量排除
    nb = sum(np.roll(np.roll(bad, dy, 0), dx, 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1))
    fix = bad & (nb <= 6)
    a[fix] = med[fix]
    return to_im(a), float(fix.mean())


def descratch(im, thr=0.035, run=0.5, block=64):
    """直向刮痕（底片常見）：每 64 列一段，比較每一欄與左右 5 欄外的差，整段都偏亮或偏暗的欄就用左右內插補掉。回傳（圖, 修掉的欄段數）。"""
    a = to_np(im); l = a @ np.array([0.299, 0.587, 0.114], np.float32); H, W = l.shape; n = 0
    for y0 in range(0, H, block):
        seg = l[y0:y0 + block]
        dl, dr = seg - np.roll(seg, 5, 1), seg - np.roll(seg, -5, 1)
        # 兩側都同方向差很多才算刮痕（立面、窗框的直邊只有一側不同，不會被誤判）
        line = ((dl > thr) & (dr > thr)) | ((dl < -thr) & (dr < -thr))
        hit = line.mean(0) > run
        hit[:6] = hit[-6:] = False
        # 真的刮痕一段只有寥寥幾條；同一段命中太多欄，是印刷網點、上色明信片的筆觸或細密紋理，整段不動
        if hit.sum() > max(4, W * 0.01): continue
        hit = hit | np.roll(hit, 1) | np.roll(hit, -1)          # 刮痕邊緣的半亮像素一起補
        for x in np.nonzero(hit)[0]:
            L, R = x - 1, x + 1
            while L > 0 and hit[L]: L -= 1
            while R < W - 1 and hit[R]: R += 1
            t = (x - L) / (R - L); a[y0:y0 + block, x] = a[y0:y0 + block, L] * (1 - t) + a[y0:y0 + block, R] * t; n += 1
    return to_im(a), n


def noise_sigma(im):
    """雜訊估計：與 3×3 中值的差的中位數絕對偏差（MAD）。"""
    a = to_np(ImageOps.grayscale(im)); m = to_np(ImageOps.grayscale(im).filter(ImageFilter.MedianFilter(3)))
    return float(np.median(np.abs(a - m)) * 1.4826)


def levels(im, lo=0.5, hi=99.5):
    """自動色階：裁掉最暗、最亮 0.5% 再拉滿。"""
    a = to_np(im); l = a @ np.array([0.299, 0.587, 0.114], np.float32)
    p0, p1 = np.percentile(l, [lo, hi]); a = (a - p0) / max(1e-3, p1 - p0)
    return to_im(a)


def local_contrast(im, amount=0.35, radius=24):
    """局部對比（大半徑 unsharp）：霧掉的老照片層次拉回來。"""
    return im.filter(ImageFilter.UnsharpMask(radius=radius, percent=int(amount * 100), threshold=2))


def upscale_lanczos(im, s):
    out = im.resize((im.width * s, im.height * s), Image.LANCZOS)
    return out.filter(ImageFilter.UnsharpMask(radius=1.2, percent=60, threshold=2))


def upscale_esrgan(im, s, tile=192, pad=12):
    """Real-ESRGAN x4（ONNX，分塊推論，邊界重疊避免接縫），最後縮成要的倍率。"""
    import onnxruntime as ort
    sess = ort.InferenceSession(ESRGAN, providers=['CPUExecutionProvider']); name = sess.get_inputs()[0].name
    a = to_np(im).transpose(2, 0, 1)[None]; _, _, H, W = a.shape; out = np.zeros((1, 3, H * 4, W * 4), np.float32)
    for y in range(0, H, tile):
        for x in range(0, W, tile):
            y0, x0, y1, x1 = max(0, y - pad), max(0, x - pad), min(H, y + tile + pad), min(W, x + tile + pad)
            r = sess.run(None, {name: a[:, :, y0:y1, x0:x1]})[0]
            ty, tx = (y - y0) * 4, (x - x0) * 4; th, tw = min(tile, H - y) * 4, min(tile, W - x) * 4
            out[:, :, y * 4:y * 4 + th, x * 4:x * 4 + tw] = r[:, :, ty:ty + th, tx:tx + tw]
    res = to_im(out[0].transpose(1, 2, 0))
    return res if s == 4 else res.resize((im.width * s, im.height * s), Image.LANCZOS)


def cutout(im):
    from rembg import remove, new_session
    return remove(im, session=new_session(os.environ.get('REMBG_MODEL', 'u2netp')))


def restore(src, dst, scale=2, gray=False, do_cutout=False, upscaler='auto'):
    t0 = time.time(); steps = []
    im = Image.open(src); im = ImageOps.exif_transpose(im).convert('RGB'); size0 = im.size
    im = neutralize(im, gray); steps.append('灰階' if gray else '色偏校正（灰世界，保留三成原色）')
    im, ns = descratch(im); steps.append(f'去直向刮痕（{ns} 段）')
    im2, frac = despeckle(im)
    if frac > 0.02: steps.append(f'異常點占 {frac * 100:.1f}%，判斷是印刷網點或底紋而非灰塵，略過去灰塵')   # 硬修會把細節磨掉
    else: im = im2; steps.append(f'去灰塵（修掉 {frac * 100:.2f}% 像素）')
    sig = noise_sigma(im)
    if sig > 0.006: im = Image.blend(im, im.filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(0.6)), min(1, sig * 50)); steps.append(f'降噪（估計雜訊 {sig:.3f}）')
    else: steps.append(f'雜訊低（{sig:.3f}），不降噪')
    im = levels(im); steps.append('自動色階 0.5–99.5%')
    im = local_contrast(im); steps.append('局部對比（unsharp 半徑 24）')
    if scale > 1:
        use = 'esrgan' if upscaler == 'esrgan' or (upscaler == 'auto' and os.path.exists(ESRGAN)) else 'lanczos'
        if use == 'esrgan' and not os.path.exists(ESRGAN): sys.exit(f'找不到 {ESRGAN}：先執行 export_esrgan_onnx.py')
        im = upscale_esrgan(im, scale) if use == 'esrgan' else upscale_lanczos(im, scale)
        steps.append(f'放大 {scale}×（{"Real-ESRGAN x4plus ONNX" if use == "esrgan" else "Lanczos＋銳化"}）')
    if do_cutout: im = cutout(im); steps.append('去背（rembg ' + os.environ.get('REMBG_MODEL', 'u2netp') + '）')
    os.makedirs(os.path.dirname(os.path.abspath(dst)), exist_ok=True)
    if dst.lower().endswith(('.jpg', '.jpeg')): im.convert('RGB').save(dst, quality=92)
    else: im.save(dst)
    meta = {'source': os.path.basename(src), 'sourceSize': size0, 'output': os.path.basename(dst), 'outputSize': im.size,
            'steps': steps, 'tool': 'tools/photo/restore.py', 'seconds': round(time.time() - t0, 2),
            'note': '修復只為看清細節，建模與考證以原圖為準。'}
    with open(os.path.splitext(dst)[0] + '.json', 'w', encoding='utf-8') as f: json.dump(meta, f, ensure_ascii=False, indent=2)
    return meta


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('src'); ap.add_argument('dst')
    ap.add_argument('--scale', type=int, default=2, choices=[1, 2, 3, 4])
    ap.add_argument('--gray', action='store_true'); ap.add_argument('--cutout', action='store_true')
    ap.add_argument('--upscaler', default='auto', choices=['auto', 'esrgan', 'lanczos'])
    a = ap.parse_args()
    m = restore(a.src, a.dst, a.scale, a.gray, a.cutout, a.upscaler)
    print('\n'.join(['完成：' + a.dst, *('  ‧ ' + s for s in m['steps'])]))
