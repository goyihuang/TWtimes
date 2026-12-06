// 在 Node 裡用 public/era-scene.js 的建構器把年代場景資料檔真的「蓋」一次（three.js，不開瀏覽器、不畫圖），
// 量出每件東西的地面輪廓與高度，給 src/shared/scene-qa.js 做穿插、浮空、陷入檢查。
// 用法：import { eraSceneSolids } from './era-solids.mjs'；或 node tools/qa/era-solids.mjs [資料檔 id] 直接列出問題。
import vm from 'node:vm';
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
import { getBounds } from '@gltf-transform/core';
import { hull2d, rectHull, objectSolids } from '../../src/shared/scene-qa.js';

const ROOT = new URL('../../public/', import.meta.url);
const read = p => readFileSync(new URL(p, ROOT), 'utf8');

// 最小的瀏覽器替身：建構器會畫招牌、立面貼圖（canvas），這裡只要不出錯
const ctx2d = new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 10 }) : typeof k === 'string' && /^(fill|stroke|font|text|line|global|shadow|image)/.test(k) && !/(Rect|Text)$/.test(k) ? '' : () => {}, set: () => true });
const fakeCanvas = () => ({ width: 1, height: 1, style: {}, getContext: () => ctx2d, toDataURL: () => '' });
// three.js 的 TextureLoader 會在 Node 這邊（模組的 globalThis）建 <img>：給一個什麼都不做的替身
globalThis.document ??= { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {} }) };
function sandbox() {
  const win = { THREE, console: { ...console, warn: () => {} }, Math, JSON, Map, Set, Array, Object, Number, String, Float32Array, Uint16Array, Uint32Array, Infinity, NaN, isFinite, parseFloat, parseInt, Event: class { constructor(t) { this.type = t; } } };
  win.window = win; win.self = win; win.globalThis = win;
  win.document = { createElement: () => fakeCanvas() };
  win.dispatchEvent = () => {}; win.addEventListener = () => {};
  win.streetTexture = () => new THREE.Texture();
  win.XMLHttpRequest = class { open(m, u) { this.u = u; } send() { try { this.responseText = read(this.u); this.status = 200; } catch { this.status = 404; } } };
  vm.createContext(win);
  for (const f of ['era-scene.js', 'taipei-station.js', 'landmark.js', 'elevated-station.js', 'taipeicity-map.js', 'taipei-generations.js', 'dadaocheng-map.js', 'shophouse.js']) {
    try { vm.runInContext(read(f), win, { filename: f }); } catch (e) { /* 缺檔或用到不支援的瀏覽器功能：該型別略過 */ }
  }
  return win;
}

// 扁平的地面類（路面、草地、鐵道道碴）不是「實體」；鷹架、防塵網本來就包著建物
const FLAT = new Set(['surface', 'strip', 'rail']), WRAP = new Set(['scaffold', 'lanterns', 'smoke']);   // 燈籠串跨街、煙柱：不當實體比
const TOWN = new Set(['blocks', 'osmtown']);
// 行人、樹幹的模型是細長柱，擦到牆邊幾十公分看不出來
const TOLS = { crowd: 0.3, tree: 0.4, porters: 0.3 };

