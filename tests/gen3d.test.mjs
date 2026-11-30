// AI 生成模型匯入：參數檢查、縮放貼地矩陣、登記表、片場建物庫讀得到；再實際匯入一個合成的 GLB
import assert from 'node:assert/strict';
import { readFileSync, existsSync, rmSync, mkdtempSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { getBounds } from '@gltf-transform/functions';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { checkArgs, fitMatrix, upsert } from '../tools/gen3d/import.mjs';
import { assetById } from '../src/studio/catalog.js';

const ok = { id: 'gen-test-tower', name: '測試塔', height: '18', era: 'japan,postwar', source: '測試照片' };
assert.deepEqual(checkArgs(ok), []);
for (const [k, v, msg] of [['id', 'Tower', '--id'], ['height', '0', '--height'], ['source', '', '--source'], ['era', 'ming', '--era'], ['cat', 'ufo', '--cat']]) assert(checkArgs({ ...ok, [k]: v }).some(e => e.includes(msg)), k);

// 矩陣：[-1,1]³ 的方塊 → 高 18、底面 0、置中；轉 90° 時 +X 變 -Z
const M = fitMatrix({ min: [-1, -1, 3], max: [1, 1, 5] }, 18);
const ap = (m, [x, y, z]) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
assert.deepEqual(ap(M, [-1, -1, 3]).map(v => +v.toFixed(6)), [-9, 0, -9]); assert.deepEqual(ap(M, [1, 1, 5]).map(v => +v.toFixed(6)), [9, 18, 9]);
const R = fitMatrix({ min: [-1, 0, -1], max: [1, 2, 1] }, 2, 90);
assert.deepEqual(ap(R, [1, 0, 0]).map(v => +v.toFixed(6)), [0, 0, -1]);
assert.deepEqual(upsert(upsert({ assets: [] }, { id: 'gen-b' }), { id: 'gen-a' }).assets.map(x => x.id), ['gen-a', 'gen-b']);
assert.equal(upsert({ assets: [{ id: 'gen-a', v: 1 }] }, { id: 'gen-a', v: 2 }).assets.length, 1);

// 登記表裡的每一筆都有出處、模型檔存在、片場讀得到
const reg = JSON.parse(readFileSync(new URL('../src/studio/gen-assets.json', import.meta.url)));
for (const g of reg.assets) { assert(g.source, g.id + ' 缺出處'); assert(existsSync(new URL('../public/' + g.glb, import.meta.url)), g.id + ' 模型檔不在'); assert(assetById[g.id]?.glb, g.id + ' 片場沒讀到'); }

// 實際匯入：做一個 4×2×6（單位亂的）方塊 GLB，在暫存複本的 repo 結構裡跑一次
const tmp = mkdtempSync(join(tmpdir(), 'gen3d-'));
const d = new Document(), buf = d.createBuffer();
const pos = d.createAccessor().setType('VEC3').setBuffer(buf).setArray(new Float32Array([-2, 10, -1, 2, 10, -1, 2, 16, -1, -2, 16, -1, -2, 10, 1, 2, 10, 1, 2, 16, 1, -2, 16, 1]));
const idx = d.createAccessor().setType('SCALAR').setBuffer(buf).setArray(new Uint16Array([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 3, 2, 6, 3, 6, 7, 0, 3, 7, 0, 7, 4, 1, 5, 6, 1, 6, 2]));
d.createScene().addChild(d.createNode().setMesh(d.createMesh().addPrimitive(d.createPrimitive().setAttribute('POSITION', pos).setIndices(idx))));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), src = join(tmp, 'in.glb'); await io.write(src, d);
const regBackup = readFileSync(new URL('../src/studio/gen-assets.json', import.meta.url));
try {
  execFileSync(process.execPath, [new URL('../tools/gen3d/import.mjs', import.meta.url).pathname, src, '--id', 'gen-test-tower', '--name', '測試塔', '--height', '18', '--era', 'japan', '--source', '測試'], { stdio: 'pipe' });
  const outPath = new URL('../public/models/gen/gen-test-tower.glb', import.meta.url);
  const b = getBounds((await io.read(outPath.pathname)).getRoot().listScenes()[0]);
  assert(Math.abs(b.max[1] - 18) < 1e-3 && Math.abs(b.min[1]) < 1e-3, '高度 18、底面貼地');
  assert(Math.abs(b.min[0] + b.max[0]) < 1e-3, '水平置中');
  const g = JSON.parse(readFileSync(new URL('../src/studio/gen-assets.json', import.meta.url))).assets.find(x => x.id === 'gen-test-tower');
  assert.deepEqual(g.size, [12, 18, 6]); assert.match(g.license, /非商業/); assert.equal(g.glb, 'models/gen/gen-test-tower.glb');
  rmSync(outPath);
} finally { (await import('node:fs')).writeFileSync(new URL('../src/studio/gen-assets.json', import.meta.url), regBackup); rmSync(tmp, { recursive: true, force: true }); }
console.log('gen3d ok');
