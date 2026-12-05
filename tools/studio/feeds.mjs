#!/usr/bin/env node
// 產生給劇本工具（twscript）執行時直接讀的資料檔（與 data/wardrobe.json 一起，由 public/_headers 開放跨網域讀取）：
//   public/data/camera-vocab.json   運鏡詞表（src/studio/camera-vocab.js vocabJSON）
//   public/data/studio-places.json  能當片場底景的 3D 景點與年份（scene-registry.json → shot-package.js studioPlacesFeed）
// 改了詞表或景點登記後執行：node tools/studio/feeds.mjs（tests/studio-feeds.test.mjs 會檢查有沒有同步）
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { vocabJSON } from '../../src/studio/camera-vocab.js';
import { studioPlacesFeed } from '../../src/studio/shot-package.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
export function feeds() {
  const reg = JSON.parse(readFileSync(root + 'public/data/scene-registry.json', 'utf8'));
  return {
    'public/data/camera-vocab.json': JSON.stringify(vocabJSON(), null, 1) + '\n',
    'public/data/studio-places.json': JSON.stringify(studioPlacesFeed(reg), null, 1) + '\n',
  };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [f, text] of Object.entries(feeds())) { writeFileSync(root + f, text); console.log(f, text.length, 'bytes'); }
}
