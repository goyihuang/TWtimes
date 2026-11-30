// 場景小互動（src/shared/wonders.js）、種子網址（seed.js）、印章帖（stamps.js）、片場自動街景（studio/adjacency.js）與搭景分享網址
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeRng, hash32, dailyLuck, cleanLuck, subRng } from '../src/shared/seed.js';
import { eraYear, activeAt, isNight, validatePlace } from '../src/shared/wonders.js';
import { award, progress, loadStamps } from '../src/shared/stamps.js';
import { autoStreet, toLocal, toWorld } from '../src/studio/adjacency.js';
import { emptyDoc, normalize, encodeShare, decodeShare } from '../src/studio/doc.js';

// ── 種子：同一個種子同一串亂數，不同種子不同 ──
const seq = s => { const r = makeRng(s); return Array.from({ length: 5 }, r); };
assert.deepEqual(seq('20261130'), seq('20261130'));
assert.notDeepEqual(seq('20261130'), seq('20261201'));
assert.ok(seq('x').every(v => v >= 0 && v < 1));
assert.notDeepEqual(seq(hash32('a|0')), Array.from({ length: 5 }, subRng('a', '1')));
assert.equal(dailyLuck(new Date(2026, 10, 30)), '20261130');
assert.equal(cleanLuck('ab c<script>/1'), 'abcscript1');

// ── 年代與時刻 ──
assert.equal(eraYear({ id: 'past', year: '1930 年代' }), 1930);
assert.equal(eraYear({ id: 'now', year: '當代' }), 2026);
assert.equal(eraYear({ id: '1644', year: '1644' }), 1644);
assert.ok(activeAt({ years: [1900, 1955] }, 1936, 12));
assert.ok(!activeAt({ years: [1900, 1955] }, 1970, 12));
assert.ok(activeAt({ hours: [18, 5] }, 2026, 23) && activeAt({ hours: [18, 5] }, 2026, 3) && !activeAt({ hours: [18, 5] }, 2026, 12));
assert.ok(isNight(21) && isNight(4) && !isNight(12));

// ── 資料檔：每個地點的圖項類型、座標、印章都對得上 ──
const data = JSON.parse(readFileSync('public/data/wonders.json', 'utf8'));
const errs = Object.entries(data.places).flatMap(([k, p]) => validatePlace(k, p));
assert.deepEqual(errs, [], errs.join('\n'));
const ids = Object.values(data.places).flatMap(p => (p.stamps || []).map(s => s.id));
assert.equal(new Set(ids).size, ids.length, '印章 id 全站不可重複');
for (const [k, p] of Object.entries(data.places)) if (p.stamps?.length) assert.ok(p.festival?.at, `${k} 有印章就要有祭典之夜的煙火位置`);
assert.ok(validatePlace('x', { items: [{ type: 'ufo' }] }).length, '不認得的類型要報錯');
assert.ok(validatePlace('x', { stamps: [{ id: 'a', name: 'A' }], items: [] }).length, '沒有圖項會給的印章要報錯');

// ── 印章帖 ──
const mem = new Map(), store = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
assert.equal(award('tc-cat', 'station', store), true);
assert.equal(award('tc-cat', 'station', store), false, '同一枚章只蓋一次');
assert.deepEqual(progress([{ id: 'tc-cat' }, { id: 'tc-clock' }], store), { got: 1, total: 2, done: false });
award('tc-clock', 'station', store);
assert.equal(progress([{ id: 'tc-cat' }, { id: 'tc-clock' }], store).done, true);
assert.equal(Object.keys(loadStamps(store)).length, 2);

// ── 片場自動街景 ──
const it = (id, asset, at, yaw = 0, params = {}) => ({ id, asset, at, yaw, params });
assert.deepEqual(toLocal({ at: [1, 2], yaw: 37 }, toWorld({ at: [1, 2], yaw: 37 }, [3, 4])).map(v => +v.toFixed(6)), [3, 4]);
{
  // 三棟並排（其中一棟稍微歪 2°、前後差 0.3 m）＋一棟離很遠＋站房
  const r = autoStreet([it('a', 'shophouse', [0, 0], 0, { width: 5, arcade: 0 }), it('b', 'shophouse', [5.2, 0], 0, { width: 5, arcade: 2.5 }), it('c', 'shophouse', [10.4, 0.3], 2, { width: 5 }), it('d', 'shophouse', [30, 0]), it('s', 'taichung-1917', [0, -80])],
    x => x.asset === 'taichung-1917' ? [60, 20] : null);
  assert.deepEqual([...r.arcade.keys()].sort(), ['a', 'b', 'c'], '相鄰三棟成一排，遠的那棟不算');
  assert.ok([...r.arcade.values()].every(v => v === 2.5), '整排騎樓取最深的');
  assert.equal(r.rows.length, 1);
  assert.equal(r.extras.filter(e => e.auto === 'lamp').length, 2);
  assert.equal(r.plazas.length, 1, '站房前面空著要鋪廣場');
  assert.ok(r.plazas[0].at[1] > -80, '廣場在站房正面（+Z）');
  assert.equal(r.extras.find(e => e.auto === 'plaza').params.surface, 'terrazzo', '日治站房配洗石子廣場');
}
{
  // 轉 90° 的兩棟（沿 Z 排）也認得；中間隔 5 m 就不算相鄰；站前已經有地坪就不補
  const r = autoStreet([it('a', 'shophouse', [0, 0], 90), it('b', 'shophouse', [0, -5], 90), it('c', 'shophouse', [0, -15], 90), it('s', 'tainan-1936', [0, 0], 0), it('p', 'plaza', [0, 30], 0, { w: 60, d: 40 })], () => [50, 20]);
  assert.deepEqual([...r.arcade.keys()].sort(), ['a', 'b']);
  assert.equal(r.plazas.length, 0);
  assert.equal(autoStreet([it('a', 'shophouse', [0, 0], 0), it('b', 'shophouse', [5, 0], 180)]).arcade.size, 0, '背對背不算一排');
}

// ── 片場分享網址：壓縮後還原成同一份場景 ──
{
  const d = emptyDoc('分享測試'); d.env.hour = 19.25; d.env.weather = 'rain';
  d.items.push({ id: 'i1', asset: 'shophouse', at: [1, 2], y: 0, yaw: 90, scale: 1, params: { sign: '茶莊', floors: 3 } });
  const s = await encodeShare(d);
  assert.match(s, /^[\w-]+$/, '只用網址安全字元');
  const back = normalize(await decodeShare(s)).doc;
  assert.equal(back.title, '分享測試'); assert.equal(back.env.hour, 19.25); assert.equal(back.env.weather, 'rain'); assert.equal(back.env.autoStreet, true);
  assert.deepEqual(back.items[0].params, { sign: '茶莊', floors: 3 });
}
console.log('wonders ok');
