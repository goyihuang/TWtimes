// 換裝第二期：Blender 手工素體（public/models/figure-m|f.glb）＋骨頭貼圖蒙皮（src/shared/figure.js）
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fromGLTF, BONES, boneTexture, writeBones, writeRegions, regionColors, dressSkinned, skinnedPiece, ROW_TEXELS } from '../src/shared/figure.js';
import { createCrowd } from '../src/shared/crowd.js';
import { crowdLooks, leadLook } from '../src/shared/outfits.js';

const read = f => readFileSync(new URL('../' + f, import.meta.url));
const parse = f => new Promise((res, rej) => { const b = read(f); new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', g => res(g), rej); });
const wardrobe = JSON.parse(read('public/data/wardrobe.json')), cast = JSON.parse(read('public/data/cast.json'));

const F = {};
for (const g of ['m', 'f']) {
  const f = `public/models/figure-${g}.glb`;
  assert.ok(statSync(f).size < 80_000, `${f} 小於 80 KB`);
  const gltf = await parse(f);
  let sk = null; gltf.scene.traverse(o => { if (o.isSkinnedMesh) sk = o; });
  assert.ok(sk, `${g}：有蒙皮網格`);
  assert.deepEqual(new Set(sk.skeleton.bones.map(b => b.name)), new Set(BONES), `${g}：11 根骨頭名稱對得上`);
  const geo = F[g] = fromGLTF(gltf.scene);
  const tris = (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
  assert.ok(tris > 600 && tris < 1500, `${g}：${tris} 三角面（每人約一千）`);
  const w = geo.attributes.skinWeight.array; let bad = 0;
  for (let i = 0; i < w.length; i += 4) if (Math.abs(w[i] + w[i + 1] + w[i + 2] + w[i + 3] - 1) > 0.02) bad++;
  assert.equal(bad, 0, `${g}：每個頂點權重加總為 1`);
  geo.computeBoundingBox(); const b = geo.boundingBox;
  assert.ok(b.min.y > -0.02 && b.min.y < 0.06 && b.max.y > 1.66 && b.max.y < 1.8, `${g}：腳底在地面、身高約 1.7 m`);
  assert.ok(b.max.z > 0.12 && b.min.z > -0.2, `${g}：腳尖、鼻子朝 +z`);
  const reg = new Set(geo.attributes.region.array); assert.equal(reg.size, 8, `${g}：8 個身體分區都有`);
}

// 骨頭貼圖蒙皮（CPU 驗算著色器同樣的算式）：走路時身體跟著人走、不會爆開
const c = createCrowd({ spots: [{ x: 5, z: 2, yaw: 0, walk: true }], figures: false });
for (let i = 0; i < 25; i++) c.update(1 / 30);
const p = c.people[0], tex = boneTexture(1), root = new T.Matrix4().compose(new T.Vector3(5, 0, 2), new T.Quaternion(), new T.Vector3(1, 1, 1));
writeBones(tex, 0, p.B, root);
assert.equal(tex.image.width, ROW_TEXELS);
const M = BONES.map((b, i) => new T.Matrix4().fromArray(tex.image.data, i * 16));
const skin = (geo, i) => { const a = new T.Vector3(), v = new T.Vector3(), si = geo.attributes.skinIndex.array, sw = geo.attributes.skinWeight.array; for (let k = 0; k < 4; k++) if (sw[i * 4 + k]) { v.fromBufferAttribute(geo.attributes.position, i).applyMatrix4(M[si[i * 4 + k]]); a.addScaledVector(v, sw[i * 4 + k]); } return a; };
const box = new T.Box3(); for (let i = 0; i < F.m.attributes.position.count; i++) box.expandByPoint(skin(F.m, i));
assert.ok(box.min.x > 4.6 && box.max.x < 5.4 && box.min.z > 1.4 && box.max.z < 2.6 && box.max.y < 1.85, '走路姿勢的人在原地 1 m 範圍內');
let moved = 0; for (let i = 0; i < F.m.attributes.position.count; i++) if (skin(F.m, i).distanceTo(new T.Vector3().fromBufferAttribute(F.m.attributes.position, i).add(new T.Vector3(5, 0, 2))) > 0.05) moved++;
assert.ok(moved > 50, `走路時手腳有在動（${moved} 個頂點）`);

// 服裝件：權重傳遞、髮型帽子只跟頭動、長裙跟臀
const look = leadLook(cast, wardrobe, 'xiaotai', 'auto', '1935');
const items = dressSkinned(look, F);
assert.equal(items[0].key, 'body-f'); assert.equal(items[0].color, null, '素體用分區顏色');
assert.ok(items.some(d => d.key.startsWith('p:collar-sailor')) && items.some(d => d.key.startsWith('h:')), '1935 小臺：水手領、頭髮');
for (const d of items) { const w = d.geo.attributes.skinWeight; assert.ok(w && d.geo.attributes.skinIndex, d.key + ' 有權重'); }
const hair = skinnedPiece('h', 'queue', F, 'm'); assert.ok([...hair.attributes.skinIndex.array].every((v, i) => i % 4 || v === BONES.indexOf('head')), '辮子只跟頭動');
const robe = skinnedPiece('p', 'robe', F, 'm'), ry = robe.attributes.position;
assert.ok([...Array(ry.count).keys()].filter(i => ry.getY(i) < 1).every(i => robe.attributes.skinIndex.array[i * 4] === BONES.indexOf('hips')), '長袍下擺跟臀部（雙腿不會把袍子撕開）');
const collar = skinnedPiece('p', 'collar-wide', F, 'm'); assert.ok(new Set([...collar.attributes.skinIndex.array].filter((v, i) => collar.attributes.skinWeight.array[i] > 0)).size >= 2, '大平領抄到肩膀附近多根骨頭的權重');
// 分區顏色：短袖前臂是皮膚、赤腳腳是皮膚
const rc = regionColors(crowdLooks('qing', wardrobe, 40, 3).find(l => l.id === 'farmer'));
assert.equal(rc[7], rc[0], '赤腳'); assert.equal(rc[6], rc[0], '短褲：小腿是皮膚');
writeRegions(tex, 0, rc); assert.ok(tex.image.data[BONES.length * 16 + 3] === 1);
// 寬袖的人多一件喇叭袖
assert.ok(dressSkinned(crowdLooks('qing', wardrobe, 40, 3).find(l => l.id === 'hakka-woman'), F).some(d => d.key.startsWith('sleeve:')), '客家藍衫寬袖');
// Node 裡（沒有 document）不載 GLB，退回積木人
assert.equal(c.skinned, false);
console.log('figure：素體 GLB、骨頭貼圖蒙皮、服裝權重傳遞檢查通過');
