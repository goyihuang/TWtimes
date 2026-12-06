// 「今天」面板：放在 3D 頁景點列右側。節氣、節日、今日一處、今日問答（蓋節氣章）。
// 計算都在 today.js（純函式）；資料 public/data/today.json；紀錄只存在這個瀏覽器。
import './today.css';
import { ymdTW, addDays, termOf, lunarOf, lunarLabel, festivalsOn, nextFestival, dailyPick, dailyQuiz, loadToday, markToday, streak, termStampId } from './today.js';
import { award, loadStamps } from './stamps.js';
import { loadThemes, themeForDate } from './themes.js';
import { BIRTHDAYS } from './temples.js';
import { CHANNEL } from './videos.js';
import { coach, flyInto } from './guide.js';
import { loadQuests, questDone, tidy, dropQuest } from './quests.js';
import { sceneTasks, progressOf } from './scene-games-logic.js';
import { loadSave as loadGame } from '../game/logic.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const WEEK = '日一二三四五六';
const NUDGE_KEY = 'twtimes.today.nudge';
const md = ymd => { const [, m, d] = ymd.split('-').map(Number); return `${m}/${d}`; };

/**
 * slot：景點列裡放按鈕的元素；items：去哪走走（places.js placeDirectory().items）；hereId：目前所在地點
 * 回傳 { here(id) }：同一頁換地點時通知（今日一處算「去過」）
 */
