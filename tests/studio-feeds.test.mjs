// 片場直連（劇本工具 twscript）：公開資料檔有同步、跨網域標頭、傳回劇本的網址與訊息
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { feeds } from '../tools/studio/feeds.mjs';
import { studioPlacesFeed, replyTarget, replyMessage, isAck, REPLY_FORMAT, ACK_FORMAT } from '../src/studio/shot-package.js';

for (const [f, text] of Object.entries(feeds())) assert.equal(readFileSync(f, 'utf8'), text, `${f} 沒同步：執行 node tools/studio/feeds.mjs`);
const vocab = JSON.parse(readFileSync('public/data/camera-vocab.json', 'utf8'));
assert.equal(vocab.format, 'twtimes-camera-vocab'); assert.ok(vocab.moves.dolly && vocab.moves.orbitRise);
const wardrobe = JSON.parse(readFileSync('public/data/wardrobe.json', 'utf8'));
assert.ok(Array.isArray(wardrobe.personas) && Array.isArray(wardrobe.periods), '劇本工具讀 wardrobe.json 的 personas／periods');

const feed = studioPlacesFeed({ updated: 'x', scenes: [
  { status: 'live', entry: './?place=tainan', name: '臺南驛前', eras: [{ year: '1936' }, { year: '今' }, { year: '1936' }] },
  { status: 'live', entry: './?place=tw&epochs=taipei-basin', name: '全臺' }, { status: 'live', entry: './?place=yuanshan', name: '圓山' },
  { status: 'dev', entry: './?place=dev', name: '開發中' }, { status: 'live', name: '沒入口' }] });
assert.deepEqual(feed, { format: 'twtimes-studio-places', version: 1, updated: 'x', places: [{ src: 'place=tainan', name: '臺南驛前', city: '', years: ['1936'] }] });
const real = JSON.parse(readFileSync('public/data/studio-places.json', 'utf8'));
assert.ok(real.places.some(p => p.src === 'place=tainan' && p.years.includes('1936')));

const headers = readFileSync('public/_headers', 'utf8');
assert.match(headers, /^\/data\/\*\n\s+Access-Control-Allow-Origin: \*$/m, 'data/* 要開放跨網域讀取');
assert.doesNotMatch(headers, /Access-Control-Allow-Credentials:/);

const q = s => new URLSearchParams(s);
assert.deepEqual(replyTarget(q('shot=SC01-02&reply=abc12345XYZ&reply_to=https%3A%2F%2Ftwscript.pages.dev')), { nonce: 'abc12345XYZ', origin: 'https://twscript.pages.dev', code: 'SC01-02' });
assert.ok(replyTarget(q('reply=abc12345&reply_to=https://feat-x.twscript.pages.dev')), '預覽網址');
assert.ok(replyTarget(q('reply=abc12345&reply_to=http://localhost:5173')), '本機開發');
for (const bad of ['reply=abc12345&reply_to=https://evil.example', 'reply=abc12345&reply_to=https://twscript.pages.dev.evil.com', 'reply=abc12345&reply_to=http://twscript.pages.dev', 'reply=short&reply_to=https://twscript.pages.dev', 'reply=abc12345', 'reply_to=https://twscript.pages.dev', ''])
  assert.equal(replyTarget(q(bad)), null, bad);
const t = replyTarget(q('shot=SC01-02&reply=abc12345&reply_to=https://twscript.pages.dev'));
const m = replyMessage(t, { code: 'SC01-02_改', zip: 'Z', frames: 240 });
assert.deepEqual(m, { format: REPLY_FORMAT, version: 1, nonce: 'abc12345', shot: 'SC01-02', code: 'SC01-02_改', name: 'SC01-02_改-set.zip', zip: 'Z', frames: 240 });
assert.ok(isAck({ format: ACK_FORMAT, nonce: 'abc12345', ok: true }, t));
assert.ok(!isAck({ format: ACK_FORMAT, nonce: 'other' }, t)); assert.ok(!isAck(null, t));
console.log('studio-feeds ok');
