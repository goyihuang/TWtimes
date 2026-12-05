// 第五批：八面體看板樹、車流、像素轉場的純函式測試（不需要 WebGL）
import fs from 'fs';
import { buildNetwork, createTraffic, density } from '../src/streetscape/traffic.js';
import { revealed, SCREEN_MODES, isScreenMode, screenSeconds } from '../src/shared/pixel-transition.js';
import { TRANSITION_MODES } from '../src/shared/era-grow.js';
import { impostorSupported, TREE_KINDS, IMPOSTOR_CREDIT } from '../src/shared/impostor-trees.js';
const assert = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1 } else console.log('ok', m) };

// ── 車道網 ──
const drives = [
  { run: [[-300, 0], [0, 0], [300, 0]], width: 16, major: true, oneway: 0 },
  { run: [[0, -300], [0, 0], [0, 100], [0, 300]], width: 12, major: true, oneway: 0 },
  { run: [[0, 100], [150, 100]], width: 6, major: false, oneway: 1 },
];
const net = buildNetwork(drives);
assert(net.links.length === 5 * 2 + 1, `路段在路口切開：雙向 5 段 ×2＋單行 1 段（${net.links.length}）`);
assert(net.links.filter(L => L.from === '150.0,100.0').length === 0, '單行道只有順向');
assert(net.signals.has('0.0,0.0') && net.signals.size === 1, '主要道路十字路口有紅綠燈，巷口沒有');
const toC = net.links.filter(L => L.to === '0.0,0.0');
assert(new Set(toC.map(L => L.phase)).size === 2 && toC.filter(L => L.phase === 0).length === 2, '號誌兩相位：東西向一組、南北向一組');
assert(net.links.every(L => L.rev ? L.rev.rev === L : L.oneway), '雙向路段互為反向');
// ── 模擬 ──
const tr = createTraffic(drives, { seed: 3, radius: 250 });
tr.warm(40);
const on = tr.cars.filter(c => c.on);
assert(on.length > 10, `有車在跑（${on.length} 台）`);
assert(on.every(c => Number.isFinite(c.px) && Number.isFinite(c.pz) && c.v >= 0 && c.s >= 0 && c.s <= c.link.len + 0.01), '位置、速度都合理');
// 同車道不重疊（前後車中心距離 ≥ 半車長和）
let overlap = 0;
const lanes = new Map(); for (const c of on) { const k = c.link.id + ':' + c.lane; (lanes.get(k) || lanes.set(k, []).get(k)).push(c); }
for (const arr of lanes.values()) { arr.sort((a, b) => a.s - b.s); for (let i = 1; i < arr.length; i++) if (arr[i].s - arr[i - 1].s < (arr[i].type.L + arr[i - 1].type.L) / 2 - 0.5) overlap++; }
assert(overlap === 0, '同車道沒有車子疊在一起');
// 靠右行駛：往東開的車在路中心線南側（+z）
const east = on.filter(c => c.link.pts[0][1] === 0 && c.link.pts[c.link.pts.length - 1][0] > c.link.pts[0][0] && Math.abs(c.px) > 30);
assert(east.length === 0 || east.every(c => c.pz > 0), `靠右行駛（往東 ${east.length} 台都在南側車道）`);
assert(density(8) > density(13) && density(13) > density(3) && density(18) > density(23), '車量：尖峰 > 白天 > 深夜');
tr.setHour(3); for (let i = 0; i < 1200; i++) tr.update(0.1);
assert(tr.cars.filter(c => c.on).length < on.length, `深夜車變少（${tr.cars.filter(c => c.on).length} 台）`);
assert(createTraffic([], {}).cars.length === 0, '沒有道路時不建車流');

// ── 像素轉場 ──
for (const m of Object.keys(SCREEN_MODES)) {
  if (m === 'pixel') continue;
  const count = p => { let n = 0; for (let y = 0; y < 40; y++) for (let x = 0; x < 64; x++) n += revealed(m, p, x, y, 64, 40); return n; };
  const seq = [0, 0.2, 0.4, 0.6, 0.8, 1].map(count);
  assert(seq[0] === 0 && seq[5] === 64 * 40 && seq.every((v, i) => !i || v >= seq[i - 1]), `${SCREEN_MODES[m]}：從無到全部、只增不減（${seq.join('→')}）`);
}
assert(Object.keys(SCREEN_MODES).every(k => TRANSITION_MODES[k] && isScreenMode(k)) && !isScreenMode('grow') && TRANSITION_MODES.cut, '全站轉場選單含像素轉場');
assert(screenSeconds(3.2) > 1 && screenSeconds(3.2) < 2 && screenSeconds(20) === 2.6 && screenSeconds(0.1) === 0.6, '像素轉場時間 0.6–2.6 秒');
for (const f of ['src/shared/station-engine.js', 'src/anping/main.js', 'src/shared/legacy-bridge.js']) assert(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8').includes('SCREEN_MODES'), `${f} 列出像素轉場`);
assert(/twScreenTransition\?\.\(renderer\.domElement\)/.test(fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8')), 'app.js 換年代時會呼叫像素轉場');

// ── 看板樹 ──
assert(TREE_KINDS.join() === 'broad,banyan,palm' && /CC BY 4\.0/.test(IMPOSTOR_CREDIT), '三種樹、標示 CC BY 4.0 出處');
assert(impostorSupported(null) === false && impostorSupported({ capabilities: { isWebGL2: false } }) === false, 'WebGL1 不用看板樹（退回原本的樹）');
const build = fs.readFileSync(new URL('../src/streetscape/build.js', import.meta.url), 'utf8');
assert(build.includes('impostorTrees(P.renderer') && build.includes('uHour') && build.includes('createTraffic('), '現代街景接上看板樹、窗戶熄燈、車流');
assert(fs.readFileSync(new URL('../src/shared/look.js', import.meta.url), 'utf8').includes('userData.impostor'), '線稿風格的法線圖不畫看板樹（避免方框輪廓）');
