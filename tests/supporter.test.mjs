// 支持者通行證、片場輸出分級（functions/_lib/pass.js、functions/api/*、src/studio/tier.js、src/shared/supporter.js）
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { signPass, verifyPass, codeMatches, emailKey, grantDays, extendExp, DAY, monthOf, monthCode, activeCodes } from '../functions/_lib/pass.js';
import { onRequestPost as monthApi } from '../functions/api/supporter/month.js';
import { handleKofi } from '../functions/api/kofi.js';
import { onRequestPost as redeem } from '../functions/api/supporter/redeem.js';
import { onRequestPost as check } from '../functions/api/supporter/check.js';
import { parsePacks } from '../functions/api/supporter/packs.js';
import { TIERS, resAllowed, clampRes, markOn, filmLimit, canDownload, DOWNLOADS } from '../src/studio/tier.js';
import { decodePass, readPass, currentTier, apiBase, STORE, supporterBoxHTML } from '../src/shared/supporter.js';

const SECRET = 'test-secret-0123456789abcdef', now = 1_800_000_000;

// 通行證：簽、驗、過期、竄改
const tok = await signPass(SECRET, { via: 'code', exp: now + 10 * DAY, now });
assert.equal((await verifyPass(SECRET, tok, now)).via, 'code');
assert.equal(await verifyPass(SECRET, tok, now + 11 * DAY), null, '過期要失效');
assert.equal(await verifyPass('another-secret-0123456789', tok, now), null, '換金鑰全部失效');
const [v, body, sig] = tok.split('.');
const forged = Buffer.from(JSON.stringify({ t: 'supporter', via: 'code', iat: now, exp: now + 999 * DAY })).toString('base64url');
assert.equal(await verifyPass(SECRET, `${v}.${forged}.${sig}`, now), null, '改到期日要被擋');
await assert.rejects(signPass('short', { via: 'code', exp: now + 1 }));

// 通行碼：忽略大小寫、空白、連字號；多組並存；太短不算
assert.ok(codeMatches('tw-2026 dec', 'TW2026DEC'));
assert.ok(codeMatches('TW2027JAN', 'TW2026DEC, TW2027JAN'));
assert.ok(!codeMatches('TW2026', 'TW2026DEC'));
assert.ok(!codeMatches('abc', 'abc'));
assert.ok(!codeMatches('ANYTHING', ''));

// 信箱只存雜湊；大小寫、空白一樣
const k1 = await emailKey(' Fan@Example.com '), k2 = await emailKey('fan@example.com');
assert.equal(k1, k2); assert.ok(k1.startsWith('kofi:') && !k1.includes('example'));
assert.equal(await emailKey('nope'), null);

// Ko-fi 付款 → 天數
assert.equal(grantDays({ type: 'Subscription', amount: '3.00' }), 35);
assert.equal(grantDays({ type: 'Donation', amount: '3.00' }), 31);
assert.equal(grantDays({ type: 'Tip', amount: '3.00' }), 31, 'Ko-fi 單次贊助的 type 是 Tip');
assert.equal(grantDays({ type: 'Donation', amount: '1.00' }, { KOFI_MIN_AMOUNT: '3' }), 0);
assert.equal(grantDays({ type: 'Donation', amount: '5' }, { KOFI_DONATION_DAYS: '0' }), 0);
assert.equal(grantDays({ type: 'Commission' }), 0);
assert.equal(extendExp(now + 5 * DAY, 35, now), now + 40 * DAY, '還沒到期就往後加');
assert.equal(extendExp(now - 5 * DAY, 35, now), now + 35 * DAY, '過期從今天算');