const shiftPt = (p, dx, dz) => [p[0] + dx, p[1] + dz];
function shift(it, dx, dz) {
  if (it.type === 'repeat') return { ...it, item: [].concat(it.item).map(s => shift(s, dx, dz)) };
  const o = { ...it };
  if (o.at) o.at = shiftPt(o.at, dx, dz);
  if (o.points && typeof o.points !== 'string') o.points = o.points.map(p => shiftPt(p, dx, dz));
  if (o.rect) o.rect = { ...o.rect, at: shiftPt(o.rect.at, dx, dz) };
  if (o.ring) o.ring = { ...o.ring, at: shiftPt(o.ring.at, dx, dz) };
  if (o.min) { o.min = shiftPt(o.min, dx, dz); o.max = shiftPt(o.max, dx, dz); }
  return o;
}
/** repeat 展開成一件一件（和 era-scene.js 的 repeat 同一套位移） */
export function expand(items) {
  const out = [];
  for (const it of [].concat(items || [])) {
    if (it.type === 'merged') { out.push(...expand(it.items)); continue; }   // 合併圖項：逐件量
    if (it.type !== 'repeat') { out.push(it); continue; }
    const offs = it.offsets || (it.ring ? Array.from({ length: it.ring.count }, (_, i) => { const a = (it.ring.start || 0) + i * (it.ring.step ?? Math.PI * 2 / it.ring.count); return [it.ring.at[0] + Math.cos(a) * it.ring.r[0], it.ring.at[1] + Math.sin(a) * it.ring.r[1]]; })
      : Array.from({ length: it.count }, (_, i) => [it.step[0] * i, it.step[1] * i]));
    for (const [dx, dz] of offs) out.push(...expand([].concat(it.item).map(s => shift(s, dx, dz))));
  }
  return out;
}

const glbBounds = new Map(), io = new NodeIO();
async function modelBox(url) {
  if (!glbBounds.has(url)) glbBounds.set(url, io.read(new URL(url, ROOT).pathname).then(doc => getBounds(doc.getRoot().listScenes()[0])).catch(() => null));
  return glbBounds.get(url);
}

const label = (it, gname) => `${gname}·${it.type}${it.name ? ':' + it.name : it.text ? ':' + it.text : it.gen ? ':' + it.gen : ''}`;

/**
 * 一份年代資料檔 → { eras: [{ id, year, solids }], skipped }
 * solids：scene-qa 的格式；id＝「群組#序號」、owner＝同一圖項（零件之間不互比）。
 */
