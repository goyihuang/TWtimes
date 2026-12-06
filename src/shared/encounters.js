// 3D 場景偶遇泡泡（2026-12-06 使用者：像建設遊戲的任務引導；觀察 3D 場景時發現小樂趣，
// 例如臺北車站要你看它、點了去今昔對照；不是常駐的，隨機出現一段時間就消失，才有驚喜感；
// 偶遇角色觸發任務：角色好感、找東西集章……但還是有一個統一的每日任務收納介面）。說明 docs/encounters.md。
//   泡泡貼在 3D 物件上（每一格重新投影），過 life 秒自己淡掉；一次只出一個，每次進場最多幾個。
//   點泡泡 → 全站統一的提示卡（guide.js coach）貼在泡泡旁；接下任務 → 光點飛進右上「今天」，任務收在那裡（quests.js）。
// 資料 public/data/encounters.json；純函式在 encounters-logic.js。
import { coach, flyInto } from './guide.js';
import { loadStamps } from './stamps.js';
import { addQuest, loadQuests } from './quests.js';
import { eligible, resolveAnchor, seenToday, markSeen, eraYearOf } from './encounters-logic.js';
import { loadSave } from '../game/logic.js';
import './encounters.css';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rand = ([a, b]) => (a + Math.random() * (b - a)) * 1000;
const fetchJSON = u => fetch(new URL(u, document.baseURI)).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
let cfgCache = null;
const today = () => document.getElementById('tdOpen');

