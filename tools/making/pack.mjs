// 把一個資料夾做成「製作花絮包」JSON（圖片縮成 1600 px 寬 JPEG 內嵌），再到 making.html 的站長區上傳到 Cloudflare KV。
// 用法：node tools/making/pack.mjs <資料夾> [輸出.json]
//   資料夾裡放 making.json：{ "title", "intro", "entries": [{ "date", "title", "text", "imgs": ["a.jpg", …] }] } 和圖片檔
// 花絮內容只給支持者看，所以不要放進這個公開倉庫；資料夾放專案檔案區或自己電腦。
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
const [dir, out = join(dir, 'making-pack.json')] = process.argv.slice(2);
if (!dir) { console.error('用法：node tools/making/pack.mjs <資料夾> [輸出.json]'); process.exit(1); }
const src = JSON.parse(readFileSync(join(dir, 'making.json'), 'utf8'));
const images = [], index = new Map();
const shrink = f => {   // 用 python Pillow 縮圖（容器與使用者電腦都常有）；沒有就原檔
  try { return execFileSync('python3', ['-c', 'import sys,io;from PIL import Image;im=Image.open(sys.argv[1]).convert("RGB");im.thumbnail((1600,1600));b=io.BytesIO();im.save(b,"JPEG",quality=80);sys.stdout.buffer.write(b.getvalue())', f], { maxBuffer: 64 << 20 }); }
  catch { return readFileSync(f); }
};
const entries = src.entries.map(e => ({ ...e, imgs: (e.imgs || []).map(f => {
  if (!index.has(f)) { index.set(f, images.length); images.push('data:image/jpeg;base64,' + shrink(join(dir, f)).toString('base64')); }
  return index.get(f);
}) }));
writeFileSync(out, JSON.stringify({ title: src.title, intro: src.intro, entries, images }));
console.log(`寫出 ${out}：${entries.length} 則、${images.length} 張圖、${(JSON.stringify(images).length / 1048576).toFixed(1)} MB`);
