// 支持者通行證、片場輸出分級（functions/_lib/pass.js、functions/api/*、src/studio/tier.js、src/shared/supporter.js）
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { signPass, verifyPass, codeMatches, emailKey, grantDays, extendExp, DAY } from '../functions/_lib/pass.js';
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
let res = await redeem({ request: req({ code: 'tw 2026 dec' }), env });
assert.equal(res.status, 200); assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://goyihuang.github.io');
const t1 = (await res.json()).token; assert.ok(await verifyPass(SECRET, t1));
assert.equal((await redeem({ request: req({ code: 'WRONG-CODE' }), env })).status, 401);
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
console.log('supporter ok');