/** 掛上偶遇泡泡；這個地點沒有資料就回 null。games()：3D 現場任務（scene-games.js）的 api */
export async function mountEncounters(api, { viewer, place, games = () => null, status = () => { } } = {}) {
  if (!viewer || !place || !api?.camera || !api.THREE) return null;
  const cfg = await (cfgCache ||= fetchJSON('data/encounters.json').catch(() => ({ places: {} })));
  const spec = cfg.places?.[place]; if (!spec?.bubbles?.length) return null;
  const [wd, comp] = await Promise.all([fetchJSON('data/wonders.json').catch(() => ({})), fetchJSON('data/game/companions.json').catch(() => null)]);
  const T = api.THREE, wplace = wd.places?.[place] || {}, stampsOf = wplace.stamps || [];
  const timing = { first: [10, 18], gap: [35, 70], life: 22, maxPerVisit: 6, ...cfg.timing };
  // 「focus」：一進場鏡頭看的地方（沒有 controls 的舊引擎，取鏡頭正前方 140 公尺）
  const focus = api.controls?.target?.clone?.() || (() => { const d = new T.Vector3(); api.camera.getWorldDirection(d); d.y = 0; d.normalize(); return api.camera.position.clone().addScaledVector(d, 140).setY(0); })();
  const canvas = api.renderer?.domElement || viewer.querySelector('canvas');
  const name = wplace.name || place;

  const anchors = new Map();
  for (const b of spec.bubbles) { const p = resolveAnchor(b, wplace, focus && focus.toArray()); if (p) anchors.set(b.id, new T.Vector3(...p)); }
  const shownThisVisit = new Set();
  let cur = null, timer = 0, raf = 0, stopped = false;

  const ctx = () => ({ year: eraYearOf(api.eras?.[api.state?.era]), stamps: loadStamps(), game: loadSave().done, quests: loadQuests(), companions: comp?.companions || [], seen: seenToday() });
  const v = new T.Vector3();
  function screenOf(id) {
    const a = anchors.get(id); if (!a || !canvas) return null;
    const r = canvas.getBoundingClientRect(), vr = viewer.getBoundingClientRect();
    v.copy(a).project(api.camera); if (v.z > 1 || Math.abs(v.x) > 0.92 || v.y > 0.86 || v.y < -0.8) return null;
    if (api.camera.position.distanceTo(a) > 420) return null;
    return [(v.x + 1) / 2 * r.width + r.left - vr.left, (1 - v.y) / 2 * r.height + r.top - vr.top];
  }
  const busy = () => document.hidden || document.body.classList.contains('clean-view') || document.body.classList.contains('flying')
    || document.querySelector('.gd-coach, .sg-layer:not([hidden])') || !document.getElementById('tdPop')?.hidden && document.getElementById('tdPop');

  function schedule(range) { clearTimeout(timer); if (!stopped) timer = setTimeout(spawn, rand(range)); }
  function spawn() {
    if (stopped) return;
    if (shownThisVisit.size >= timing.maxPerVisit) return;
    if (busy() || cur) return schedule([6, 10]);
    const c = ctx(), list = spec.bubbles.filter(b => anchors.has(b.id) && !shownThisVisit.has(b.id) && eligible(b, c) && screenOf(b.id));
    if (!list.length) return schedule([12, 20]);
    show(list[Math.floor(Math.random() * list.length)]);
  }

  function show(b) {
    shownThisVisit.add(b.id);
    const ch = b.kind === 'char' ? comp?.companions?.find(x => x.id === b.char) : null;
    const el = document.createElement('button');
    el.type = 'button'; el.className = `ec-bub k-${b.kind}`;
    el.style.setProperty('--life', timing.life + 's');
    const label = ch ? `${ch.name}：${ch.catch || '嗨！'}` : b.label;
    el.innerHTML = `<i class="ec-ico" aria-hidden="true">${ch ? `<img src="${esc(ch.face)}" alt="">` : esc(b.icon || '？')}</i><span>${esc(label)}</span><svg class="ec-life" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16"/></svg>`;
    el.setAttribute('aria-label', label);
    viewer.append(el);
    cur = { b, el, ch, born: performance.now(), used: false };
    el.onclick = e => { e.stopPropagation(); use(cur); };
    for (const ev of ['pointerdown', 'pointerup']) el.addEventListener(ev, e => e.stopPropagation());
    loop();
    cur.kill = setTimeout(() => fade(cur), timing.life * 1000);
  }
  function loop() {
    cancelAnimationFrame(raf);
    const step = () => {
      if (!cur || cur.used) return;
      const p = screenOf(cur.b.id), c = ctx();
      if (!eligible(cur.b, { ...c, seen: {} })) return fade(cur);   // 換了年代、章已經蓋到
      cur.el.classList.toggle('off', !p);
      if (p) { cur.el.style.left = p[0] + 'px'; cur.el.style.top = p[1] + 'px'; }
      raf = requestAnimationFrame(step);
    };
    step();
  }
  function fade(c) {
    if (!c || c !== cur) return;
    clearTimeout(c.kill); cancelAnimationFrame(raf);
    c.el.classList.add('out'); setTimeout(() => c.el.remove(), 400);
    cur = null; schedule(timing.gap);
  }

  // ── 點了泡泡：提示卡貼在泡泡旁（全站統一形式）──
  function use(c) {
    if (!c || c.used) return;
    c.used = true; clearTimeout(c.kill); cancelAnimationFrame(raf); markSeen(c.b.id);
    c.el.classList.add('used');
    const done = () => { c.el.remove(); if (cur === c) { cur = null; schedule(timing.gap); } };
    let dest = null; const into = () => dest;
    const b = c.b, seal = b.icon || '？';
    const quest = q => { const fresh = addQuest({ place, placeName: name, href: `./?place=${encodeURIComponent(place)}`, ...q }); dest = today(); if (fresh) status(`接下任務：${q.title}（收在右上「今天」）`); };
    let card;
    if (b.kind === 'look') {
      const acts = [];
      if (b.compare) acts.push({ label: '去今昔對照 ↗', primary: true, onClick: () => location.assign(`./compare.html?scene=${encodeURIComponent(b.compare)}`) });
      if (b.era) { const i = (api.eras || []).findIndex(e => String(e.id) === String(b.era)); if (i >= 0 && i !== api.state?.era) acts.push({ label: `在這裡切到 ${b.era}`, onClick: () => api.setEra?.(i) }); }
      card = coach(c.el, { title: b.title, seal, body: `<p>${esc(b.text)}</p>`, actions: acts, auto: 14000, into });
    } else if (b.kind === 'find') {
      const st = stampsOf.find(s => s.id === b.stamp);
      card = coach(c.el, { title: b.title, seal, body: `<p>${esc(b.text)}</p>`, auto: 14000, into,
        actions: [{ label: '接下任務', primary: true, onClick: () => quest({ id: 'enc-' + b.id, kind: 'find', stamp: b.stamp, seal: st?.seal || seal, title: `${name}・找到「${st?.name || b.label}」`, hint: st?.hint || b.text }) }] });
    } else if (b.kind === 'task') {
      const [type, id] = String(b.game).split(':');
      card = coach(c.el, { title: b.title, seal, body: `<p>${esc(b.text)}</p>`, auto: 14000, into,
        actions: [{ label: '現在玩', primary: true, onClick: () => games()?.start(type, id) },
          { label: '先收進任務', onClick: () => quest({ id: 'enc-' + b.id, kind: 'task', task: id, seal, title: `${name}・${b.label.replace(/？$/, '')}`, href: `./?place=${encodeURIComponent(place)}&games=1` }) }] });
    } else if (b.kind === 'char' && c.ch) {
      card = talk(c, into, d => { dest = d; }, quest);
    }
    if (!card) return done();
    // 卡片收起後才拿掉泡泡（卡片要量泡泡的位置）
    const wait = setInterval(() => { if (!card.el.isConnected) { clearInterval(wait); done(); } }, 300);
  }

  // ── 角色搭話：好感和時光走讀共用（tw-bond-v1）；聊完她可能請你幫忙找東西 ──
  function talk(c, into, setDest, quest) {
    const ch = c.ch;
    let card = null, failed = false;
    import('../game/bond.js').then(B => {
      const s = B.loadBond(), lv = B.levelOf(comp, B.pointsOf(s, ch.id)) || 1, t = B.pickTalk(ch, lv);
      if (!t) { failed = true; return; }
      const met = B.addPoints(comp, s, ch.id, 'meet'); B.saveBond(s);
      const c0 = ctx(), finds = spec.bubbles.filter(b => b.kind === 'find' && !c0.stamps[b.stamp] && !c0.quests.some(q => q.stamp === b.stamp));
      const fb = finds.find(b => eligible(b, { ...c0, seen: {} })) || finds[0], want = fb && stampsOf.find(x => x.id === fb.stamp);   // 先挑這個年代找得到的
      card = coach(c.el, {
        title: `${ch.name}`, seal: ch.name[0], auto: 30000, into,
        body: `<div class="ec-talk"><img src="${esc(ch.face)}" alt="" class="ec-face"><div>${t.say.map(x => `<p>${esc(x)}</p>`).join('')}<p><b>${esc(t.ask)}</b></p>
          <p class="ec-opts">${t.opts.map((o, i) => `<button type="button" data-o="${i}">${esc(o.t)}</button>`).join('')}</p><p class="ec-r" hidden></p></div></div>
          <p class="ec-note">對話是虛構的；好感和「時光走讀」共用${met ? '・今天第一次遇到 +' + met : ''}</p>`,
        actions: [{ label: '到時光走讀找她', onClick: () => location.assign('./game.html') }],
      });
      if (!card) { failed = true; return; }
      for (const btn of card.el.querySelectorAll('[data-o]')) btn.onclick = () => {
        const o = t.opts[+btn.dataset.o], s2 = B.loadBond(), n = o.good ? B.addPoints(comp, s2, ch.id, 'talkGood') : 0; B.saveBond(s2);
        card.el.querySelector('.ec-opts').remove();
        const r = card.el.querySelector('.ec-r'); r.hidden = false;
        r.innerHTML = `${esc(o.r)}${n ? `<small>好感 +${n}</small>` : ''}${want ? `<br>對了，我剛剛好像看到……${esc(want.hint)}。你幫我找找？ <button type="button" class="ec-take">好，我去找</button>` : ''}`;
        r.querySelector('.ec-take')?.addEventListener('click', () => {
          quest({ id: 'enc-' + ch.id + '-' + want.id, kind: 'find', stamp: want.id, seal: want.seal, title: `${ch.name}拜託：找到「${want.name}」`, hint: want.hint });
          setDest(today()); card.close();
        });
      };
    }).catch(err => { failed = true; console.warn('角色搭話', err); });
    // 對話卡是非同步建的：先給一個殼，建好之後看真的卡片；失敗就當作已收起
    return { get el() { return card?.el || { isConnected: !failed }; } };
  }

  // 蓋到任務要的章：任務完成，光點飛進「今天」
  const onStamp = e => {
    const q = loadQuests().find(x => x.stamp === e.detail?.id && !x.done); if (!q) return;
    setTimeout(() => { const from = viewer.querySelector('.wd-seal b')?.getBoundingClientRect(); flyInto(from, today()); status(`任務完成：${q.title}`); dispatchEvent(new CustomEvent('tw-quests')); }, 1400);
  };
  addEventListener('tw-stamp', onStamp);

  schedule(timing.first);
  return {
    /** 測試、截圖用：馬上冒一個（可指定 id） */
    pop(id) { const b = spec.bubbles.find(x => x.id === id) || spec.bubbles.find(x => eligible(x, ctx()) && screenOf(x.id)); if (!b) return false; if (cur) fade(cur); clearTimeout(timer); show(b); return true; },
    get current() { return cur?.b.id || null; },
    screenOf,
    dispose() { stopped = true; clearTimeout(timer); cancelAnimationFrame(raf); if (cur) { clearTimeout(cur.kill); cur.el.remove(); } cur = null; removeEventListener('tw-stamp', onStamp); },
  };
}
