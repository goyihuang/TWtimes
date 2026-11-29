#!/usr/bin/env python3
"""把 Real-ESRGAN x4plus（BSD-3-Clause，xinntao/Real-ESRGAN）權重轉成 ONNX，之後 restore.py 用 onnxruntime 跑，不需要 PyTorch。

需要：pip install torch onnx onnxscript（torch 用 CPU 版即可）。只要做一次；GitHub Actions「photo-tools」工作流程會自動做並上傳成 artifact。
用法：python3 tools/photo/export_esrgan_onnx.py [輸出路徑]
"""
import os, sys, urllib.request
import torch, torch.nn as nn, torch.nn.functional as F

URL = 'https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.0/RealESRGAN_x4plus.pth'
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'models', 'realesrgan-x4.onnx')

# RRDBNet（與 basicsr.archs.rrdbnet_arch 相同結構，避免多裝 basicsr）
class RDB(nn.Module):
    def __init__(s, nf=64, gc=32):
        super().__init__(); s.conv1 = nn.Conv2d(nf, gc, 3, 1, 1); s.conv2 = nn.Conv2d(nf + gc, gc, 3, 1, 1); s.conv3 = nn.Conv2d(nf + 2 * gc, gc, 3, 1, 1)
        s.conv4 = nn.Conv2d(nf + 3 * gc, gc, 3, 1, 1); s.conv5 = nn.Conv2d(nf + 4 * gc, nf, 3, 1, 1); s.lrelu = nn.LeakyReLU(0.2, True)
    def forward(s, x):
        x1 = s.lrelu(s.conv1(x)); x2 = s.lrelu(s.conv2(torch.cat((x, x1), 1))); x3 = s.lrelu(s.conv3(torch.cat((x, x1, x2), 1)))
        x4 = s.lrelu(s.conv4(torch.cat((x, x1, x2, x3), 1))); return s.conv5(torch.cat((x, x1, x2, x3, x4), 1)) * 0.2 + x
class RRDB(nn.Module):
    def __init__(s, nf=64, gc=32): super().__init__(); s.rdb1 = RDB(nf, gc); s.rdb2 = RDB(nf, gc); s.rdb3 = RDB(nf, gc)
    def forward(s, x): return s.rdb3(s.rdb2(s.rdb1(x))) * 0.2 + x
class RRDBNet(nn.Module):
    def __init__(s, nb=23, nf=64, gc=32):
        super().__init__(); s.conv_first = nn.Conv2d(3, nf, 3, 1, 1); s.body = nn.Sequential(*[RRDB(nf, gc) for _ in range(nb)])
        s.conv_body = nn.Conv2d(nf, nf, 3, 1, 1); s.conv_up1 = nn.Conv2d(nf, nf, 3, 1, 1); s.conv_up2 = nn.Conv2d(nf, nf, 3, 1, 1)
        s.conv_hr = nn.Conv2d(nf, nf, 3, 1, 1); s.conv_last = nn.Conv2d(nf, 3, 3, 1, 1); s.lrelu = nn.LeakyReLU(0.2, True)
    def forward(s, x):
        f = s.conv_first(x); f = f + s.conv_body(s.body(f))
        f = s.lrelu(s.conv_up1(F.interpolate(f, scale_factor=2, mode='nearest'))); f = s.lrelu(s.conv_up2(F.interpolate(f, scale_factor=2, mode='nearest')))
        return s.conv_last(s.lrelu(s.conv_hr(f)))

pth = os.path.join(HERE, 'models', 'RealESRGAN_x4plus.pth'); os.makedirs(os.path.dirname(pth), exist_ok=True)
if not os.path.exists(pth): print('下載', URL); urllib.request.urlretrieve(URL, pth)
sd = torch.load(pth, map_location='cpu'); sd = sd.get('params_ema', sd.get('params', sd))
net = RRDBNet(); net.load_state_dict(sd, strict=True); net.eval()
torch.onnx.export(net, torch.rand(1, 3, 64, 64), OUT, input_names=['input'], output_names=['output'], opset_version=17,
                  dynamic_axes={'input': {2: 'h', 3: 'w'}, 'output': {2: 'h', 3: 'w'}})
print('完成：', OUT)
