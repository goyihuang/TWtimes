// 3D 現場任務：把時光走讀的小遊戲搬進 3D 場景裡玩（2026-12-06 使用者：小遊戲不要都擠在同一頁，
// 拆到適合的位置，有任務完成度、完成蓋章、引導統一）。說明 docs/scene-games.md。
//   畫面左上「現場任務 n/4」：圓環是這裡的完成度，點開是任務單（找不同、時代人物問答、找章）。
//   找不同與問答在畫面上直接玩（蓋在 3D 畫面上的一層）；找章就是在 3D 裡點東西（wonders.js）。
//   完成時大印蓋下去，再縮成光點飛回「現場任務」（guide.js）。
//   切到有找不同的年代時，提示貼在「現場任務」旁邊。
// 關卡資料是遊戲台的 public/data/game/<level>.json（只讀）；哪個地點有現場任務看 public/data/scene-games.json。
// 進度和時光走讀共用：tw-game-v1（logic.js markDone）、tw-stamps-v1 的 g-<任務 id>。
import { hitSpot, loadSave, markDone, score, eraLabel, today as gameToday, SAVE_KEY } from '../game/logic.js';
import { sceneTasks, progressOf, eraIndexOf } from './scene-games-logic.js';
export { sceneTasks, progressOf, eraIndexOf };
import { award, loadStamps } from './stamps.js';
import { coach, flyInto, pulse } from './guide.js';
import './scene-games.css';

