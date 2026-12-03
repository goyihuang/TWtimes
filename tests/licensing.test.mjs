// 授權與學習區（docs/licensing.md）
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { isLearnMode, historyLayersFor, HISTORY_LAYERS, learnHref } from '../src/atlas/layers.js';
import { SITE, contactEmail, kofiHref } from '../src/shared/site-config.js';
import { supportHTML } from '../src/shared/support.js';

// 中研院圖層（CC BY-NC）只在學習區
assert.equal(historyLayersFor('').length, 0);
assert.equal(historyLayersFor('?place=tw').length, 0);
assert.equal(historyLayersFor('?place=tw&learn=1').length, HISTORY_LAYERS.length);
assert.ok(!isLearnMode('?learn=0'));
assert.equal(learnHref('./?place=tw'), './?place=tw&learn=1');
for (const f of ['src/world/history.js', 'src/atlas/main.js', 'src/atlas/map.js']) {
  const s = readFileSync(f, 'utf8');
  assert.ok(s.includes('historyLayersFor()'), `${f} 要用 historyLayersFor() 取中研院圖層`);
}

// 出處都標了能不能商用；中研院是 nc
const src = JSON.parse(readFileSync('public/data/sources.json', 'utf8')).sources;
for (const s of src) assert.ok(['yes', 'sa', 'nc', 'self'].includes(s.commercial), `${s.id} 缺 commercial`);
assert.equal(src.find(s => s.id === 'sinica').commercial, 'nc');

// 授權檔
assert.ok(existsSync('LICENSE') && /MIT License/.test(readFileSync('LICENSE', 'utf8')));
assert.ok(/CC BY-NC 4\.0/.test(readFileSync('LICENSE-CONTENT.md', 'utf8')));

// 對外資訊：信箱不以明文出現在網頁原始碼，點了才組；Ko-fi 沒填就不顯示
assert.match(contactEmail(), /^[^@\s]+@[^@\s]+\.[a-z]+$/);
const html = supportHTML();
assert.ok(!html.includes('@') || !html.includes(contactEmail()), '支持區塊不能直接印出信箱');
assert.equal(kofiHref(''), '');
assert.ok(!supportHTML({ kofi: '' }).includes('ko-fi.com'));
assert.ok(supportHTML({ kofi: kofiHref('abc') }).includes('https://ko-fi.com/abc'));
assert.ok(SITE.social.every(s => s.href.startsWith('https://')));
for (const f of ['about.html', 'terms.html', 'videos.html']) assert.ok(readFileSync(f, 'utf8').includes('data-support'), `${f} 要有支持區塊`);
for (const f of ['about.html', 'terms.html', 'videos.html', 'index.html', 'learn.html']) assert.ok(!readFileSync(f, 'utf8').includes(contactEmail()), `${f} 不能有明文信箱`);
console.log('licensing ok');
