// 時光走讀：角色互動畫面（第一期：小臺、映菊）。邏輯在 bond.js，資料在 public/data/game/companions.json。
// 首頁「今天遇到的人」、找不同畫面裡偷偷出現的角色、對話框、送禮、背包、她的家。
import { dailyLuck } from '../shared/seed.js';
import { loadBond, saveBond, levelOf, progress, encounter, pickTalk, addPoints, metToday, pointsOf, dailyItem, giveGift, returnsFor, homeStage } from './bond.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, k => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[k]));
let C = null, toast = () => { }, rerender = () => { };

export async function initCompanions(opts = {}) {
  toast = opts.toast || toast; rerender = opts.rerender || rerender;
  try { C = await fetch('data/game/companions.json').then(r => r.json()); } catch { C = null; return null; }
  const s = loadBond(), got = dailyItem(C, s, 'login'); saveBond(s);
  if (got) setTimeout(() => toast(`今天撿到「${itemName(got)}」，放進背包了`), 600);
  ensureDialog();
  return C;
}

const itemName = id => C.items.find(i => i.id === id)?.name || id;
const lvOf = id => levelOf(C, pointsOf(loadBond(), id));
const hearts = (comp, pts) => {
  const p = progress(C, pts), L = C.levels.find(x => x.lv === p.lv);
  return `<span class="g-lv">${p.lv ? `${p.lv} 級・${esc(L.name)}` : '還沒見過'}</span><span class="g-meter" title="${p.next ? `下一級：${esc(p.next.name)}（${p.next.unlock}）` : '這一期的最高等級'}"><i style="width:${Math.round(p.ratio * 100)}%"></i></span>`;
};

/** 首頁區塊：今天遇到的人、角色、背包 */
export function homeHTML() {
  if (!C) return '';
  const s = loadBond(), today = C.companions.map(c => ({ c, sp: encounter(c) }));
  const meet = today.filter(x => x.sp);
  const card = ({ c, sp }) => {
    const met = metToday(s, c.id), pts = pointsOf(s, c.id);
    if (sp.where === 'diff') return `<div class="g-meet hidden"><img src="${esc(c.face)}" alt="" class="g-face dim"><div><strong>${esc(pts ? c.name : '一個陌生的女孩')}</strong><p>${met ? `剛剛在找不同裡遇到她了。` : `聽說今天有人${esc(sp.say)}⋯⋯去「找不同」的畫面裡找找看。`}</p>${pts ? hearts(c, pts) : ''}</div></div>`;
    return `<button class="g-meet" data-talk="${esc(c.id)}"><img src="${esc(c.stand)}" alt="${esc(c.name)}" class="g-stand"><div><strong>${esc(pts ? c.name : '一個陌生的女孩')}</strong><p>${esc(sp.say)}</p>${pts ? hearts(c, pts) : ''}<em>${met ? '再聊一下 →' : '去打招呼 →'}</em></div></button>`;
  };
  const known = C.companions.filter(c => pointsOf(s, c.id) > 0);
  const bag = Object.entries(s.bag);
  return `
  <h2 class="g-h">今天遇到的人</h2>
  ${meet.length ? `<div class="g-meets">${meet.map(card).join('')}</div>` : '<p class="g-soon">今天街上很安靜，好像沒遇到熟人。明天再來看看。</p>'}
  ${known.length ? `<h2 class="g-h">認識的人</h2><div class="g-people">${known.map(c => {
    const lv = lvOf(c.id), home = homeStage(c, lv);
    return `<div class="g-person"><img src="${esc(c.face)}" alt="" class="g-face"><div><strong>${esc(c.name)}</strong><small>${esc(c.about)}</small>${hearts(c, pointsOf(s, c.id))}
      <div class="g-prow">${home ? `<button class="g-chip" data-home="${esc(c.id)}">去${esc(c.home.name)}</button>` : `<span class="g-lock">3 級解鎖：她的家</span>`}${returnsFor(c, lv).length ? `<button class="g-chip" data-mem="${esc(c.id)}">回憶冊 ${returnsFor(c, lv).length}</button>` : ''}</div></div></div>`;
  }).join('')}</div>` : ''}
  <h2 class="g-h">背包</h2>
  ${bag.length ? `<div class="g-bag">${bag.map(([id, n]) => { const it = C.items.find(i => i.id === id); return `<span class="g-item" title="${esc(it?.note)}">${esc(it?.name || id)}${n > 1 ? ` ×${n}` : ''}<small>${esc(it?.era)}</small></span>`; }).join('')}</div>` : '<p class="g-soon">背包是空的。每天第一次來、每完成一個任務，都會撿到一件年代小物，可以送給遇到的人。</p>'}
  <p class="g-foot">${esc(C.credit)}</p>`;
}

