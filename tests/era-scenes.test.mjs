// 年代場景資料檔（public/data/eras/*.json，app.js 街景引擎用）：格式、群組、材質、形狀、模型與跨引擎年代
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
const dir = new URL('../public/data/eras/', import.meta.url);
const src = readFileSync(new URL('../public/era-scene.js', import.meta.url), 'utf8');
const TYPES = new Set([...src.matchAll(/^ {6}(\w+)\(g, it\)/gm)].map(m => m[1]));
const INDEX = [...src.matchAll(/\{ id: '([\w-]+)', place: '(\w[\w-]*)'(?:, also: \[([^\]]*)\])?, geo: '(\w+)' \}/g)].map(m => ({ id: m[1], place: m[2], also: (m[3] || '').match(/[\w-]+/g) || [] }));
assert(TYPES.has('building') && TYPES.has('model') && TYPES.has('repeat'), '讀得到建構器清單');
const files = readdirSync(dir).filter(f => f.endsWith('.json'));
for (const f of files) {
  const d = JSON.parse(readFileSync(new URL(f, dir)));
  assert.equal(d.id + '.json', f, `${f}：id 與檔名一致`);
  assert(INDEX.some(e => e.id === d.id && e.place === d.place), `${f}：要列在 era-scene.js 的 ERA_SCENE_INDEX（place ${d.place}）`);
  assert(d.eras?.length >= 2, `${f}：至少兩個年代`);
  assert.equal(new Set(d.eras.map(e => e.id)).size, d.eras.length, `${f}：年代 id 不重複`);
  assert(d.eras.some(e => !e.goto && (e.world ?? 0) === 0) || d.eras.some(e => !e.goto && e.world === 1), `${f}：至少一個本場景的年代`);
  // groupsFrom：同一張地圖的第二條時間軸只列年代，群組沿用另一份（例：taipei-station → taipei-walls），且兩份要用同一張地圖
  if (d.groupsFrom) { assert(!d.groups, `${f}：有 groupsFrom 就不要再定義 groups`); const geo = id => src.match(new RegExp(`id: '${id}'[^}]*geo: '(\\w+)'`))?.[1]; assert.equal(geo(d.id), geo(d.groupsFrom), `${f}：groupsFrom 要同一張地圖`); }
  const base = d.groupsFrom ? JSON.parse(readFileSync(new URL(d.groupsFrom + '.json', dir))) : null;
  if (base) d.materials = base.materials, d.shapes = base.shapes;
  const groups = base ? base.groups : d.groups || {};
  for (const e of d.eras) {
    for (const k of ['id', 'year', 'name', 'story']) assert(e[k], `${f} ${e.id}：缺 ${k}`);
    for (const ev of e.evidence || []) assert(['A', 'B', 'C'].includes(ev[1]), `${f} ${e.id}：可信度只能是 A／B／C`);
    if (e.goto) { assert(/^\.\/\?place=/.test(e.goto), `${f} ${e.id}：goto 要是 ./?place=… 的站內網址`); continue; }
    assert([0, 1].includes(e.world ?? 0), `${f} ${e.id}：world 只能是 0（昔）或 1（今）`);
    for (const g of e.groups || []) {
      assert(groups[g], `${f} ${e.id}：找不到群組 ${g}`);
      assert.equal(groups[g].world ?? 0, e.world ?? 0, `${f} ${e.id}：群組 ${g} 與年代不在同一個世界`);
    }
  }
  // 同一份資料給多個地點（also）：每個地點都要在 app.js places 裡
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  for (const k of [d.place, ...(INDEX.find(e => e.id === d.id).also)]) assert(app.includes(`key:'${k}'`), `${f}：app.js places 缺地點 ${k}`);
  const walk = (it, where) => {
    for (const sub of [].concat(it)) {
      assert(TYPES.has(sub.type), `${where}：未知圖項 ${sub.type}`);
      for (const m of [sub.mat, sub.cap]) if (typeof m === 'string' && m[0] === '@') assert(d.materials?.[m.slice(1)], `${where}：找不到材質 ${m}`);
      if (typeof sub.points === 'string') assert(d.shapes?.[sub.points.replace(/^@/, '')], `${where}：找不到形狀 ${sub.points}`);
      if (sub.type === 'model') assert(existsSync(new URL('../public/' + sub.url, import.meta.url)), `${where}：找不到模型 ${sub.url}`);
      if (sub.type === 'repeat') walk(sub.item, where + ' repeat');
    }
  };
  for (const [n, g] of Object.entries(groups)) walk(g.items || [], `${f} 群組 ${n}`);
  console.log(`ok ${f}：${d.eras.map(e => e.year + (e.goto ? '↗' : '')).join(' → ')}`);
}
assert(files.length >= 1, '至少一個年代場景');
console.log('era-scenes：資料檔檢查通過');

// 外掛場景包（?pack=）：合併規則——材質／群組合併、年代插在 after 後面、同 id 取代、沒有 after 排到同世界最後
{
  const win = {}; const fn = new Function('window', 'location', 'XMLHttpRequest', src.slice(src.indexOf('window.eraScenePack'), src.indexOf('function applyPacks')));
  fn(win, { search: '' }, null);
  const def = { eras: [{ id: 'a', world: 0 }, { id: 'b', world: 0 }, { id: 'now', world: 1 }], groups: { g1: { items: [] } }, materials: { m: '#000' } };
  win.eraScenePack(def, { materials: { n: '#fff' }, groups: { g2: { items: [] } }, eras: [{ id: 'x', after: 'a', world: 0 }, { id: 'y', world: 0 }, { id: 'b', world: 0, name: '新' }] });
  assert.deepEqual(def.eras.map(e => e.id), ['a', 'x', 'b', 'y', 'now'], '場景包年代順序');
  assert.equal(def.eras.find(e => e.id === 'b').name, '新', '同 id 年代被包取代');
  assert(def.groups.g1 && def.groups.g2 && def.materials.m && def.materials.n, '群組與材質合併');
  assert(!('after' in def.eras[1]), 'after 不留在年代資料裡');
  assert(!readdirSync(new URL('../public/', import.meta.url)).includes('packs') || !existsSync(new URL('../public/packs/.keep', import.meta.url)), '場景包資料夾不進 repo');
}
console.log('外掛場景包 OK');
