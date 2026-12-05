// 建造日誌（buildlog.html）：每個地標一組固定機位，前後兩步左右拖曳比較、時間軸逐步看、自動播放（可直接錄成短片）。
// 資料：public/data/build-log.json（步驟與機位）＋ public/build-log/index.json（每張的面數、繪圖次數，拍照工具產生）。
import { mountSiteNav } from '../shared/site-nav.js';
import { stepUrl, shotFile, stepDeltas } from './log.js';
import { requireSupporter } from '../shared/supporter.js';

mountSiteNav({ current: 'zukan' });
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const [log, index] = await Promise.all([
  fetch('./data/build-log.json').then(r => r.json()),
  fetch('./build-log/index.json').then(r => r.ok ? r.json() : {}).catch(() => ({})),
]);
const q = new URLSearchParams(location.search);
$('caveat').textContent = log.caveat || '';
const GRADE = { A: '有實測或設計圖', B: '依照片與公開尺寸重建', C: '示意' };
const PR = n => n ? `<a href="https://github.com/goyihuang/TWtimes/pull/${n}" target="_blank" rel="noreferrer">PR #${n}</a>` : '';
const fmt = n => n == null ? '—' : n.toLocaleString('zh-TW');

for (const L of log.landmarks) {
  if (q.get('id') && q.get('id') !== L.id) continue;
  const sec = document.createElement('section'); sec.className = 'bl-log'; sec.id = L.id;
  const S = { shot: L.shots[0], a: 0, b: L.steps.length - 1, timer: 0 };
  sec.innerHTML = `
    <header class="bl-log-head"><div><p class="bl-kicker">${esc(L.city)}・${L.steps.length} 步</p><h2>${esc(L.name)}</h2></div>
      <div class="bl-shots" role="tablist" aria-label="機位">${L.shots.map((s, i) => `<button role="tab" data-shot="${i}" aria-selected="${i === 0}">${esc(s.name)}</button>`).join('')}</div></header>
    <div class="bl-compare" tabindex="0" aria-label="左右拖曳比較前後兩步（方向鍵也可以）">
      <img class="bl-after" alt=""><div class="bl-clip"><img class="bl-before" alt=""></div>
      <div class="bl-handle" aria-hidden="true"><span></span></div>
      <p class="bl-tag bl-tag-a"></p><p class="bl-tag bl-tag-b"></p>
    </div>
    <div class="bl-controls">
      <label>前<select class="bl-sel-a"></select></label><label>後<select class="bl-sel-b"></select></label>
      <button class="bl-play" aria-pressed="false" title="逐步自動播放，可直接錄成短片">▶ 逐步播放</button>
      <a class="bl-open" target="_blank" rel="noreferrer">進 3D 街景（同機位）</a>
      ${L.building ? `<a href="./buildings.html?id=${encodeURIComponent(L.building)}">建物檢視器</a>` : ''}
      <a class="bl-dl" download>下載這張</a>
    </div>
    <ol class="bl-steps"></ol>`;
  $('logs').append(sec);
  const el = s => sec.querySelector(s);
  const opts = L.steps.map((s, i) => `<option value="${i}">${esc(s.date)}　${esc(s.title)}</option>`).join('');
  el('.bl-sel-a').innerHTML = opts; el('.bl-sel-b').innerHTML = opts;
  const src = i => './' + shotFile(L, L.steps[i], S.shot);

  function render() {
    const A = L.steps[S.a], B = L.steps[S.b];
    el('.bl-before').src = src(S.a); el('.bl-after').src = src(S.b);
    el('.bl-before').alt = `${L.name}：${A.title}（${A.date}）`; el('.bl-after').alt = `${L.name}：${B.title}（${B.date}）`;
    el('.bl-tag-a').textContent = `${A.date}　${A.title}`; el('.bl-tag-b').textContent = `${B.date}　${B.title}`;
    el('.bl-sel-a').value = S.a; el('.bl-sel-b').value = S.b;
    el('.bl-open').href = './' + stepUrl(L, S.shot).replace(/^index\.html/, '');
    el('.bl-dl').href = src(S.b); el('.bl-dl').download = `${L.id}-${B.id}-${S.shot.id}.jpg`;
    el('.bl-dl').onclick = e => { if (!requireSupporter('下載照片')) e.preventDefault(); };
    const d = stepDeltas(L, index, S.shot.id);
    el('.bl-steps').innerHTML = L.steps.map((s, i) => {
      const m = d[i], same = s.sameAs ? `<em>畫面與「${esc(L.steps.find(x => x.id === s.sameAs)?.title || s.sameAs)}」相同</em>` : '';
      return `<li class="${i === S.b ? 'on' : ''}${i === S.a ? ' was' : ''}"><button data-step="${i}" title="和上一步比較">
        <img loading="lazy" src="${src(i)}" alt=""><span class="bl-date">${esc(s.date)}</span><b>${esc(s.title)}</b></button>
        <p>${esc(s.note)} ${same}</p>
        <p class="bl-meta"><span class="bl-grade g-${s.grade}" title="${GRADE[s.grade]}">可信度 ${s.grade}</span> ${PR(s.pr)}
        ${m.tris != null ? `<span title="這個機位整個畫面的三角面數">${fmt(m.tris)} 面${m.delta ? `（${m.delta > 0 ? '+' : ''}${fmt(m.delta)}）` : ''}</span>` : ''}</p></li>`;
    }).join('');
  }
  // 拖曳分隔線
  const box = el('.bl-compare');
  const setX = f => { f = Math.max(0, Math.min(1, f)); box.style.setProperty('--x', (f * 100).toFixed(2) + '%'); };
  setX(0.5);
  const fromEvt = e => { const r = box.getBoundingClientRect(); setX((e.clientX - r.left) / r.width); };
  box.addEventListener('pointerdown', e => { box.setPointerCapture(e.pointerId); fromEvt(e); });
  box.addEventListener('pointermove', e => { if (box.hasPointerCapture(e.pointerId)) fromEvt(e); });
  box.addEventListener('keydown', e => { const x = parseFloat(box.style.getPropertyValue('--x')) / 100; if (e.key === 'ArrowLeft') setX(x - 0.05); if (e.key === 'ArrowRight') setX(x + 0.05); });

  sec.querySelectorAll('[data-shot]').forEach(b => b.onclick = () => { S.shot = L.shots[+b.dataset.shot]; sec.querySelectorAll('[data-shot]').forEach(x => x.setAttribute('aria-selected', String(x === b))); render(); });
  el('.bl-sel-a').onchange = e => { S.a = +e.target.value; render(); };
  el('.bl-sel-b').onchange = e => { S.b = +e.target.value; render(); };
  el('.bl-steps').onclick = e => { const b = e.target.closest('[data-step]'); if (!b) return; S.b = +b.dataset.step; S.a = Math.max(0, S.b - 1); render(); };
  // 逐步播放：每 2.4 秒往下一步，分隔線從右滑到左（錄螢幕就是一支升級短片）
  el('.bl-play').onclick = () => {
    const btn = el('.bl-play');
    if (S.timer) { clearInterval(S.timer); S.timer = 0; btn.setAttribute('aria-pressed', 'false'); btn.textContent = '▶ 逐步播放'; return; }
    btn.setAttribute('aria-pressed', 'true'); btn.textContent = '■ 停止';
    let i = 0; const go = () => { S.a = i; S.b = Math.min(i + 1, L.steps.length - 1); render(); box.classList.remove('bl-wipe'); setX(1); void box.offsetWidth; box.classList.add('bl-wipe'); setX(0); i = (i + 1) % Math.max(1, L.steps.length - 1); };
    go(); S.timer = setInterval(go, 2400);
  };
  render();
}

// 待升級清單
const T = { 1: '優先', 2: '接著做', 3: '之後' };
$('backlogAbout').textContent = log.backlog?.about || '';
$('backlogList').innerHTML = [1, 2, 3].map(t => {
  const items = (log.backlog?.items || []).filter(x => x.tier === t);
  return items.length ? `<h3>${T[t]}（${items.length}）</h3><ul>${items.map(x => `<li><a href="./?place=osm&id=${encodeURIComponent(x.place)}" title="看現在的樣子">${esc(x.name)}</a><span>${esc(x.why)}</span></li>`).join('')}</ul>` : '';
}).join('');
if (q.get('id')) document.getElementById(q.get('id'))?.scrollIntoView();