/** 首頁按鈕綁定 */
export function bindHome(root) {
  for (const b of root.querySelectorAll('[data-talk]')) b.onclick = () => talk(C.companions.find(c => c.id === b.dataset.talk));
  for (const b of root.querySelectorAll('[data-home]')) b.onclick = () => openHome(C.companions.find(c => c.id === b.dataset.home));
  for (const b of root.querySelectorAll('[data-mem]')) b.onclick = () => openMemories(C.companions.find(c => c.id === b.dataset.mem));
}

/** 找不同畫面：今天她躲在這張圖裡的話，放上立牌；點到她就算相遇（不算點錯） */
export function decorateDiff(pic, diffId) {
  if (!C) return;
  for (const c of C.companions) {
    const sp = encounter(c); if (!sp || sp.where !== 'diff' || sp.diff !== diffId) continue;
    const img = document.createElement('img');
    img.src = sp.past && c.standPast ? c.standPast : c.stand; img.alt = c.name; img.className = 'g-peeker';
    Object.assign(img.style, { left: sp.x * 100 + '%', top: sp.y * 100 + '%', height: sp.h * 100 + '%' });
    img.addEventListener('click', e => {
      e.stopPropagation();
      const s = loadBond(), first = !pointsOf(s, c.id), n = addPoints(C, s, c.id, 'findHidden'); saveBond(s);
      img.classList.add('found');
      if (n) toast(first ? `你發現了一個人⋯⋯` : `找到${c.name}了！好感 +${n}`);
      setTimeout(() => talk(c), 400);
    });
    pic.append(img);
  }
}

/** 完成任務時：再撿一件小物；今天見過的人好感 +3（她看到你在認真走讀） */
export function onTaskDone() {
  if (!C) return;
  const s = loadBond(), got = dailyItem(C, s, 'task');
  for (const c of C.companions) if (metToday(s, c.id)) addPoints(C, s, c.id, 'dailyTask');
  saveBond(s);
  if (got) setTimeout(() => toast(`撿到「${itemName(got)}」`), 1200);
}

// ── 對話框 ──
function ensureDialog() {
  if (document.getElementById('gTalk')) return;
  document.body.insertAdjacentHTML('beforeend', `<dialog id="gTalk" class="g-dlg g-talk"><div class="g-talk-in" id="gTalkIn"></div></dialog>`);
  const d = document.getElementById('gTalk');
  d.addEventListener('close', () => rerender());
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
}

