// 首頁導引（src/home/）：時光之窗的圖都在、四扇門的連結都連到站內存在的頁面、根目錄不再直接開 3D
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { WINDOWS, DOORS } from '../src/home/home-data.js';

assert.ok(WINDOWS.length >= 2, '時光之窗至少兩組');
for (const w of WINDOWS) {
  for (const [year, src] of [w.a, w.b]) {
    assert.match(year, /^\d{4}$/);
    assert.ok(existsSync('public/' + src), '時光之窗缺圖 ' + src);
  }
  assert.ok(+w.a[0] < +w.b[0], '左昔右今');
  assert.ok(w.credit, 'AI 圖要標出處');
}
// compare.json 的 real 圖要有 AI 標註（首頁同一批圖）
const cmp = JSON.parse(readFileSync('public/data/compare.json', 'utf8'));
for (const id of new Set(WINDOWS.map(w => w.scene))) {
  const sc = (cmp.scenes || cmp).find?.(s => s.id === id);
  assert.ok(sc?.realCredit && /AI/.test(sc.realCredit), id + ' 的寫實圖在 compare.json 要註明 AI 生成');
}
assert.deepEqual(DOORS.map(d => d.id), ['walk', 'read', 'make', 'play']);
const ids = new Set(['hm-places', 'hm-today', 'hm-doors']);
for (const d of DOORS) {
  assert.ok(existsSync('public/' + d.img), '門的背景圖不存在 ' + d.img);
  assert.ok(d.links.length >= 3 && d.links.length <= 5, d.title + ' 連結 3–5 個');
  for (const [href] of d.links) {
    if (href.startsWith('#')) { assert.ok(ids.has(href.slice(1)), '首頁沒有這一段 ' + href); continue; }
    const f = href.replace(/^\.\//, '').replace(/[?#].*$/, '') || 'index.html';
    assert.ok(existsSync(f), '四扇門連到不存在的頁面 ' + href);
  }
}
// 主選單每一項（除了首頁本身）都要在四扇門裡找得到入口
const all = DOORS.flatMap(d => d.links.map(l => l[0]));
for (const page of ['./zukan.html', './chronicle.html', './studio.html', './videos.html', './game.html', './?place=tw']) assert.ok(all.some(h => h.startsWith(page)), '四扇門缺少 ' + page);
// index.html：根目錄開首頁導引，帶參數才載引擎；舊的導覽卡已移除
const html = readFileSync('index.html', 'utf8');
assert.ok(html.includes("if(window.TW_HOME)import('./src/home/home.js')"));
assert.ok(html.includes('(()=>{if(window.TW_HOME)return;'), '首頁不載舊引擎腳本');
assert.ok(!existsSync('src/shared/home-welcome.js'));
const js = readFileSync('src/home/home.js', 'utf8');
assert.ok(/prefers-reduced-motion/.test(js) && /saveData/.test(js), '首頁動態要尊重減少動態與省流量');
console.log('home ok');
// 第三期：今日任務帶在首頁緊接時光之窗、3D 頁每日提醒一次、面板每區可收合
const hjs = readFileSync('src/home/home.js', 'utf8');
assert.ok(hjs.indexOf('todayBandHTML()') > hjs.indexOf('heroHTML(') && hjs.indexOf('todayBandHTML()') < hjs.indexOf('doorsHTML()'), '今日任務帶要在時光之窗與四扇門之間');
const band = readFileSync('src/home/today-band.js', 'utf8');
assert.ok(/CHANNEL\.subscribe/.test(band) && /mountMission/.test(band) && /markToday/.test(band), '任務帶要有問答、小遊戲任務與訂閱');
const tp = readFileSync('src/shared/today-panel.js', 'utf8');
assert.ok(/NUDGE_KEY/.test(tp) && /seen === ymd/.test(tp), '3D 頁提醒一天只出現一次');
const sp = readFileSync('src/shared/scene-panel.js', 'utf8');
for (const sec of ['story', 'view', 'take']) assert.ok(sp.includes(`data-sec="${sec}"`), '面板 ' + sec + ' 要可收合');
assert.ok(sp.includes('id="spFold"'), '面板頂端要有全部收合／展開');
console.log('home phase3 ok');