export async function mountTodayPanel(slot, { items = [], hereId = null, now = new Date() } = {}) {
  let data;
  try { data = await fetch(new URL('data/today.json', document.baseURI)).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  catch (err) { console.warn('今天面板資料載入失敗', err); slot.remove(); return null; }
  const ymd = ymdTW(now), wd = WEEK[new Date(ymd + 'T00:00:00Z').getUTCDay()];
  const term = termOf(ymd), tName = data.terms[term.index].name, tNext = data.terms[term.next].name;
  const lunar = lunarLabel(lunarOf(ymd));
  const todayFests = festivalsOn(data.festivals, ymd), upcoming = todayFests.length ? null : nextFestival(data.festivals, ymd);
  const pick = dailyPick(items.filter(i => i.href), ymd), quiz = dailyQuiz(data, ymd);
  // 神明生日：今天的通行聖誕，或 30 天內下一個（點了到島嶼全景只亮那天過生日的廟）
  const bdOn = d => { const l = lunarOf(d); return l.leap ? [] : BIRTHDAYS.filter(b => b.md[0] === l.month && b.md[1] === l.day); };
  let bd = null;
  for (let i = 0; i <= 30 && !bd; i++) { const d = addDays(ymd, i), hit = bdOn(d); if (hit.length) { const l = lunarOf(d); bd = { days: i, ymd: d, names: hit.map(b => b.name), md: `${l.month}-${l.day}` }; } }
  const theme = themeForDate(await loadThemes().catch(() => []), now);

  const btn = document.createElement('button');
  btn.className = 'ss-today'; btn.id = 'tdOpen'; btn.setAttribute('aria-haspopup', 'dialog'); btn.setAttribute('aria-expanded', 'false');
  const pop = document.createElement('div');
  pop.className = 'td-pop'; pop.id = 'tdPop'; pop.hidden = true; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', '今天');
  slot.append(btn, pop);

  // 小遊戲今日任務（遊戲台 src/game/invites.js）：當「今日小任務」的第 3 項（2026-12-06 整合：不再另開一區、另算連續天數的標題）；
  // 建一次，每次重畫面板再放回清單裡
  const gameBox = document.createElement('div'); gameBox.className = 'td-game';
  import('../game/invites.js').then(m => m.mountMission(gameBox)).then(a => { if (a) render(); }).catch(err => console.warn('今日任務', err));

  // 任務收納：偶遇泡泡接下的任務（quests.js）＋各地 3D 現場任務的完成度（scene-games.json）
  let scenes = [];
  (async () => {
    const get = u => fetch(new URL(u, document.baseURI)).then(r => r.json());
    const [cfg, wd] = await Promise.all([get('data/scene-games.json'), get('data/wonders.json').catch(() => ({}))]);
    scenes = await Promise.all(Object.entries(cfg.places || {}).map(async ([place, c]) => ({ place, cfg: c, level: await get(`data/game/${c.level}.json`), wonders: wd.places?.[place]?.stamps || [] })));
    render();
  })().catch(err => console.warn('任務收納', err));
  const herePlace = new URLSearchParams(location.search).get('place');
  function inboxHTML(st) {
    const game = loadGame().done, ctx = { stamps: st, game }, list = tidy(loadQuests(), ctx);
    const rows = list.map(q => { const ok = questDone(q, ctx), here = q.place && q.place === herePlace;
      return `<div class="td-task ${ok ? 'done' : ''}"><i aria-hidden="true">${ok ? '✓' : esc(q.seal || '任')}</i><div><b>${esc(q.title)}</b>${q.hint && !ok ? `<span>${esc(q.hint)}</span>` : ''}</div>
        ${ok ? '<small>完成</small>' : `<span class="td-qa"><a class="td-go" href="${esc(q.href || './')}" ${here ? 'data-here="1"' : ''}>${here ? '就在這裡 →' : '去那裡 →'}</a><button class="td-drop" data-drop="${esc(q.id)}" aria-label="不做了" title="不做了">×</button></span>`}</div>`; }).join('');
    const sc = scenes.map(x => { const p = progressOf(sceneTasks(x.level, x.cfg, { done: game, stamps: st, wonders: x.wonders }));
      return `<a class="td-scene ${p.all ? 'ok' : ''}" href="./?place=${encodeURIComponent(x.place)}&games=1" style="--p:${p.total ? p.got / p.total : 0}"><i aria-hidden="true">${p.all ? '完' : esc(x.cfg.seals?.hunt || '任')}</i>${esc(x.level.name)}現場任務 <b>${p.got}／${p.total}</b></a>`; }).join('');
    const open = list.filter(q => !questDone(q, ctx)).length;
    return `<section class="td-inbox"><h4>任務收納 <small>${open ? `進行中 ${open} 個・` : ''}在 3D 場景偶遇、接下的任務都收在這裡</small></h4>
      ${rows || '<p class="td-sub">在 3D 街景裡逛逛，偶爾會冒出泡泡：建築要你看看它、屋頂上有東西在動、遇到小臺……接下的任務會收到這裡。</p>'}
      ${sc ? `<div class="td-scenes">${sc}</div>` : ''}</section>`;
  }

  let rendered = false;
  function visit(id) { if (pick && id === pick.id && !loadToday().days[ymd]?.visit) { markToday(ymd, { visit: true }); render(); } }

  function render() {
    const rec = loadToday().days[ymd] || {}, st = loadStamps();
    const got = data.terms.filter(t => st[termStampId(t.name)]).length, n = streak(loadToday(), ymd);
    // 今日任務完成度：今日問答、今日一處、時光走讀今日任務（遊戲任務完成時 mountMission 的章會變 ✓）
    const gameDone = gameBox.querySelector('.game-mission b')?.textContent === '✓';
    const tasks = [!!rec.quiz, ...(pick ? [!!rec.visit] : []), ...(gameBox.querySelector('.game-mission') ? [gameDone] : [])];
    const done = tasks.filter(Boolean).length, todo = tasks.length - done;
    const festLine = todayFests.length ? `今天${todayFests.map(f => f.name).join('、')}` : upcoming ? `${upcoming.fest.name}再 ${upcoming.days} 天` : '';
    btn.title = '今天：節氣、節日、今日一處和小問答';
    btn.innerHTML = `<span class="td-seal" aria-hidden="true">${esc(tName.slice(-1))}</span>
      <span class="td-txt"><small><b class="td-k">今天</b> ${md(ymd)}（${wd}）・農曆${esc(lunar)}</small><strong>${esc(term.today ? `今天${tName}` : tName)}${festLine ? `<em>・${esc(festLine)}</em>` : ''}${pick ? `<em class="td-pickl">・今日一處 ${esc(pick.name)}</em>` : ''}</strong></span>
      ${(() => { const st2 = loadStamps(), g2 = loadGame().done, n2 = loadQuests().filter(q => !questDone(q, { stamps: st2, game: g2 })).length; return n2 ? `<b class="td-qn" title="任務收納：進行中 ${n2} 個">任 ${n2}</b>` : ''; })()}
      ${todo ? `<b class="td-dot" aria-label="今日任務完成 ${done}／${tasks.length}">${done}/${tasks.length}</b>` : '<b class="td-dot ok" aria-label="今日任務全部完成">完</b>'}`;
    btn.style.setProperty('--td-p', tasks.length ? done / tasks.length : 0);
    btn.classList.toggle('td-all', !todo);
    // 全部完成那一刻：印章蓋下去（一天一次）
    if (!todo && rendered && !btn.dataset.sealed) { btn.dataset.sealed = '1'; btn.classList.add('td-stamp'); setTimeout(() => btn.classList.remove('td-stamp'), 900); }
    rendered = true;

    const q = quiz, ans = rec.quiz ? rec.pick : null;
    pop.innerHTML = `
      <div class="td-head"><div><span class="td-kicker">今天</span><h3>${+ymd.slice(5, 7)} 月 ${+ymd.slice(8)} 日（${wd}）</h3><p>農曆${esc(lunar)}</p></div>
        <button class="td-x" aria-label="關閉">×</button></div>
      <section class="td-term"><span class="td-big" aria-hidden="true">${[...tName].map(c => `<b>${esc(c)}</b>`).join('')}</span>
        <div><h4>${term.today ? `今天交節：${esc(tName)}` : `節氣・${esc(tName)}`}</h4><p>${esc(data.terms[term.index].note)}</p>
        <p class="td-sub">再 ${term.days} 天是「${esc(tNext)}」</p></div></section>
      <section class="td-fest">${todayFests.length ? todayFests.map(f => `<h4>🏮 今天是${esc(f.name)}</h4><p>${esc(f.note)}</p>`).join('')
        : upcoming ? `<h4>下一個節日：${esc(upcoming.fest.name)}</h4><p>${md(upcoming.ymd)}，再 ${upcoming.days} 天。${esc(upcoming.fest.note)}</p>` : '<p>近兩個月沒有節日。</p>'}
        ${bd ? `<p class="td-gods">${bd.days ? `神明生日・再 ${bd.days} 天（${md(bd.ymd)}）` : '🙏 今天神明生日'}：${esc(bd.names.join('、'))}
          <a href="./?place=tw&tp=1&td=${bd.days ? bd.md : 'today'}">在島嶼全景看${bd.days ? '那天' : '今天'}過生日的廟 →</a></p>` : ''}
        ${theme ? `<p class="td-theme">「${esc(theme.name)}」期間，臺中驛、臺南驛前、安平的 3D 場景會換上節日裝飾。</p>` : ''}</section>
      <section class="td-tasks"><h4>今日小任務 <small>每天換，同一天大家都一樣</small></h4>
        ${pick ? `<div class="td-task ${rec.visit ? 'done' : ''}"><i aria-hidden="true">${rec.visit ? '✓' : '1'}</i>
          <div><b>去今日一處</b><span>${esc([pick.city, pick.district].filter(Boolean).join('・'))}　${esc(pick.title || pick.name)}${pick.group === 'era' ? `<b class="pl-tag t-era">今昔</b>` : ''}</span></div>
          ${rec.visit ? '<small>去過了</small>' : `<a class="td-go" href="${esc(pick.href)}">去看看 →</a>`}</div>` : ''}
        <div class="td-task ${rec.quiz ? 'done' : ''}"><i aria-hidden="true">${rec.quiz ? '✓' : '2'}</i>
          <div><b>今日問答</b><span>${esc(q.q)}</span>
          <div class="td-opts" role="group" aria-label="選一個答案">${q.options.map((o, i) => `<button data-i="${i}" ${rec.quiz ? 'disabled' : ''} class="${rec.quiz && i === q.answer ? 'right' : rec.quiz && i === ans ? 'wrong' : ''}">${esc(o)}</button>`).join('')}</div>
          ${rec.quiz ? `<p class="td-res">${rec.ok ? `答對了！蓋了一枚「${esc(tName)}」節氣章。` : `答案是「${esc(q.options[q.answer])}」，明天再來。`}</p>
          <p class="td-subcta">明天還有新題目。新影片先上 YouTube：<a href="${CHANNEL.subscribe}" target="_blank" rel="noopener">▶ 訂閱</a>・<a href="${CHANNEL.facebook}" target="_blank" rel="noopener">追蹤粉專</a></p>` : ''}</div></div>
      </section>
      <div class="td-foot"><span class="td-terms" title="每個節氣期間答對一次問答，就蓋那個節氣的章">${data.terms.map(t => `<i class="${st[termStampId(t.name)] ? 'on' : ''}" title="${esc(t.name)}"></i>`).join('')}</span>
        <span>節氣章 <b>${got}</b>／24${n ? `・連續 ${n} 天` : ''}</span></div>`;
    pop.querySelector('.td-tasks').insertAdjacentHTML('afterend', inboxHTML(st));
    if (gameBox.querySelector('.game-mission')) {
      const gd = gameBox.querySelector('.game-mission b')?.textContent === '✓', row = document.createElement('div');
      row.className = `td-task td-gamerow ${gd ? 'done' : ''}`;
      row.innerHTML = `<i aria-hidden="true">${gd ? '✓' : pick ? '3' : '2'}</i><div></div>`;
      row.lastChild.append(gameBox); pop.querySelector('.td-tasks').append(row);
    }
    for (const b of pop.querySelectorAll('[data-drop]')) b.onclick = () => dropQuest(b.dataset.drop);
    for (const a of pop.querySelectorAll('[data-here]')) a.onclick = e => { e.preventDefault(); toggle(false); };
    pop.querySelector('.td-x').onclick = () => toggle(false);
    for (const b of pop.querySelectorAll('.td-opts button')) b.onclick = () => {
      const i = +b.dataset.i, ok = i === q.answer;
      markToday(ymd, { quiz: true, pick: i, ok });
      if (ok) award(termStampId(tName), 'today');
      const from = b.getBoundingClientRect();
      render();
      if (ok) flyInto(from, btn.querySelector('.td-seal') || btn, { label: tName });
    };
  }
  function toggle(open = pop.hidden) {
    pop.hidden = !open; btn.setAttribute('aria-expanded', String(open)); slot.classList.toggle('open', open);
    if (open) pop.querySelector('.td-x')?.focus();
  }
  btn.onclick = () => toggle();
  addEventListener('tw-quests', () => render());
  addEventListener('tw-stamp', () => setTimeout(render, 50));
  addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) { toggle(false); btn.focus(); } });
  addEventListener('pointerdown', e => { if (!pop.hidden && !slot.contains(e.target)) toggle(false); });
  render(); visit(hereId);
  if (new URLSearchParams(location.search).has('today')) toggle(true);
  else nudge();
  // 每天第一次進 3D 頁、今日任務還沒做完時：用全站統一的引導（guide.js）在右上「今天」按鈕旁提示；
  // 收起時縮成光點飛進按鈕，之後知道任務在這裡（一天只出現一次）
  function nudge() {
    const rec = loadToday().days[ymd] || {};
    let seen = null; try { seen = localStorage.getItem(NUDGE_KEY); } catch { }
    if (seen === ymd || rec.quiz) return;
    let tries = 0;
    setTimeout(function go() {
      if (!pop.hidden || !btn.isConnected || btn.getBoundingClientRect().width === 0) return;
      // 別的引導（例如 3D 現場任務）正在顯示：等它收起再出來，不要互相蓋掉
      if (document.querySelector('.gd-coach, .sg-layer:not([hidden])') && tries++ < 6) { setTimeout(go, 8000); return; }
      const todo = [!rec.quiz && `答一題蓋「${tName}」章`, pick && !rec.visit && `去今日一處：${pick.name}`, gameBox.querySelector('.game-mission') && '時光走讀的今日任務'].filter(Boolean);
      try { localStorage.setItem(NUDGE_KEY, ymd); } catch { }
      coach(btn, {
        title: `今日任務 ${todo.length} 項`, seal: tName.slice(-1),
        body: `<ul>${todo.map(t => `<li>${esc(t)}</li>`).join('')}</ul><p>之後隨時點這裡的「今天」繼續。</p>`,
        actions: [{ label: '開始 →', primary: true, onClick: () => toggle(true) }, { label: '玩時光走讀', onClick: () => location.assign('./game.html') }],
        auto: 15000,
      });
    }, 5000);
  }
  return { here: visit, open: () => toggle(true) };
}