export async function eraSceneSolids(id) {
  const def = JSON.parse(read(`data/eras/${id}.json`));
  const base = def.groupsFrom ? JSON.parse(read(`data/eras/${def.groupsFrom}.json`)) : def;
  const groups = base.groups || {};
  const win = sandbox(), K = win.eraSceneKit(THREE, { ...base, materials: base.materials, shapes: base.shapes });
  const byGroup = {}, skipped = new Set();
  for (const [gname, gd] of Object.entries(groups)) {
    const solids = [];
    let n = 0;
    for (const it of expand(gd.items)) {
      const key = `${gname}#${n++}`, lab = label(it, gname);
      if (FLAT.has(it.type) || WRAP.has(it.type)) continue;
      if (it.type === 'model') {
        const b = await modelBox(it.url); if (!b) { skipped.add('model ' + it.url); continue; }
        const s = it.scale ?? 1, w = (b.max[0] - b.min[0]) * s, d = (b.max[2] - b.min[2]) * s, cx = (b.max[0] + b.min[0]) / 2 * s, cz = (b.max[2] + b.min[2]) / 2 * s;
        const c = Math.cos(it.yaw || 0), sn = Math.sin(it.yaw || 0);
        solids.push({ id: key, label: lab, owner: key, type: it.type, name: it.name || it.url, hull: rectHull([it.at[0] + cx * c + cz * sn, it.at[1] - cx * sn + cz * c], w, d, it.yaw || 0), y0: (it.y || 0) + b.min[1] * s, y1: (it.y || 0) + b.max[1] * s });
        continue;
      }
      if (it.type === 'shophouses') {
        // 立面店屋：一棟一件（輪廓凸包，高度依樓層＋山頭）；同一個 owner
        it.list.forEach((b, i) => solids.push({ id: `${key}.${i}`, label: lab + ' 店屋', owner: 'town:' + gname, type: it.type, hull: hull2d(b.p), y0: 0, y1: 3.85 + ((b.floors || 2) - 1) * 3.5 + 1.5 }));
        continue;
      }
      if (it.type === 'qingshops') {
        // 清末細節店屋：一間一件（臨街簷口到後落屋簷的長方形；高度依層數＋屋頂）
        it.list.forEach((L, i) => { const s = Math.sin(L.yaw), c = Math.cos(L.yaw), dz = (L.d - .6) / 2 + .05;
          solids.push({ id: `${key}.${i}`, label: lab + ' 店屋', owner: 'town:' + gname, type: it.type, hull: rectHull([L.at[0] + s * dz, L.at[1] + c * dz], L.w, L.d + .9, L.yaw), y0: 0, y1: (L.f === 2 ? 6.4 : 3.5) + 2.5 }); });
        continue;
      }
      if (it.type === 'porters') {
        // 挑夫小人：一人一件（腳下的柱身中心＋0.5 m 半徑），扁擔、竹簍不另外比
        it.items.filter(p => p.type === 'cylinder' && p.mat === '@coolieleg').forEach((p, i) => solids.push({ id: `${key}.${i}`, label: lab + ' 挑夫', owner: `${key}.${i}`, type: it.type, hull: rectHull(p.at, .45, .45, 0), y0: p.y - p.h / 2, y1: p.y + 1.3, tol: .3 }));
        continue;
      }
      if (TOWN.has(it.type)) {
        // 街屋群：一棟一件（凸包）；所有街屋同一個 owner，只拿來和別的東西比
        const orig = K.B.blocks, list = [];
        K.B.blocks = (g, b) => { list.push(...b.list); };
        try { K.add(new THREE.Group(), it); } finally { K.B.blocks = orig; }
        list.forEach((b, i) => solids.push({ id: `${key}.${i}`, label: lab + ' 街屋', owner: 'town:' + gname, type: it.type, hull: hull2d(b.p), y0: 0, y1: b.h }));
        continue;
      }
      const g = new THREE.Group();
      try { K.add(g, it); } catch (e) { if (process.env.QA_DEBUG) console.error(e); skipped.add(it.type + '（' + e.message + '）'); continue; }
      if (!g.children.length) { skipped.add(it.type); continue; }
      for (const p of objectSolids(g, THREE, { label: key, owner: key })) solids.push({ ...p, label: lab, type: it.type, name: it.name, ...(TOLS[it.type] ? { tol: TOLS[it.type] } : {}) });
    }
    byGroup[gname] = { world: gd.world ?? 0, solids };
  }
  const eras = def.eras.filter(e => !e.goto).map(e => ({ id: e.id, year: e.year, world: e.world ?? 0, groups: e.groups || [], solids: (e.groups || []).flatMap(g => byGroup[g]?.solids || []) }));
  return { id, eras, skipped: [...skipped] };
}

export const eraFiles = () => readdirSync(new URL('data/eras/', ROOT)).filter(f => f.endsWith('.json')).map(f => f.replace(/\.json$/, ''));

// 直接執行：列出每個年代的問題（node tools/qa/era-solids.mjs [資料檔 id]）
if (import.meta.url === `file://${process.argv[1]}`) {
  const { checkScene, describe } = await import('../../src/shared/scene-qa.js');
  const { qaRules } = await import('./scene-qa-rules.mjs');
  let bad = 0;
  for (const id of process.argv[2] ? [process.argv[2]] : eraFiles()) {
    const r = await eraSceneSolids(id), rule = qaRules(id);
    for (const e of r.eras) {
      const { errors, known, count } = checkScene(e.solids, rule);
      bad += errors.length;
      console.log(`${id} ${e.year}：${count} 件，${errors.length ? errors.length + ' 個問題' : '沒問題'}${known.length ? `（另有 ${known.length} 個已知待修）` : ''}`);
      for (const x of errors.slice(0, 30)) console.log('   ✗', describe(x));
      for (const x of known.slice(0, 30)) console.log('   △', describe(x), '—', x.why);
    }
    if (r.skipped.length) console.log('  略過：', r.skipped.join('、'));
  }
  process.exitCode = bad ? 1 : 0;
}