// 每月自動換碼（臺灣時間）
const tw = (iso) => Math.floor(Date.parse(iso) / 1000);
assert.deepEqual(monthOf(tw('2026-12-31T16:30:00Z')), { y: 2027, m: 1, day: 1 }, '臺灣時間跨月');
assert.deepEqual(monthOf(tw('2026-12-15T00:00:00Z'), 1), { y: 2027, m: 1, day: 1 });
assert.deepEqual(monthOf(tw('2027-01-15T00:00:00Z'), -1), { y: 2026, m: 12, day: 1 });
const dec = await monthCode(SECRET, { y: 2026, m: 12 }), jan = await monthCode(SECRET, { y: 2027, m: 1 });
assert.match(dec, /^TW2612-[A-HJ-NP-Z2-9]{4}$/); assert.notEqual(dec, jan);
assert.equal(dec, await monthCode(SECRET, { y: 2026, m: 12 }), '同月同碼');
assert.notEqual(dec, await monthCode(SECRET + 'x', { y: 2026, m: 12 }), '換金鑰碼就不同');
assert.deepEqual(await activeCodes(SECRET, tw('2027-01-03T00:00:00Z')), [jan, dec], '月初 7 天舊碼還能用');
assert.deepEqual(await activeCodes(SECRET, tw('2027-01-10T00:00:00Z')), [jan], '過了寬限只剩本月');

