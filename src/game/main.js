// 時光走讀：今昔街影的小遊戲原型（第 0 期，臺中驛）。說明見 docs/game.md。
// 找不同（同一鏡位的兩個年代）、時代人物問答、進 3D 場景找章、今日任務、明信片分享圖。
// 全部在瀏覽器裡跑、不需伺服器；進度存在這台裝置（localStorage）。
import { hitSpot, validateLevel, taskList, today, loadSave, markDone, streak, score, eraLabel } from './logic.js';
import { award, loadStamps } from '../shared/stamps.js';
import { registerOffline } from '../shared/offline.js';
import { initCompanions, homeHTML, bindHome, decorateDiff, onTaskDone } from './companions.js';
import { requireSupporter } from '../shared/supporter.js';
import { loadSave as loadYokai } from './yokai/logic.js';
import { parseGameHash } from './invites.js';
registerOffline({ dev: !!import.meta.env?.DEV });   // 離線也能玩（public/sw.js）

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, k => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[k]));
const LEVEL = 'taichung-station';
let D, T, wonderStamps = [];

const stampId = id => 'g-' + id;                // 遊戲章（和 3D 場景的印章帖共用 tw-stamps-v1）
const seals = { 'tc-1930-1960': '環', 'tc-2015-2025': '頂', 'tc-quiz': '答', hunt: '驛' };

function show(id) {
  for (const s of document.querySelectorAll('.g-screen')) s.hidden = s.id !== id;
  window.scrollTo(0, 0);
}
function toast(t) { const n = $('#gToast'); n.textContent = t; n.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => n.classList.remove('on'), 2400); }

function huntDone() { const all = loadStamps(); return wonderStamps.length > 0 && wonderStamps.every(s => all[s.id]); }

/** 完成一個任務：蓋遊戲章、記今日任務 */
function complete(task) {
  const daily = T.task && T.task.id === task ? T.luck : null;
  const fresh = markDone(task, { daily });
  award(stampId(task), D.place);
  if (fresh) onTaskDone();
  if (daily) toast('今日任務完成！連續 ' + streak(loadSave().days) + ' 天');
  return fresh;
}

// ── 首頁 ──
function renderHome() {
  const save = loadSave(), all = loadStamps(), g = T.guide;
  if (huntDone() && !save.done.hunt) complete('hunt');
  const done = id => !!loadSave().done[id];
  const tasks = taskList(D);
  const got = tasks.filter(t => done(t.id)).length;
  $('#gHome').innerHTML = `
  <section class="g-hero" style="background-image:url('${esc(D.cover)}')">
    <div class="g-hero-txt"><span class="g-kicker">${esc(D.en)}</span><h1>${esc(D.name)}</h1><p>任務 ${got}／${tasks.length}　・　連續 ${streak(save.days)} 天</p></div>
  </section>
  ${g ? `<section class="g-guide"><b class="g-ava" aria-hidden="true">${esc(g.seal)}</b><div><small>${esc(g.era)}・${esc(g.role)}${g.fictional ? '（虛構人物）' : ''}</small><strong>${esc(g.name)}</strong><p>${esc(g.lines[T.line % g.lines.length])}</p></div></section>` : ''}
  ${T.task ? `<button class="g-today ${done(T.task.id) && loadSave().days[T.luck] ? 'ok' : ''}" data-task="${esc(T.task.type)}:${esc(T.task.id)}"><span>今日任務</span><strong>${esc(T.task.title)}</strong><em>${loadSave().days[T.luck] ? '已完成 ✓' : '開始 →'}</em></button>` : ''}
  ${homeHTML()}
  ${yokaiButton()}
  <h2 class="g-h">任務</h2>
  <div class="g-tasks">${tasks.map(t => `<button class="g-task ${done(t.id) ? 'ok' : ''}" data-task="${esc(t.type)}:${esc(t.id)}"><b class="g-seal ${done(t.id) ? 'on' : ''}">${esc(seals[t.id] || '印')}</b><span>${esc(t.title)}</span><i>${done(t.id) ? '✓' : '→'}</i></button>`).join('')}</div>
  <h2 class="g-h">印章帖</h2>
  <div class="g-book">${tasks.map(t => `<div class="g-st ${all[stampId(t.id)] ? 'on' : ''}"><b>${all[stampId(t.id)] ? esc(seals[t.id] || '印') : '？'}</b><small>${esc(t.title.replace(/^找不同：/, ''))}</small></div>`).join('')}
  ${wonderStamps.map(s => `<div class="g-st ${all[s.id] ? 'on' : ''}"><b>${all[s.id] ? esc(s.seal) : '？'}</b><small>${esc(all[s.id] ? s.name : s.hint)}</small></div>`).join('')}</div>
  <button class="g-wide" id="gCard">做一張今昔明信片</button>
  <h2 class="g-h">其他地點</h2>
  <p class="g-soon">臺南驛前、安平、臺北城……陸續開放。現在可以先到 <a href="./?place=tainan">3D 街景</a> 逛逛。</p>
  <p class="g-foot">畫面是依史料與照片重建的 3D 場景，部分為示意，每一處都標了可信度。<a href="./terms.html">條款與授權</a></p>`;
  for (const b of document.querySelectorAll('[data-task]')) b.onclick = () => { const [type, id] = b.dataset.task.split(':'); start(type, id); };
  $('#gCard').onclick = openCard;
  $('#gYokaiGo').onclick = playYokai;
  bindHome($('#gHome'));
}

