// 地點今昔檔案（src/shared/place-dossier.js）與規則式指令（src/shared/commands.js）、全站搜尋的指令連結
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildDossier, eraOf, yearNum, ERAS8, dossierHref, parseDossierParam, mapsAt } from '../src/shared/place-dossier.js';
import { parseCommand } from '../src/shared/commands.js';
import { buildEntries, resolveCommand, bestPlace, histForYear } from '../src/shared/site-search.js';
const j = f => JSON.parse(readFileSync('public/data/' + f, 'utf8'));
const data = { registry: j('scene-registry.json'), places: j('places-101.json'), buildings: j('buildings.json'), heritage: j('heritage/tw-heritage.json'), chronicle: j('chronicle.json'), compare: j('compare.json'), videos: j('videos.json') };

// ── 八時代 ──
assert.equal(ERAS8.length, 8);
assert.equal(eraOf(-30000), 'ice'); assert.equal(eraOf(-3000), 'prehistory'); assert.equal(eraOf(1644), 'dutch'); assert.equal(eraOf(1662), 'koxinga');
assert.equal(eraOf(1683), 'qing'); assert.equal(eraOf(1895), 'japanese'); assert.equal(eraOf(1946), 'postwar'); assert.equal(eraOf(2026), 'modern'); assert.equal(eraOf(NaN), null);
assert.equal(yearNum('1930 年代'), 1930); assert.equal(yearNum('今'), new Date().getFullYear()); assert.equal(yearNum('戰後'), 1960); assert.equal(yearNum(1644), 1644);

// ── 臺南驛：3D 景點、建物、對照、文資、年代記都要收到 ──
const T = buildDossier({ lat: 22.9971, lng: 120.2126 }, data);
assert.match(T.title, /臺南驛/);
assert.ok(T.near.scenes.some(o => o.s.id === 'tainan-station'), '臺南驛 3D 景點');
assert.ok(T.near.buildings.length, '附近建物');
assert.ok(T.near.compares.some(c => c.id === 'tainan-station'), '今昔對照');
assert.ok(T.near.heritage.length > 20, '府城文資很多');
assert.ok(T.near.heritage.every((o, i, a) => !i || a[i - 1].d <= o.d), '文資依距離排序');
assert.ok(T.eras.find(e => e.id === 'japanese').curated > 0, '日治有網站紀錄');
assert.ok(T.first && T.first.year < 1900, '最早紀錄在清代以前');
assert.equal(T.eras.reduce((n, e) => n + e.count, 0), T.eras.flatMap(e => e.items).length);
// 安平：最早是荷蘭時代
const A = buildDossier({ lat: 23.0015, lng: 120.1606 }, data);
assert.equal(eraOf(A.first.year), 'dutch', '安平最早紀錄是荷西時代');
// 臺北車站：時代層景點（臺北盆地）半徑較大也要算進來
const P = buildDossier({ lat: 25.0477, lng: 121.5171 }, data);
assert.ok(P.near.scenes.some(o => o.s.id === 'taipei-basin'), '臺北盆地時代層');
assert.ok(P.near.videos.length, '臺北有影片');
// 山裡：沒有資料也不能壞，要給最近的 3D 景點
const M = buildDossier({ lat: 23.6, lng: 121.0 }, data);
assert.equal(M.total, 0); assert.ok(M.near.nearestScene, '給最近的 3D 景點'); assert.ok(M.title);
// 古地圖：Corona 只到嘉義以北
assert.ok(!mapsAt({ lat: 22.99, lng: 120.2 }).some(m => m.id === 'Taiwan_Corona_1966'));
assert.ok(mapsAt({ lat: 25.04, lng: 121.5 }).some(m => m.id === 'Taiwan_Corona_1966'));
// 網址
assert.deepEqual(parseDossierParam('?' + dossierHref({ lat: 22.9971, lng: 120.2126 }).split('?')[1]), { lat: 22.9971, lng: 120.2126 });
assert.deepEqual(parseDossierParam('?dos=25.05,121.5'), { lat: 25.05, lng: 121.5 });
assert.equal(parseDossierParam('?dos=1&ll=35,139'), null, '臺灣以外不開');
assert.equal(parseDossierParam('?place=tw'), null);

// ── 指令 ──
const C = t => parseCommand(t);
assert.deepEqual([C('飛到臺南驛').type, C('飛到臺南驛').q], ['fly', '臺南驛']);
assert.equal(C('請帶我去台中車站').q, '臺中車站', '台→臺、去客套話');
assert.equal(C('去西門町吧').q, '西門町');
assert.deepEqual([C('臺北車站的今昔檔案').type, C('臺北車站的今昔檔案').q], ['dossier', '臺北車站']);
assert.equal(C('安平以前長什麼樣子').q, '安平');
assert.ok(C('這裡有什麼').here);
assert.equal(C('開古地圖 1904').year, 1904); assert.equal(C('1921年的古地圖').year, 1921); assert.ok(C('關掉古地圖').off);
assert.equal(C('切到晚上').h, 20.5); assert.equal(C('黃昏。').type, 'hour');
assert.equal(C('下雨').w, 'rain'); assert.equal(C('打開文資').on, true); assert.equal(C('關掉文資').on, false);
assert.equal(C('全臺俯瞰').type, 'island'); assert.equal(C('我附近').type, 'near'); assert.equal(C('隨便帶我去一個地方').type, 'random');
for (const t of ['臺南驛', '1936', '旗袍', '總督府', '', '   ']) assert.equal(C(t), null, '一般搜尋不是指令：' + t);

// ── 全站搜尋：指令換成連結 ──
const E = buildEntries(data);
assert.ok(E.filter(e => e.kind === 'building' && Number.isFinite(e.lat)).length >= 10, '建物有座標');
assert.equal(bestPlace(E, '臺南驛')?.id, 'tainan-station');
const R = t => resolveCommand(parseCommand(t), E, { rand: () => 0 });
assert.match(R('飛到臺南驛').href, /^\.\/\?place=tw&id=tainan-station$/);
assert.match(R('臺北車站的今昔檔案').href, /dos=1/);
assert.match(R('開古地圖 1904').href, /learn=1&hist=JM20K_1904/, '古地圖只在學習區');
assert.equal(histForYear(1940).id, 'AM50K_1944'); assert.equal(histForYear(null).id, 'JM20K_1904');
assert.match(R('切到晚上').href, /t=20\.5/); assert.match(R('我附近').href, /dos=me/);
assert.match(R('隨便帶我去一個地方').href, /dos=1/);
assert.equal(R('飛到zzzxxqqq'), null);
console.log('place-dossier ok');