// 假 KV
const kv = () => { const m = new Map(); return { m, async get(k, t) { const x = m.get(k); return x == null ? null : t === 'json' ? JSON.parse(x) : x; }, async put(k, val) { m.set(k, val); } }; };
const env = { TOKEN_SECRET: SECRET, KOFI_VERIFY_TOKEN: 'kofi-verify', SUPPORTER_CODE: 'TW-2026-DEC', SUPPORTERS: kv() };
const pay = { verification_token: 'kofi-verify', message_id: 'm1', type: 'Subscription', amount: '3.00', email: 'Fan@Example.com', tier_name: '今昔會員', from_name: 'Fan', message: 'hi' };
assert.equal((await handleKofi({ ...pay, verification_token: 'wrong' }, env, now)).status, 403, 'webhook 驗證碼不對要擋');
const r1 = await handleKofi(pay, env, now);
assert.equal(r1.note, 'ok'); assert.equal(r1.rec.exp, now + 35 * DAY);
assert.equal((await handleKofi(pay, env, now)).note, 'dup', '同一筆不能重複加天數');
assert.equal((await handleKofi({ ...pay, message_id: 'm2' }, env, now)).rec.exp, now + 70 * DAY, '下個月扣款續期');
const stored = [...env.SUPPORTERS.m.values()].join(' ');
assert.ok(!/example|Fan|hi"/.test(stored), 'KV 不能存信箱、名字、留言');

// API：redeem、check
const req = (body, ip = '1.1.1.1') => new Request('https://twtimes.pages.dev/api/supporter/redeem', { method: 'POST', body: JSON.stringify(body), headers: { 'CF-Connecting-IP': ip, Origin: 'https://goyihuang.github.io' } });
const thisMonth = (await activeCodes(SECRET))[0];
let res = await redeem({ request: req({ code: thisMonth.toLowerCase().replace('-', ' ') }), env });
assert.equal(res.status, 200); assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://goyihuang.github.io');
const t1 = (await res.json()).token; assert.ok(await verifyPass(SECRET, t1));
assert.equal((await redeem({ request: req({ code: 'WRONG-CODE' }), env })).status, 401);
assert.equal((await redeem({ request: req({ code: 'TW-2026-DEC' }), env })).status, 401, '站長碼不能拿來解鎖');
let mres = await monthApi({ request: req({ admin: 'tw-2026-dec' }, '3.3.3.3'), env });
assert.equal(mres.status, 200); const mj = await mres.json(); assert.equal(mj.current.code, thisMonth); assert.ok(mj.next.code);
assert.equal((await monthApi({ request: req({ admin: 'nope-nope' }, '3.3.3.4'), env })).status, 401);
assert.ok(existsSync('public/code.html') && readFileSync('public/code.html', 'utf8').includes('noindex'));
res = await redeem({ request: req({ email: 'fan@example.com' }), env });
assert.equal(res.status, 200); assert.equal((await res.json()).via, 'kofi');
assert.equal((await redeem({ request: req({ email: 'other@example.com' }), env })).status, 404);
assert.equal((await redeem({ request: req({ code: 'x' }), env: {} })).status, 503, '還沒設定金鑰就回 503');
assert.equal((await redeem({ request: req({ code: 'tw 2026 dec' }, '2.2.2.2'), env: { ...env, TOKEN_SECRET: 'short' } })).status, 503, '金鑰太短回 503 說明，不要當掉');
for (let i = 0; i < 25; i++) res = await redeem({ request: req({ code: 'GUESS' + i }, '9.9.9.9'), env });
assert.equal(res.status, 429, '亂猜要限流');
assert.equal((await check({ request: req({ token: t1 }), env })).status, 200);
assert.equal((await check({ request: req({ token: t1 + 'x' }), env })).status, 401);
assert.equal(parsePacks('[{"name":"臺南驛 4K 劇照","url":"https://drive.google.com/x"},{"name":"壞","url":"javascript:alert(1)"}]').length, 1);
assert.deepEqual(parsePacks('not json'), []);

// 片場分級
assert.ok(resAllowed('720', 'free') && !resAllowed('1080', 'free') && resAllowed('2160', 'supporter'));
assert.equal(clampRes('2160', 'free'), '720'); assert.equal(clampRes('540', 'free'), '540'); assert.equal(clampRes('2160', 'supporter'), '2160');
assert.equal(markOn({ mark: false }, 'free'), true, '免費版一定有浮水印');
assert.equal(markOn({ mark: false }, 'supporter'), false);
assert.deepEqual(filmLimit(90, 'free'), { sec: 60, cut: true, max: 60 });
assert.equal(filmLimit(90, 'supporter').cut, false);
assert.equal(TIERS.free.maxRes, '720');

// 瀏覽器端：讀通行證、到期、API 位置
const store = (val) => ({ getItem: (k) => k === STORE ? val : null });
assert.equal(decodePass(t1).via, 'code');
assert.equal(readPass(store(JSON.stringify({ token: t1 })), Date.now())?.via, 'code');
assert.equal(currentTier(store(JSON.stringify({ token: tok })), (now + 11 * DAY) * 1000), 'free');
assert.equal(currentTier(store(null)), 'free');
assert.equal(apiBase('twtimes.pages.dev'), ''); assert.equal(apiBase('abc123.twtimes.pages.dev'), '');
assert.equal(apiBase('goyihuang.github.io'), 'https://twtimes.pages.dev');
assert.ok(supporterBoxHTML().includes('data-spx-form'));

// 接線：片場用分級、浮水印強制、支持區塊有通行碼、條款有說明；金鑰不在原始碼
const main = readFileSync('src/studio/main.js', 'utf8');
for (const k of ['clampRes(', 'filmLimit(', 'setForcedMark(', 'mountSupporterBox(']) assert.ok(main.includes(k), `片場要用 ${k}`);
assert.ok(readFileSync('src/studio/compose.js', 'utf8').includes('forcedMark ||'));
assert.ok(readFileSync('src/shared/support.js', 'utf8').includes('mountSupporterBox'));
assert.ok(readFileSync('terms.html', 'utf8').includes('id="supporter"'));
assert.ok(existsSync('docs/supporter.md'));
for (const f of ['functions/api/kofi.js', 'functions/api/supporter/redeem.js', 'src/shared/supporter.js']) assert.ok(!/TW-?2026|kofi-verify|test-secret/.test(readFileSync(f, 'utf8')), `${f} 不能寫死通行碼或金鑰`);

// 下載分級（12/05 定案）：免費只能下載浮水印短片，其餘下載都要支持者
assert.equal(canDownload('video', 'free'), true);
for (const k of Object.keys(DOWNLOADS).filter(k => k !== 'video')) { assert.equal(canDownload(k, 'free'), false, `${k} 免費不能下載`); assert.equal(canDownload(k, 'supporter'), true); }
assert.equal(canDownload('unknown', 'free'), false, '沒列的下載預設要支持者');
for (const k of ["allow('photo')", "allow('glb')", "allow('cover')", "allow('package')", 'id="r_adv"', 'sideToggle']) assert.ok(main.includes(k) || readFileSync('studio.html', 'utf8').includes(k), `片場要有 ${k}`);
assert.ok(readFileSync('src/shared/site-nav.js', 'utf8').includes('guardSaving()'), '全站擋右鍵存圖');
for (const f of ['src/shared/scene-panel.js', 'src/shared/scene-tools.js', 'src/shared/share-card.js', 'src/world/main.js', 'src/streetscape/main.js', 'src/game/main.js', 'src/buildlog/main.js']) assert.ok(readFileSync(f, 'utf8').includes('requireSupporter('), `${f} 的下載要鎖`);
assert.ok(readFileSync('public/app.js', 'utf8').includes('twtimesRequireSupporter'), '我的攝影下載要鎖');

// 製作花絮（支持者限定，內容在 KV）：格式檢查、站長上傳、支持者讀、沒通行證擋
{
  const { checkPack, onRequestPost: making } = await import('../functions/api/supporter/making.js');
  const img = 'data:image/jpeg;base64,AAAA';
  assert.equal(checkPack({ entries: [] }).ok, false, '沒內容不收');
  assert.equal(checkPack({ entries: [{ title: 'a' }], images: ['http://x/a.jpg'] }).ok, false, '圖片只收 data URL');
  const c = checkPack({ title: 'T', entries: [{ title: 'a', imgs: [0, 5, 'x'] }], images: [img] });
  assert.ok(c.ok); assert.deepEqual(c.doc.entries[0].imgs, [0], '超出範圍的圖號丟掉');
  const menv = { TOKEN_SECRET: SECRET, SUPPORTER_CODE: 'ADMIN-CODE-1', SUPPORTERS: kv() };
  const mreq = (b) => new Request('https://twtimes.pages.dev/api/supporter/making', { method: 'POST', body: JSON.stringify(b), headers: { 'CF-Connecting-IP': '9.9.9.' + Math.floor(Math.random() * 250) } });
  assert.equal((await making({ request: mreq({ admin: 'wrong-code', topic: 't1', pack: { entries: [{ title: 'a' }] } }), env: menv })).status, 401, '站長碼不對不能上傳');
  assert.equal((await making({ request: mreq({ admin: 'admin code 1', topic: 't1', pack: { title: 'T', entries: [{ title: 'a', text: 'b', imgs: [0] }], images: [img] } }), env: menv })).status, 200);
  assert.equal((await making({ request: mreq({ topic: 't1' }), env: menv })).status, 401, '沒通行證不能看');
  const live = await signPass(SECRET, { via: 'code', exp: Math.floor(Date.now() / 1000) + DAY });
  const d = await (await making({ request: mreq({ token: live, topic: 't1' }), env: menv })).json();
  assert.equal(d.entries[0].title, 'a');
  assert.equal((await (await making({ request: mreq({ token: live, topic: 't1', img: 0 }), env: menv })).json()).data, img);
  assert.equal((await making({ request: mreq({ token: live, topic: 'nope' }), env: menv })).status, 404);
  assert.equal((await making({ request: mreq({ token: live, topic: '../x' }), env: menv })).status, 400);
  assert.ok(readFileSync('vite.config.js', 'utf8').includes('making.html'), '花絮頁要進建置');
}

// 站長模式：站長碼換一年期站長通行證，可代替站長碼上傳花絮、查每月碼；一般支持者通行證不行
{
  const { onRequestPost: adminApi } = await import('../functions/api/supporter/admin.js');
  const { onRequestPost: making } = await import('../functions/api/supporter/making.js');
  const aenv = { TOKEN_SECRET: SECRET, SUPPORTER_CODE: 'ADMIN-CODE-2', SUPPORTERS: kv() };
  const r = (path, b) => new Request('https://twtimes.pages.dev/api/supporter/' + path, { method: 'POST', body: JSON.stringify(b), headers: { 'CF-Connecting-IP': '8.8.8.' + Math.floor(Math.random() * 250) } });
  assert.equal((await adminApi({ request: r('admin', { admin: 'nope-nope' }), env: aenv })).status, 401);
  const { token: at } = await (await adminApi({ request: r('admin', { admin: 'admin code 2' }), env: aenv })).json();
  assert.equal(decodePass(at).via, 'admin', '站長通行證');
  assert.ok(decodePass(at).exp - Date.now() / 1000 > 300 * DAY, '至少記住大半年');
  const pack = { title: 'T', entries: [{ title: 'a' }], images: [] };
  assert.equal((await making({ request: r('making', { adminToken: at, topic: 't2', pack }), env: aenv })).status, 200, '站長通行證可上傳');
  const sup = await signPass(SECRET, { via: 'code', exp: Math.floor(Date.now() / 1000) + DAY });
  assert.equal((await making({ request: r('making', { adminToken: sup, topic: 't2', pack }), env: aenv })).status, 401, '一般支持者不能上傳');
  assert.equal((await monthApi({ request: r('month', { adminToken: at }), env: aenv })).status, 200, '站長通行證可查每月碼');
  assert.equal((await monthApi({ request: r('month', { adminToken: sup }), env: aenv })).status, 401);
  assert.equal((await making({ request: r('making', { token: at, topic: 't2' }), env: aenv })).status, 200, '站長也是支持者');
}

// 故事地圖（訂閱者限定，持續更新）：站長上傳、訂閱者讀、沒通行證只拿預告
{
  const { checkStory, onRequestPost: story } = await import('../functions/api/supporter/story.js');
  const { onRequestPost: adminApi } = await import('../functions/api/supporter/admin.js');
  assert.equal(checkStory({ events: [] }).ok, false);
  const c = checkStory({ places: { a: { name: 'A', ll: [25, 121] }, b: { name: 'B', ll: [999, 0] } }, events: [{ date: '1947-02-27', place: 'a', summary: 's', persons: ['x'] }, { date: 'bad', place: 'a' }, { date: '1947-03-01', place: 'zz' }] });
  assert.ok(c.ok); assert.equal(c.doc.events.length, 1, '壞日期、沒地點的丟掉'); assert.equal(c.doc.places.b.ll, null, '亂座標清掉');
  const senv = { TOKEN_SECRET: SECRET, SUPPORTER_CODE: 'ADMIN-CODE-3', SUPPORTERS: kv() };
  const r = (path, b) => new Request('https://twtimes.pages.dev/api/supporter/' + path, { method: 'POST', body: JSON.stringify(b), headers: { 'CF-Connecting-IP': '7.7.7.' + Math.floor(Math.random() * 250) } });
  const { token: at } = await (await adminApi({ request: r('admin', { admin: 'ADMIN-CODE-3' }), env: senv })).json();
  const pack = { title: 'T', places: { a: { name: 'A', ll: [25, 121] } }, events: [{ id: 'e1', date: '1947-02-27', place: 'a', summary: 's', persons: [] }] };
  const sup = await signPass(SECRET, { via: 'code', exp: Math.floor(Date.now() / 1000) + DAY });
  assert.equal((await story({ request: r('story', { adminToken: sup, topic: '1947', story: pack }), env: senv })).status, 401, '一般支持者不能更新地圖');
  assert.equal((await story({ request: r('story', { adminToken: at, topic: '1947', story: pack }), env: senv })).status, 200);
  const teaser = await story({ request: r('story', { topic: '1947' }), env: senv });
  const tj = await teaser.json();
  assert.equal(teaser.status, 401); assert.equal(tj.count, 1); assert.equal(tj.events, undefined, '沒通行證拿不到事件');
  assert.equal((await (await story({ request: r('story', { token: sup, topic: '1947' }), env: senv })).json()).events[0].id, 'e1');
  assert.ok(readFileSync('vite.config.js', 'utf8').includes('story-map.html'), '故事地圖頁要進建置');
  assert.ok(!readFileSync('src/storymap/main.js', 'utf8').includes('二二八'), '地圖頁原始碼不放專題內容');
  // 人物、分支、3D 鏡位、電影改編路線（上映前只有站長看得到）
  const { filmGate } = await import('../functions/api/supporter/story.js');
  const full = checkStory({
    places: { a: { name: 'A', ll: [25, 121], scene3d: { url: './?place=beimen&year=1947', studio: './studio.html?set=place%3Dbeimen' } }, b: { name: 'B', ll: [25, 121], scene3d: { url: 'https://evil.example/' } } },
    events: [{ id: 'e1', date: '1947-02-27', place: 'a', summary: 's', detail: 'd'.repeat(3000), branch: '臺北', persons: ['p1'] }],
    persons: { p1: { name: 'P', side: '社會', acts: ['a1'], fate: 'f', look: 'javascript:alert(1)' } },
    film: { openAt: '2027-02-28', title: 'F', characters: [{ name: 'C' }], scenes: { e1: ['s1'] } },
  });
  assert.ok(full.ok);
  assert.equal(full.doc.places.a.scene3d.url, './?place=beimen&year=1947'); assert.ok(!full.doc.places.b.scene3d, '外部網址不收');
  assert.ok(full.doc.events[0].detail.length <= 2400); assert.equal(full.doc.events[0].branch, '臺北');
  assert.equal(full.doc.persons.p1.side, '社會'); assert.ok(!full.doc.persons.p1.look, '長相只收圖片 data URL');
  assert.equal(filmGate(full.doc, { via: 'code' }, '2027-02-27').film.locked, true, '上映前訂閱者看不到電影路線');
  assert.equal(filmGate(full.doc, { via: 'code' }, '2027-02-27').film.scenes, undefined);
  assert.ok(filmGate(full.doc, { via: 'admin' }, '2027-02-27').film.scenes.e1, '站長先看');
  assert.ok(filmGate(full.doc, { via: 'code' }, '2027-02-28').film.scenes.e1, '上映當天開放');
}

// 開發者通行證：站長裝置產生，只能看、不能管；網址 #pass= 帶進來
{
  const { onRequestPost: adminApi } = await import('../functions/api/supporter/admin.js');
  const { onRequestPost: story } = await import('../functions/api/supporter/story.js');
  const { takePassFromUrl } = await import('../src/shared/supporter.js');
  const denv = { TOKEN_SECRET: SECRET, SUPPORTER_CODE: 'ADMIN-CODE-4', SUPPORTERS: kv() };
  const r = (path, b) => new Request('https://twtimes.pages.dev/api/supporter/' + path, { method: 'POST', body: JSON.stringify(b), headers: { 'CF-Connecting-IP': '6.6.6.' + Math.floor(Math.random() * 250) } });
  const { token: at } = await (await adminApi({ request: r('admin', { admin: 'ADMIN-CODE-4' }), env: denv })).json();
  assert.equal((await adminApi({ request: r('admin', { issue: 'dev' }), env: denv })).status, 401, '沒站長身分不能發');
  const { token: dev } = await (await adminApi({ request: r('admin', { adminToken: at, issue: 'dev' }), env: denv })).json();
  assert.equal(decodePass(dev).via, 'dev');
  assert.equal((await adminApi({ request: r('admin', { adminToken: dev, issue: 'dev' }), env: denv })).status, 401, '開發者不能再發');
  assert.equal((await story({ request: r('story', { adminToken: dev, topic: '1947', story: { places: { a: { ll: [25, 121] } }, events: [{ date: '1947-02-27', place: 'a' }] } }), env: denv })).status, 401, '開發者不能上傳');
  const mem = new Map(), st = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  assert.ok(takePassFromUrl({ hash: '#pass=' + dev, search: '', pathname: '/story-map.html' }, st));
  assert.equal(readPass(st).via, 'dev', '連結帶進來就解鎖');
  assert.ok(!takePassFromUrl({ hash: '#pass=v1.bad.sig', search: '', pathname: '/' }, st), '壞通行證不收');
}
console.log('supporter ok');
