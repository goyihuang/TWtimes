// AI 生成的 GLB（TRELLIS、Hunyuan3D…）→ 整理成片場建物庫能用的模型。
//
//   node tools/gen3d/import.mjs <輸入.glb> --id gen-keelung-lighthouse --name "基隆燈塔（AI 生成）" --height 18 \
//        --era japan,postwar --year 1900 --source "明信片：基隆港燈塔（使用者素材資料夾）" [--yaw=-90] [--tris 60000] [--cat landmark] [--generator TRELLIS]
//
// 做的事：焊接重複頂點 → 減面到 --tris 以下 → 依真實高度等比縮放 → 底面貼地、水平置中、轉成正面朝 +Z →
//        寫到 public/models/gen/<id>.glb → 登記到 src/studio/gen-assets.json（片場建物庫會自動讀）。
// 之後：npm run thumbs-buildings 產生縮圖（要進建物檢視器的話在 public/data/buildings.json 加一筆）→ npm test 跑品質關卡。
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, dedup, prune, simplify, getBounds, normals, quantize } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptDecoder } from 'meshoptimizer';
import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';

export const ID_RE = /^gen-[a-z0-9-]{2,40}$/;
export const CATS = ['landmark', 'gate', 'block', 'nature', 'prop', 'shop'];
export const ERAS = ['qing', 'japan', 'postwar', 'now', 'any'];

/** 檢查參數，回傳錯誤訊息陣列（純函式，測試用） */
export function checkArgs(a) {
  const e = [];
  if (!ID_RE.test(a.id || '')) e.push('--id 要用 gen- 開頭、小寫英數與連字號，例如 gen-keelung-lighthouse');
  if (!a.name) e.push('缺 --name');
  if (!(+a.height > 0.5 && +a.height < 520)) e.push('--height 要填真實高度（公尺，0.5–520）');
  if (!a.source) e.push('缺 --source：照片或圖面出處（品質關卡要求出處）');
  const eras = String(a.era || '').split(',').filter(Boolean);
  if (!eras.length || eras.some(x => !ERAS.includes(x))) e.push('--era 要是 ' + ERAS.join('/') + '（可逗號分隔）');
  if (a.cat && !CATS.includes(a.cat)) e.push('--cat 要是 ' + CATS.join('/'));
  return e;
}

/** 等比縮放與位移：讓模型高 h 公尺、底面 y=0、水平置中，再繞 Y 轉 yaw 度。回傳 4×4 欄主序矩陣 */
export function fitMatrix(bounds, h, yaw = 0) {
  const [x0, y0, z0] = bounds.min, [x1, y1, z1] = bounds.max, s = h / Math.max(1e-6, y1 - y0);
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = yaw * Math.PI / 180, c = Math.cos(r), n = Math.sin(r);
  // M = R(yaw) · S(s) · T(-cx, -y0, -cz)
  return [c * s, 0, -n * s, 0, 0, s, 0, 0, n * s, 0, c * s, 0, s * (-cx * c - cz * n), -y0 * s, s * (cx * n - cz * c), 1];
}

/** 把一筆登記寫進 gen-assets.json（同 id 覆蓋） */
export function upsert(registry, entry) {
  const list = (registry.assets || []).filter(x => x.id !== entry.id); list.push(entry);
  list.sort((p, q) => p.id.localeCompare(q.id));
  return { ...registry, assets: list };
}

async function main() {
  const { values: a, positionals } = parseArgs({ allowPositionals: true, options: { id: { type: 'string' }, name: { type: 'string' }, height: { type: 'string' }, era: { type: 'string' }, year: { type: 'string', default: '' }, source: { type: 'string' }, yaw: { type: 'string', default: '0' }, tris: { type: 'string', default: '60000' }, cat: { type: 'string', default: 'landmark' }, generator: { type: 'string', default: 'TRELLIS' }, license: { type: 'string', default: '限非商業使用（TRELLIS 用到 nvdiffrast 等研究授權元件）' }, note: { type: 'string', default: '' } } });
  const input = positionals[0];
  const errs = input ? checkArgs(a) : ['用法：node tools/gen3d/import.mjs <輸入.glb> --id gen-… --name … --height 18 --era japan --source …'];
  if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
  await MeshoptSimplifier.ready;
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(input);
  // Tripo 等輸出的 GLB 用 EXT_meshopt_compression：讀進來已解壓，寫出時改回一般格式（再由 quantize 壓縮）
  for (const ext of doc.getRoot().listExtensionsUsed()) if (ext.extensionName === 'EXT_meshopt_compression') ext.dispose();
  const scene = doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0];
  const tris = () => doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0);
  const before = tris();
  await doc.transform(dedup(), weld());
  const target = +a.tris;
  if (tris() > target) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: Math.max(0.01, target / tris()), error: 0.002 }));
  // AI 輸出常見問題：沒有法線（打光全黑）、金屬度 1（沒有環境貼圖時一片黑）、單面（背面破洞）
  await doc.transform(normals({ overwrite: false }));
  for (const m of doc.getRoot().listMaterials()) {
    if (!m.getMetallicRoughnessTexture() && m.getMetallicFactor() > 0.3) m.setMetallicFactor(0).setRoughnessFactor(0.9);
    m.setDoubleSided(true);
  }
  // 把整個場景包進一個根節點，套上縮放貼地矩陣
  const root = doc.createNode('gen-root'); for (const n of scene.listChildren()) { scene.removeChild(n); root.addChild(n); } scene.addChild(root);
  root.setMatrix(fitMatrix(getBounds(scene), +a.height, +a.yaw));
  await doc.transform(prune(), quantize());
  const b = getBounds(scene), size = b.max.map((v, i) => +(v - b.min[i]).toFixed(2));
  const outDir = new URL('../../public/models/gen/', import.meta.url); mkdirSync(outDir, { recursive: true });
  const out = fileURLToPath(new URL(a.id + '.glb', outDir));
  await io.write(out, doc);
  const bytes = statSync(out).size;
  const regPath = new URL('../../src/studio/gen-assets.json', import.meta.url);
  const reg = JSON.parse(readFileSync(regPath, 'utf8'));
  const entry = { id: a.id, name: a.name, cat: a.cat, era: a.era.split(','), year: a.year, glb: 'models/gen/' + a.id + '.glb', generator: a.generator, license: a.license, source: a.source, note: a.note, size, tris: Math.round(tris()) };
  writeFileSync(regPath, JSON.stringify(upsert(reg, entry), null, 1) + '\n');
  console.log(`✓ ${a.id}：${Math.round(before).toLocaleString('en')} → ${entry.tris.toLocaleString('en')} 三角面，尺寸 ${size.join(' × ')} m，${(bytes / 1e6).toFixed(2)} MB`);
  if (bytes > 3e6) console.log('⚠ 超過 3 MB：建物檢視器品質關卡會警告，可降 --tris 或在 TRELLIS 輸出時把貼圖改 1024');
  console.log('下一步：npm run dev 開 studio.html 搜尋「' + a.name + '」檢查；要進建物檢視器就在 public/data/buildings.json 加一筆，再跑 npm run thumbs-buildings 與 npm test。');
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch(e => { console.error(e); process.exit(1); });