function talk(c) {
  const d = document.getElementById('gTalk'), box = document.getElementById('gTalkIn');
  const s = loadBond(), first = !pointsOf(s, c.id);
  const gained = addPoints(C, s, c.id, 'meet'); saveBond(s);
  const lv = Math.max(1, lvOf(c.id)), t = pickTalk(c, lv);
  const lines = [...(first ? [`（${c.about}）`] : []), ...t.say];
  let i = 0;
  const head = () => `<div class="g-talk-top"><img src="${esc(c.face)}" alt="" class="g-face"><div><strong>${esc(c.name)}</strong><small>${esc(c.age)}・${c.bond === 'friend' ? '友情線' : '心動線'}</small>${hearts(c, pointsOf(loadBond(), c.id))}</div><button class="g-back" aria-label="關閉" id="gTalkX">×</button></div>`;
  const stand = `<img src="${esc(c.stand)}" alt="" class="g-talk-stand">`;
  const step = () => {
    if (i < lines.length) {
      box.innerHTML = head() + stand + `<p class="g-line">${esc(lines[i])}</p><button class="g-wide" id="gNextL">▼</button>`;
      document.getElementById('gNextL').onclick = () => { i++; step(); };
    } else {
      box.innerHTML = head() + stand + `<p class="g-line">${esc(t.ask)}</p><div class="g-opts">${t.opts.map((o, k) => `<button data-o="${k}">${esc(o.t)}</button>`).join('')}</div>`;
      for (const b of box.querySelectorAll('[data-o]')) b.onclick = () => {
        const o = t.opts[+b.dataset.o], s2 = loadBond(), n = o.good ? addPoints(C, s2, c.id, 'talkGood') : 0; saveBond(s2);
        after(o.r, n);
      };
    }
    document.getElementById('gTalkX').onclick = () => d.close();
  };
  const after = (reply, n) => {
    const s2 = loadBond(), bag = Object.keys(s2.bag), gave = s2.c[c.id]?.once?.['gift|' + dailyLuck()] != null;
    box.innerHTML = head() + stand + `<p class="g-line">${esc(reply)}</p>${n ? `<p class="g-plus">好感 +${n}</p>` : ''}
      <div class="g-row2">${bag.length && !gave ? '<button class="g-wide" id="gGift">送她一件小物</button>' : ''}<button class="g-wide g-ghost" id="gBye">${gave ? '今天已經送過禮物了，' : ''}說再見</button></div>`;
    document.getElementById('gTalkX').onclick = () => d.close();
    document.getElementById('gBye').onclick = () => d.close();
    const g = document.getElementById('gGift'); if (g) g.onclick = () => pickGift(c, head, stand);
  };
  step();
  if (!d.open) d.showModal();
  if (gained && !first) toast(`好感 +${gained}`);
}

function pickGift(c, head, stand) {
  const box = document.getElementById('gTalkIn'), s = loadBond();
  box.innerHTML = head() + `<p class="g-line">要送什麼給${esc(c.name)}？</p><div class="g-bag pick">${Object.entries(s.bag).map(([id, n]) => { const it = C.items.find(i => i.id === id); return `<button class="g-item" data-g="${esc(id)}">${esc(it?.name || id)}${n > 1 ? ` ×${n}` : ''}<small>${esc(it?.note)}</small></button>`; }).join('')}</div>`;
  document.getElementById('gTalkX').onclick = () => document.getElementById('gTalk').close();
  for (const b of box.querySelectorAll('[data-g]')) b.onclick = () => {
    const s2 = loadBond(), before = levelOf(C, pointsOf(s2, c.id)), r = giveGift(C, s2, c, b.dataset.g); saveBond(s2);
    if (!r) return;
    const after = levelOf(C, pointsOf(s2, c.id));
    const say = r.mood === 'liked' ? `「${itemName(b.dataset.g)}」！你怎麼知道我喜歡這個？謝謝你。` : r.mood === 'meh' ? `嗯⋯⋯謝謝，我收下了。` : `謝謝你，我會好好留著。`;
    const lvUp = after > before ? C.levels.find(L => L.lv === after) : null;
    const back = lvUp ? returnsFor(c, after).filter(x => x.lv === after)[0] : null;
    box.innerHTML = head() + stand + `<p class="g-line">${esc(say)}</p>${r.points ? `<p class="g-plus">好感 +${r.points}</p>` : ''}
      ${lvUp ? `<p class="g-lvup">升到 ${after} 級「${esc(lvUp.name)}」：${esc(lvUp.unlock)}</p>` : ''}
      ${back ? `<p class="g-line">${esc(back.text)}</p>${ytCard(back)}` : ''}
      <button class="g-wide g-ghost" id="gBye">說再見</button>`;
    document.getElementById('gTalkX').onclick = () => document.getElementById('gTalk').close();
    document.getElementById('gBye').onclick = () => document.getElementById('gTalk').close();
  };
}

const ytCard = r => `<a class="g-yt" href="https://www.youtube.com/watch?v=${esc(r.id)}" target="_blank" rel="noopener"><img src="https://i.ytimg.com/vi/${esc(r.id)}/mqdefault.jpg" alt="" loading="lazy"><span>在 YouTube 看 ↗</span></a>`;

function openMemories(c) {
  const d = document.getElementById('gTalk'), box = document.getElementById('gTalkIn'), lv = lvOf(c.id);
  box.innerHTML = `<div class="g-talk-top"><img src="${esc(c.face)}" alt="" class="g-face"><div><strong>${esc(c.name)}的回憶冊</strong><small>她送你的東西</small></div><button class="g-back" aria-label="關閉" id="gTalkX">×</button></div>
    ${returnsFor(c, lv).map(r => `<p class="g-line">${esc(r.text)}</p>${ytCard(r)}`).join('')}`;
  document.getElementById('gTalkX').onclick = () => d.close();
  if (!d.open) d.showModal();
}

