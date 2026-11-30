"""照片 → 3D GLB（微軟 TRELLIS，MIT 授權）。在有 NVIDIA 顯示卡的電腦上、裝好 TRELLIS 的 Python 環境裡跑。

用法：
  python tools/gen3d/trellis_run.py 照片.jpg 輸出.glb [--seed 1] [--texture 1024] [--simplify 0.95] [--low-vram]

10 GB 顯示卡（如 RTX 3080）請加 --low-vram：半精度、跑完一段就把那段模型移回 CPU，並把貼圖降到 1024。
跑完再用 node tools/gen3d/import.mjs 整理比例、面數並登記進片場建物庫。
照片建議：建物正面或斜 45°、主體完整、背景單純（可先去背）；老照片先用素材管線修復。
"""
import argparse, os, sys, time

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('image'); ap.add_argument('out')
    ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--texture', type=int, default=1024)
    ap.add_argument('--simplify', type=float, default=0.95)
    ap.add_argument('--model', default='microsoft/TRELLIS-image-large')
    ap.add_argument('--low-vram', action='store_true')
    a = ap.parse_args()
    os.environ.setdefault('SPCONV_ALGO', 'native')  # 官方建議：單次執行用 native 比較快
    import torch
    from PIL import Image
    from trellis.pipelines import TrellisImageTo3DPipeline
    from trellis.utils import postprocessing_utils

    t0 = time.time()
    pipe = TrellisImageTo3DPipeline.from_pretrained(a.model)
    if a.low_vram:
        # 省顯存：半精度，並只在用到時把各段模型搬上 GPU
        for name, m in pipe.models.items():
            pipe.models[name] = m.half()
        pipe.cuda()
        torch.cuda.empty_cache()
    else:
        pipe.cuda()
    img = Image.open(a.image).convert('RGBA')
    out = pipe.run(img, seed=a.seed)
    glb = postprocessing_utils.to_glb(out['gaussian'][0], out['mesh'][0], simplify=a.simplify, texture_size=a.texture)
    glb.export(a.out)
    vram = torch.cuda.max_memory_allocated() / 2**30 if torch.cuda.is_available() else 0
    print(f'✓ {a.out}（{time.time() - t0:.0f} 秒，顯存峰值 {vram:.1f} GB）')

if __name__ == '__main__':
    sys.exit(main())