function start(type, id) {
  if (type === 'diff') playDiff(D.diffs.find(x => x.id === id));
  else if (type === 'quiz') playQuiz();
  else if (type === 'hunt') playHunt();
}

// ── 找不同 ──
function playDiff(df) {
  const found = new Set(); let wrong = 0;
  show('gDiff');
  $('#gDiff').innerHTML = `
  <div class="g-bar"><button class="g-back" aria-label="回任務列表">←</button><strong>${esc(df.title)}</strong><span id="gCount">0／${df.spots.length}</span></div>
  <p class="g-intro">${esc(df.intro)}<br><small>畫面是 <b>${esc(eraLabel(df.to))}</b>，按住下面的按鈕看 <b>${esc(eraLabel(df.from))}</b>，再點出不一樣的地方。</small></p>
  <div class="g-pic" id="gPic"><img id="gImg" src="${esc(df.toImg)}" alt="${esc(D.name)} ${esc(eraLabel(df.to))}" draggable="false"><img id="gOld" src="${esc(df.fromImg)}" alt="" aria-hidden="true" draggable="false"><span class="g-era" id="gEra">${esc(eraLabel(df.to))}</span></div>
  <div class="g-ctrl"><button id="gPeek" class="g-peek">按住看 ${esc(eraLabel(df.from))}</button><button id="gHint" class="g-ghost">提示</button></div>
  <p class="g-say" id="gSay" role="status">找到一處，這裡會說明它的來歷。</p>
  <ol class="g-list" id="gList"></ol>`;
  $('.g-back').onclick = () => { show('gHome'); renderHome(); };
  decorateDiff($('#gPic'), df.id);
  const pic = $('#gPic'), old = $('#gOld'), era = $('#gEra'), peek = $('#gPeek');
  const on = v => { old.classList.toggle('on', v); era.textContent = eraLabel(v ? df.from : df.to); peek.classList.toggle('on', v); };
  peek.addEventListener('pointerdown', e => { e.preventDefault(); on(true); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) peek.addEventListener(ev, () => on(false));
  peek.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); on(true); } });
  peek.addEventListener('keyup', () => on(false));
  peek.addEventListener('contextmenu', e => e.preventDefault());
  const mark = (s, cls) => { const [l, t, w, h] = s.rect, m = document.createElement('i'); m.className = 'g-mark ' + cls; Object.assign(m.style, { left: l * 100 + '%', top: t * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' }); pic.append(m); return m; };
  pic.addEventListener('click', e => {
    const r = pic.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    const s = hitSpot(df.spots, x, y);
    if (!s) { wrong++; const m = document.createElement('i'); m.className = 'g-miss'; m.style.left = x * 100 + '%'; m.style.top = y * 100 + '%'; m.textContent = '✕'; pic.append(m); setTimeout(() => m.remove(), 700); return; }
    if (found.has(s.id)) return;
    found.add(s.id); mark(s, 'ok');
    $('#gSay').innerHTML = `<b>${esc(s.name)}</b>　${esc(s.say)} <span class="g-conf c${esc(s.conf)}" title="可信度：A 有史料、B 推估、C 示意">${esc(s.conf)}</span>`;
    $('#gCount').textContent = `${found.size}／${df.spots.length}`;
    $('#gList').insertAdjacentHTML('beforeend', `<li>${esc(s.name)}</li>`);
    if (found.size === df.spots.length) setTimeout(() => finish(), 600);
  });
  $('#gHint').onclick = () => { const s = df.spots.find(x => !found.has(x.id)); if (!s) return; const m = mark(s, 'hint'); setTimeout(() => m.remove(), 1500); };
  function finish() {
    const fresh = complete(df.id);
    result(`找齊了！`, `${esc(eraLabel(df.from))} → ${esc(eraLabel(df.to))}，${df.spots.length} 處全部找到${wrong ? `（點錯 ${wrong} 次）` : '，一次都沒點錯'}。`, seals[df.id], fresh, `./?place=${encodeURIComponent(D.place)}&year=${encodeURIComponent(df.to)}`);
  }
}

// ── 時代人物問答 ──
function playQuiz() {
  const q = D.quiz, host = D.guides.find(g => g.id === q.host), picks = [];
  show('gQuiz');
  const step = i => {
    if (i >= q.items.length) {
      const n = score(q.items, picks), pass = n >= q.pass;
      if (pass) { const fresh = complete(q.id); result(`答對 ${n} 題！`, `${esc(host?.name || '')}：「你真的去過百年前喔？」`, seals[q.id], fresh); }
      else result(`答對 ${n} 題`, `要答對 ${q.pass} 題才能蓋章，再試一次吧。`, null, false, null, () => playQuiz());
      return;
    }
    const it = q.items[i];
    $('#gQuiz').innerHTML = `
    <div class="g-bar"><button class="g-back" aria-label="回任務列表">←</button><strong>時代人物問答</strong><span>${i + 1}／${q.items.length}</span></div>
    ${host ? `<section class="g-guide"><b class="g-ava" aria-hidden="true">${esc(host.seal)}</b><div><small>${esc(host.era)}・${esc(host.role)}（虛構人物）</small><strong>${esc(host.name)}</strong><p>${esc(it.q)}</p></div></section>` : `<p class="g-q">${esc(it.q)}</p>`}
    <div class="g-opts">${it.options.map((o, k) => `<button data-k="${k}">${esc(o)}</button>`).join('')}</div>
    <div id="gWhy" class="g-why" hidden></div>`;
    $('.g-back').onclick = () => { show('gHome'); renderHome(); };
    for (const b of document.querySelectorAll('.g-opts button')) b.onclick = () => {
      const k = +b.dataset.k; picks[i] = k;
      for (const x of document.querySelectorAll('.g-opts button')) { x.disabled = true; if (+x.dataset.k === it.answer) x.classList.add('ok'); }
      if (k !== it.answer) b.classList.add('no');
      const w = $('#gWhy'); w.hidden = false;
      w.innerHTML = `<b>${k === it.answer ? '答對了！' : '差一點。'}</b>${esc(it.why)}<small>出處：${esc(it.source)}</small><button class="g-wide" id="gNext">${i + 1 < q.items.length ? '下一題' : '看結果'}</button>`;
      $('#gNext').onclick = () => step(i + 1);
    };
  };
  step(0);
}

// ── 進 3D 找章 ──
function playHunt() {
  const h = D.hunt, all = loadStamps();
  show('gHunt');
  $('#gHunt').innerHTML = `
  <div class="g-bar"><button class="g-back" aria-label="回任務列表">←</button><strong>${esc(h.title)}</strong><span>${wonderStamps.filter(s => all[s.id]).length}／${wonderStamps.length}</span></div>
  <p class="g-intro">${esc(h.intro)}</p>
  <div class="g-book">${wonderStamps.map(s => `<div class="g-st ${all[s.id] ? 'on' : ''}"><b>${all[s.id] ? esc(s.seal) : '？'}</b><small>${esc(all[s.id] ? s.name : s.hint)}</small></div>`).join('')}</div>
  <a class="g-wide g-go" href="./?place=${encodeURIComponent(h.place)}&year=${encodeURIComponent(h.year)}">進 3D ${esc(D.name)}（${esc(eraLabel(h.year))}）</a>
  <p class="g-soon">在 3D 場景找到的章會自動算進這裡，回來就看得到。四枚蓋齊，這個任務就完成。</p>`;
  $('.g-back').onclick = () => { show('gHome'); renderHome(); };
}

// ── 夜巡伏魔（開放街區捉妖，src/game/yokai/）：程式比較大，按下去才載入 ──
const isYokai = () => parseGameHash(location.hash).mode === 'yokai';
function yokaiButton() {
  const sv = loadYokai(), n = Object.keys(sv.caught || {}).length;
  return `<button class="g-yokai" id="gYokaiGo"><b aria-hidden="true">伏</b><span><strong>夜巡伏魔・臺北府城</strong><small>小臺拿著收妖葫蘆，在真實的臺北街道上找 60 隻年代殘影。${n ? `已收服 ${n} 隻` : '開放街區動作模式'}</small></span><em>${n ? '繼續 →' : '新玩法'}</em></button>`;
}
async function playYokai() {
  const { at } = parseGameHash(location.hash);          // 從 3D 街景、年代記來的：#yokai&at=beimen
  show('gYokai'); if (!isYokai()) history.pushState(null, '', '#yokai');
  const { startYokai } = await import('./yokai/game.js');
  await startYokai($('#gYokai'), { at, onExit: () => { if (isYokai()) history.replaceState(null, '', location.pathname + location.search); show('gHome'); renderHome(); } });
}

// ── 結果 ──
function result(title, body, seal, fresh, link3d = null, retry = null) {
  show('gResult');
  $('#gResult').innerHTML = `<div class="g-res">
    ${seal ? `<b class="g-big ${fresh ? 'stamp' : ''}">${esc(seal)}</b>` : ''}
    <h2>${esc(title)}</h2><p>${body}</p>
    ${seal ? `<p class="g-soon">${fresh ? '蓋了一枚新章。' : '這枚章之前就蓋過了。'}</p>` : ''}
    ${retry ? '<button class="g-wide" id="gRetry">再試一次</button>' : ''}
    ${link3d ? `<a class="g-ghost g-wide" href="${esc(link3d)}">到 3D 場景看這個年代</a>` : ''}
    <button class="g-wide" id="gCard2">做一張今昔明信片</button>
    <button class="g-ghost g-wide" id="gHomeBtn">回任務列表</button></div>`;
  if (retry) $('#gRetry').onclick = retry;
  $('#gCard2').onclick = openCard;
  $('#gHomeBtn').onclick = () => { show('gHome'); renderHome(); };
}

// ── 明信片分享圖（1080×1350） ──
const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
export async function drawCard(canvas, { img, year, name, seals: list, date, quote }) {
  const c = canvas.getContext('2d'), W = 1080, H = 1350; canvas.width = W; canvas.height = H;
  c.fillStyle = '#f5f2e9'; c.fillRect(0, 0, W, H);
  c.strokeStyle = '#a34730'; c.lineWidth = 4; c.strokeRect(28, 28, W - 56, H - 56);
  const sw = W - 120, sh = Math.round(sw * 9 / 16);
  if (img) { c.drawImage(img, 60, 60, sw, sh); }
  c.fillStyle = '#253d35'; c.font = 'bold 66px Georgia, "Noto Serif TC", serif'; c.textBaseline = 'top';
  c.fillText(`我在 ${year}的${name}`, 60, 60 + sh + 50);
  c.font = '34px "Noto Sans TC", "Microsoft JhengHei", sans-serif'; c.fillStyle = '#58695c';
  c.fillText('時光走讀・同一個鏡位，看百年變化', 60, 60 + sh + 140);
  const y0 = 60 + sh + 230;
  list.slice(0, 8).forEach((s, i) => {
    const x = 120 + i * 120, y = y0 + 50;
    c.beginPath(); c.arc(x, y, 46, 0, Math.PI * 2); c.fillStyle = '#c23a2b'; c.globalAlpha = .88; c.fill(); c.globalAlpha = 1;
    c.strokeStyle = '#f5f2e9'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 38, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#fffdf5'; c.font = 'bold 44px Georgia, "Noto Serif TC", serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y + 2); c.textAlign = 'left'; c.textBaseline = 'top';
  });
  if (!list.length) { c.fillStyle = '#8a8a80'; c.font = '30px sans-serif'; c.fillText('還沒蓋章：去找不同、答問題吧！', 60, y0 + 30); }
  if (quote) {
    c.fillStyle = '#253d35'; c.font = 'italic 34px Georgia, "Noto Serif TC", serif';
    let line = '', y = y0 + 150; const words = [...('「' + quote.text + '」')];
    for (const ch of words) { if (c.measureText(line + ch).width > W - 160) { c.fillText(line, 60, y); line = ''; y += 48; } line += ch; }
    c.fillText(line, 60, y);
    c.font = '26px "Noto Sans TC", sans-serif'; c.fillStyle = '#58695c'; c.fillText('—— ' + quote.who, 60, y + 56);
  }
  c.fillStyle = '#58695c'; c.font = '26px "Noto Sans TC", sans-serif';
  c.fillText(`${date}　畫面為依史料重建的 3D 場景，部分為示意`, 60, H - 140);
  c.fillStyle = '#a34730'; c.font = 'bold 32px "Noto Sans TC", sans-serif';
  c.fillText('今昔街影　twtimes.pages.dev/game.html', 60, H - 95);
}

async function openCard() {
  const dlg = $('#gCardDlg'), sel = $('#gCardEra'), cv = $('#gCanvas');
  sel.innerHTML = D.postcard.eras.map(y => `<option value="${esc(y)}">${esc(eraLabel(y))}</option>`).join('');
  const draw = async () => {
    const y = sel.value, all = loadStamps();
    const list = [...taskList(D).filter(t => all[stampId(t.id)]).map(t => seals[t.id] || '印'), ...wonderStamps.filter(s => all[s.id]).map(s => s.seal)];
    let img = null; try { img = await loadImg(`compare/${D.id}/${y}-plaza.jpg`); } catch { }
    const g = T.guide; await drawCard(cv, { img, year: eraLabel(y), name: D.name, seals: list, date: new Date().toLocaleDateString('zh-TW'), quote: g && { text: g.lines[T.line % g.lines.length], who: `${g.name}（${g.era}${g.role}，虛構人物）` } });
  };
  sel.onchange = draw; await draw();
  $('#gSave').onclick = () => cv.toBlob(async b => {
    const file = new File([b], `時光走讀-${D.name}-${sel.value}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: '時光走讀', text: `我在 ${eraLabel(sel.value)}的${D.name}` }); return; } catch { } }
    if (!requireSupporter('下載明信片')) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }, 'image/png');
  $('#gCardClose').onclick = () => dlg.close();
  dlg.showModal();
}

async function boot() {
  const [lv, wd] = await Promise.all([fetch(`data/game/${LEVEL}.json`).then(r => r.json()), fetch('data/wonders.json').then(r => r.json()).catch(() => ({}))]);
  const err = validateLevel(lv); if (err.length) console.warn('[game] 關卡資料有問題：', err);
  D = lv; T = today(D); wonderStamps = wd.places?.[D.place]?.stamps || [];
  await initCompanions({ toast, rerender: () => { if (!$('#gHome').hidden) renderHome(); } });
  show('gHome'); renderHome();
  if (isYokai()) playYokai();
  addEventListener('hashchange', () => { if (isYokai() && $('#gYokai').hidden) playYokai(); });
  addEventListener('popstate', () => { if (!isYokai() && !$('#gYokai').hidden) { globalThis.__yokai?.exit?.(); show('gHome'); renderHome(); } });
  // 從 3D 場景回來時更新章
  addEventListener('pageshow', () => { if (!$('#gHome').hidden) renderHome(); });
  addEventListener('storage', e => { if (e.key === 'tw-stamps-v1' && !$('#gHome').hidden) renderHome(); });
}
if (typeof document !== 'undefined' && document.getElementById('gHome')) boot();