/** 她的家：一間會跟著好感長大的房間，你送的禮物擺在架上 */
function openHome(c) {
  const d = document.getElementById('gTalk'), box = document.getElementById('gTalkIn'), s = loadBond(), lv = lvOf(c.id), st = homeStage(c, lv);
  const given = s.c[c.id]?.given || [];
  box.innerHTML = `<div class="g-talk-top"><img src="${esc(c.face)}" alt="" class="g-face"><div><strong>${esc(c.home.name)}</strong><small>${esc(c.home.where)}・${esc(st.name)}</small></div><button class="g-back" aria-label="關閉" id="gTalkX">×</button></div>
    ${roomSVG(c, given)}
    <p class="g-line">${esc(st.desc)}</p>
    <p class="g-soon">架上擺著你送的 ${given.length} 件禮物。${c.home.stages.filter(x => x.lv > lv).map(x => `${x.lv} 級：${esc(x.name)}`).join('、')}</p>`;
  document.getElementById('gTalkX').onclick = () => d.close();
  if (!d.open) d.showModal();
}

function roomSVG(c, given) {
  const studio = c.id === 'yingju';
  const shelf = given.slice(-8).map((id, k) => `<g transform="translate(${178 + (k % 4) * 34},${k < 4 ? 92 : 128})"><rect width="28" height="22" rx="3" fill="${['#c23a2b', '#d9a441', '#4f7a63', '#6c7fa8'][k % 4]}"/><text x="14" y="15" font-size="10" text-anchor="middle" fill="#fffdf5">${esc(itemName(id).slice(0, 2))}</text></g>`).join('');
  return `<svg class="g-room" viewBox="0 0 320 220" role="img" aria-label="${esc(c.home.name)}">
    <rect width="320" height="220" fill="#efe6d4"/><rect y="168" width="320" height="52" fill="#b58a5e"/><path d="M0 168h320" stroke="#8a6440" stroke-width="2"/>
    <rect x="22" y="30" width="92" height="74" fill="#9cc3d6" stroke="#6d4c33" stroke-width="5"/><path d="M68 30v74M22 67h92" stroke="#6d4c33" stroke-width="3"/>
    ${studio ? '<path d="M30 60l12-18 14 10 18-20 20 26" fill="none" stroke="#5f6f7a" stroke-width="3"/>' : '<rect x="36" y="70" width="64" height="14" fill="#a5432f"/><rect x="44" y="60" width="8" height="10" fill="#a5432f"/>'}
    <rect x="170" y="116" width="146" height="6" fill="#6d4c33"/><rect x="170" y="80" width="146" height="6" fill="#6d4c33"/>${shelf}
    ${studio
      ? '<g><path d="M40 190l26-70 26 70M66 120v-6" stroke="#6d4c33" stroke-width="4" fill="none"/><rect x="44" y="124" width="44" height="34" fill="#fffdf5" stroke="#6d4c33" stroke-width="2"/><path d="M50 150c8-14 16-4 22-16 6 8 10 4 12 10" stroke="#c23a2b" fill="none" stroke-width="2"/></g><rect x="120" y="150" width="70" height="8" fill="#6d4c33"/><rect x="126" y="158" width="6" height="22" fill="#6d4c33"/><rect x="178" y="158" width="6" height="22" fill="#6d4c33"/><path d="M150 150v-14h6v14" fill="#f5f2e9" stroke="#6d4c33"/>'
      : '<rect x="20" y="140" width="120" height="34" rx="4" fill="#fffdf5" stroke="#6d4c33" stroke-width="2"/><rect x="20" y="132" width="34" height="14" rx="4" fill="#9cc3d6"/><rect x="190" y="146" width="90" height="8" fill="#6d4c33"/><rect x="196" y="154" width="6" height="22" fill="#6d4c33"/><rect x="268" y="154" width="6" height="22" fill="#6d4c33"/><rect x="220" y="134" width="22" height="12" rx="2" fill="#253d35"/><circle cx="231" cy="140" r="4" fill="#9cc3d6"/>'}
  </svg>`;
}