export const CONFIG_URL = 'data/scene-games.json';
export const SEEN_KEY = 'twtimes.scenegames.seen';
const esc = s => String(s ?? '').replace(/[&<>"']/g, k => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[k]));

// ───────── 畫面（瀏覽器） ─────────
let cfgCache = null;
const fetchJSON = u => fetch(new URL(u, document.baseURI)).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
const loadConfig = () => cfgCache ||= fetchJSON(CONFIG_URL).catch(() => ({ places: {} }));

/** 這個地點有沒有現場任務（沒有就回 null，不放任何東西） */
export async function placeGames(place) {
  if (!place) return null;
  const cfg = (await loadConfig()).places?.[place];
  return cfg || null;
}

/**
 * 在 3D 頁掛上現場任務。api：場景 api（eras、state.era、setEra）；viewer：#viewer；panelHost：側欄放按鈕的地方。
 * 回傳 { open(), onEra(i), dispose() } 或 null（這裡沒有現場任務）
 */
export async function mountSceneGames(api, { viewer, place, panelHost = null, status = () => { } } = {}) {
  const cfg = await placeGames(place); if (!cfg || !viewer) return null;
  const [level, wd] = await Promise.all([fetchJSON(`data/game/${cfg.level}.json`), fetchJSON('data/wonders.json').catch(() => ({}))]);
  const wonders = wd.places?.[place]?.stamps || [];
  const T = gameToday(level);
  const tasks = () => sceneTasks(level, cfg, { done: loadSave().done, stamps: loadStamps(), wonders });
  const name = level.name || place;

  // 畫面左上的「現場任務」：圓環＝這裡的完成度
  const info = viewer.querySelector('.scene-info') || viewer;
  const chip = document.createElement('button');
  chip.type = 'button'; chip.className = 'sg-chip'; chip.id = 'sgChip';
  info.append(chip);
  // 側欄「場景」區也放一顆（和畫面左上同一個任務單）
  let side = null;
  if (panelHost) { side = document.createElement('button'); side.type = 'button'; side.className = 'sg-side'; panelHost.prepend(side); side.onclick = () => open(); }

  const layer = document.createElement('div');
  layer.className = 'sg-layer'; layer.hidden = true; layer.setAttribute('role', 'dialog'); layer.setAttribute('aria-modal', 'false');
  viewer.append(layer);
  layer.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') close(); });
  for (const ev of ['pointerdown', 'wheel', 'click']) layer.addEventListener(ev, e => e.stopPropagation());
  layer.addEventListener('click', e => { if (e.target === layer) close(); });

  function renderChip() {
    const t = tasks(), p = progressOf(t);
    chip.classList.toggle('all', p.all);
    chip.style.setProperty('--p', p.total ? p.got / p.total : 0);
    chip.title = `${name}的現場任務：找不同、問答、找章（完成 ${p.got}／${p.total}）`;
    chip.innerHTML = `<i class="sg-ring" aria-hidden="true"><b>${esc(p.all ? '完' : cfg.seals?.hunt || '任')}</b></i><span>現場任務 <b>${p.got}／${p.total}</b></span>`;
    if (side) side.innerHTML = `<i class="sg-ring" style="--p:${p.total ? p.got / p.total : 0}" aria-hidden="true"><b>${esc(p.all ? '完' : cfg.seals?.hunt || '任')}</b></i><span><strong>${esc(name)}現場任務 ${p.got}／${p.total}</strong><small>找不同、問答、找章，就在這個 3D 畫面裡玩</small></span><em>${p.all ? '看印章' : '開始 →'}</em>`;
    return p;
  }

  function seen() { try { const s = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}'); s[place] = Date.now(); localStorage.setItem(SEEN_KEY, JSON.stringify(s)); } catch { } }
  const wasSeen = () => { try { return !!JSON.parse(localStorage.getItem(SEEN_KEY) || '{}')[place]; } catch { return false; } };

  // ── 任務單 ──
  function open() {
    seen(); document.querySelector('.gd-coach .gd-x')?.click();
    const t = tasks(), p = progressOf(t), all = loadStamps();
    show(`<header class="sg-head"><div><small>${esc(level.en || '')}</small><h3>${esc(name)}・現場任務</h3></div><b class="sg-count">${p.got}／${p.total}</b><button type="button" class="sg-x" aria-label="關閉">×</button></header>
    <ol class="sg-tasks">${t.map(x => `<li class="${x.done ? 'ok' : ''}"><b class="sg-seal ${x.done ? 'on' : ''}" aria-hidden="true">${esc(x.done ? x.seal : '？')}</b><span><strong>${esc(x.title)}</strong><small>${esc(x.sub)}</small></span><button type="button" data-go="${esc(x.type)}:${esc(x.id)}" class="${x.done ? '' : 'primary'}">${x.type === 'hunt' ? (x.done ? '看章' : '去找') : x.done ? '再玩' : '開始'}</button></li>`).join('')}</ol>
    ${wonders.length ? `<div class="sg-book" aria-label="這裡的章">${wonders.map(s => `<span class="${all[s.id] ? 'on' : ''}" title="${esc(all[s.id] ? s.name : s.hint)}"><b>${esc(all[s.id] ? s.seal : '？')}</b><small>${esc(all[s.id] ? s.name : s.hint)}</small></span>`).join('')}</div>` : ''}
    <p class="sg-foot">${p.all ? '這裡的任務全部完成了！' : '完成一項蓋一枚章，'}進度和「時光走讀」共用。<a href="./game.html">看全部印章與明信片 →</a></p>`);
    for (const b of layer.querySelectorAll('[data-go]')) b.onclick = () => { const [type, id] = b.dataset.go.split(':'); start(type, id); };
  }
  function start(type, id) {
    if (type === 'diff') playDiff(level.diffs.find(d => d.id === id));
    else if (type === 'quiz') playQuiz();
    else if (type === 'hunt') playHunt();
  }
  function show(html) {
    layer.innerHTML = `<div class="sg-card">${html}</div>`; layer.hidden = false;
    layer.querySelector('.sg-x')?.addEventListener('click', close);
    layer.querySelector('.sg-back')?.addEventListener('click', open);
    layer.querySelector('button')?.focus({ preventScroll: true });
  }
  function close() { layer.hidden = true; layer.replaceChildren(); chip.focus({ preventScroll: true }); }

  const goEra = y => { const i = eraIndexOf(api.eras, y); if (i >= 0 && api.state?.era !== i) api.setEra?.(i); };

  /** 完成一項：記進度、蓋章、大印蓋下去，再飛回「現場任務」 */
  function complete(id, { title, body, seal }) {
    const daily = T.task && T.task.id === id ? T.luck : null;
    const fresh = markDone(id, { daily });
    award('g-' + id, place);
    const p = progressOf(tasks());
    show(`<div class="sg-res"><b class="sg-big ${fresh ? 'stamp' : ''}">${esc(seal)}</b><h3>${esc(title)}</h3><p>${body}</p>
      <p class="sg-note">${fresh ? '蓋了一枚新章' : '這枚章之前就蓋過了'}・現場任務 ${p.got}／${p.total}${daily ? '・今日任務完成！' : ''}</p>
      <p class="sg-acts"><button type="button" class="sg-back primary">${p.all ? '看全部印章' : '下一個任務'}</button><button type="button" class="sg-x2">回到 3D</button></p></div>`);
    layer.querySelector('.sg-x2').onclick = () => { const from = layer.querySelector('.sg-big')?.getBoundingClientRect(); close(); flyInto(from, chip, { label: seal }).then(renderChip); };
    renderChip(); pulse(chip);
    if (p.all && fresh) status(`${name}的現場任務全部完成！到時光走讀可以做今昔明信片`);
  }

  // ── 找不同：畫面上直接玩；背後的 3D 同時切到這個年代 ──
  function playDiff(df) {
    if (!df) return;
    goEra(df.to);
    const found = new Set(); let wrong = 0;
    show(`<header class="sg-head"><button type="button" class="sg-back" aria-label="回任務單">←</button><div><small>找不同</small><h3>${esc(df.title)}</h3></div><b class="sg-count" id="sgCount">0／${df.spots.length}</b><button type="button" class="sg-x" aria-label="關閉">×</button></header>
    <p class="sg-intro">畫面是 <b>${esc(eraLabel(df.to))}</b>。按住「看 ${esc(eraLabel(df.from))}」比一比，再點出不一樣的地方。</p>
    <div class="sg-pic" id="sgPic"><img src="${esc(df.toImg)}" alt="${esc(name)} ${esc(eraLabel(df.to))}" draggable="false"><img class="sg-old" src="${esc(df.fromImg)}" alt="" aria-hidden="true" draggable="false"><span class="sg-era">${esc(eraLabel(df.to))}</span></div>
    <p class="sg-acts"><button type="button" class="sg-peek primary">按住看 ${esc(eraLabel(df.from))}</button><button type="button" class="sg-hint">提示</button></p>
    <p class="sg-say" role="status">找到一處，這裡會說明它的來歷。</p>`);
    const pic = layer.querySelector('#sgPic'), old = pic.querySelector('.sg-old'), era = pic.querySelector('.sg-era'), peek = layer.querySelector('.sg-peek');
    const on = v => { old.classList.toggle('on', v); era.textContent = eraLabel(v ? df.from : df.to); peek.classList.toggle('on', v); };
    peek.addEventListener('pointerdown', e => { e.preventDefault(); on(true); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) peek.addEventListener(ev, () => on(false));
    peek.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); on(true); } });
    peek.addEventListener('keyup', () => on(false));
    peek.addEventListener('contextmenu', e => e.preventDefault());
    const mark = (s, cls) => { const [l, t, w, h] = s.rect, m = document.createElement('i'); m.className = 'sg-mark ' + cls; Object.assign(m.style, { left: l * 100 + '%', top: t * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' }); pic.append(m); return m; };
    pic.addEventListener('click', e => {
      const r = pic.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      const s = hitSpot(df.spots, x, y);
      if (!s) { wrong++; const m = document.createElement('i'); m.className = 'sg-miss'; m.style.left = x * 100 + '%'; m.style.top = y * 100 + '%'; m.textContent = '✕'; pic.append(m); setTimeout(() => m.remove(), 700); return; }
      if (found.has(s.id)) return;
      found.add(s.id); mark(s, 'ok');
      layer.querySelector('.sg-say').innerHTML = `<b>${esc(s.name)}</b>　${esc(s.say)} <span class="sg-conf c${esc(s.conf)}" title="可信度：A 有史料、B 推估、C 示意">${esc(s.conf)}</span>`;
      layer.querySelector('#sgCount').textContent = `${found.size}／${df.spots.length}`;
      if (found.size === df.spots.length) setTimeout(() => complete(df.id, { title: '找齊了！', seal: cfg.seals?.[df.id] || df.title[0], body: `${esc(eraLabel(df.from))} → ${esc(eraLabel(df.to))}，${df.spots.length} 處全部找到${wrong ? `（點錯 ${wrong} 次）` : '，一次都沒點錯'}。關掉這張卡，後面的 3D 就是 ${esc(eraLabel(df.to))}。` }), 700);
    });
    layer.querySelector('.sg-hint').onclick = () => { const s = df.spots.find(x => !found.has(x.id)); if (!s) return; const m = mark(s, 'hint'); setTimeout(() => m.remove(), 1500); };
  }

  // ── 時代人物問答 ──
  function playQuiz() {
    const q = level.quiz, host = (level.guides || []).find(g => g.id === q.host), picks = [];
    const step = i => {
      if (i >= q.items.length) {
        const n = score(q.items, picks);
        if (n >= q.pass) return complete(q.id, { title: `答對 ${n} 題！`, seal: cfg.seals?.[q.id] || '答', body: `${esc(host?.name || '')}：「你真的去過百年前喔？」` });
        show(`<div class="sg-res"><h3>答對 ${n} 題</h3><p>要答對 ${q.pass} 題才能蓋章，再試一次吧。</p><p class="sg-acts"><button type="button" class="primary" id="sgRetry">再試一次</button><button type="button" class="sg-back">回任務單</button></p></div>`);
        layer.querySelector('#sgRetry').onclick = playQuiz; return;
      }
      const it = q.items[i];
      show(`<header class="sg-head"><button type="button" class="sg-back" aria-label="回任務單">←</button><div><small>時代人物問答</small><h3>${esc(host?.name || '問答')}的問題</h3></div><b class="sg-count">${i + 1}／${q.items.length}</b><button type="button" class="sg-x" aria-label="關閉">×</button></header>
      <div class="sg-guide">${host ? `<b class="sg-ava" aria-hidden="true">${esc(host.seal)}</b>` : ''}<div>${host ? `<small>${esc(host.era)}・${esc(host.role)}（虛構人物）</small>` : ''}<p>${esc(it.q)}</p></div></div>
      <div class="sg-opts">${it.options.map((o, k) => `<button type="button" data-k="${k}">${esc(o)}</button>`).join('')}</div>
      <div class="sg-why" hidden></div>`);
      for (const b of layer.querySelectorAll('.sg-opts button')) b.onclick = () => {
        const k = +b.dataset.k; picks[i] = k;
        for (const x of layer.querySelectorAll('.sg-opts button')) { x.disabled = true; if (+x.dataset.k === it.answer) x.classList.add('ok'); }
        if (k !== it.answer) b.classList.add('no');
        const w = layer.querySelector('.sg-why'); w.hidden = false;
        w.innerHTML = `<b>${k === it.answer ? '答對了！' : '差一點。'}</b>${esc(it.why)}<small>出處：${esc(it.source)}</small><button type="button" class="primary" id="sgNext">${i + 1 < q.items.length ? '下一題' : '看結果'}</button>`;
        layer.querySelector('#sgNext').onclick = () => step(i + 1);
        layer.querySelector('#sgNext').focus({ preventScroll: true });
      };
    };
    step(0);
  }

  // ── 找章：回到 3D 裡點東西；提示貼在「現場任務」旁 ──
  function playHunt() {
    const all = loadStamps(), left = wonders.filter(s => !all[s.id]);
    if (level.hunt?.year && left.length) goEra(level.hunt.year);
    close();
    coach(chip, {
      title: left.length ? `還有 ${left.length} 枚章藏在畫面裡` : '這裡的章都找到了', seal: cfg.seals?.hunt || '章',
      body: left.length ? `<ul>${left.map(s => `<li>${esc(s.hint)}</li>`).join('')}</ul><p>${esc(level.hunt?.intro || '')}</p>` : '<p>到時光走讀可以用這些章做一張今昔明信片。</p>',
      actions: [{ label: '好，去找', primary: true }], auto: 12000,
    });
  }

  // 在 3D 裡找到章（wonders.js 蓋章會發 tw-stamp）：光點飛回「現場任務」；四枚蓋齊＝找章任務完成
  const onStamp = e => {
    const st = wonders.find(s => s.id === e.detail?.id); if (!st) return;
    setTimeout(() => {
      const from = viewer.querySelector('.wd-seal b')?.getBoundingClientRect();
      flyInto(from, chip, { label: st.seal }).then(() => {
        const all = loadStamps();
        if (level.hunt && wonders.every(s => all[s.id]) && !loadSave().done.hunt) { markDone('hunt'); award('g-hunt', place); status(`${name}的章全部找到了，現場任務又完成一項`); }
        renderChip();
      });
    }, 900);
  };
  addEventListener('tw-stamp', onStamp);
  const onStorage = e => { if (e.key === SAVE_KEY || e.key === 'tw-stamps-v1') renderChip(); };
  addEventListener('storage', onStorage);
  chip.onclick = () => (layer.hidden ? open() : close());

  // 切到「有找不同」的年代：提示貼在「現場任務」旁（每個找不同這次只提一次）
  const hinted = new Set();
  function onEra(i) {
    const e = api.eras?.[i]; if (!e || !layer.hidden) return;
    const id = String(e.id ?? e.year), t = tasks().find(x => x.type === 'diff' && !x.done && x.year === id && !hinted.has(x.id));
    if (!t) return; hinted.add(t.id);
    setTimeout(() => {
      if (!chip.isConnected || !layer.hidden || document.querySelector('.gd-coach')) return;
      coach(chip, { title: '這個年代可以找不同', seal: t.seal, body: `<p>「${esc(t.title)}」：${esc(t.sub)}</p>`, actions: [{ label: '開始 →', primary: true, onClick: () => playDiff(level.diffs.find(d => d.id === t.id)) }], auto: 9000 });
    }, 1200);
  }

  renderChip();
  const params = new URLSearchParams(location.search);
  if (params.has('games')) setTimeout(open, 300);
  else if (!wasSeen()) setTimeout(() => {
    if (!chip.isConnected || !layer.hidden || document.querySelector('.gd-coach')) return;
    seen();
    const t = tasks();
    coach(chip, { title: `${name}有 ${t.length} 個現場任務`, seal: cfg.seals?.hunt || '任', body: `<ul>${t.map(x => `<li>${esc(x.title)}（${esc(x.sub.split('・')[0])}）</li>`).join('')}</ul><p>就在這個 3D 畫面裡玩，完成一項蓋一枚章。</p>`, actions: [{ label: '看任務 →', primary: true, onClick: open }], auto: 14000 });
  }, 2500);

  return {
    open, onEra, start,
    dispose() { removeEventListener('tw-stamp', onStamp); removeEventListener('storage', onStorage); chip.remove(); side?.remove(); layer.remove(); },
  };
}
