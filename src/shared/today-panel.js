// 「今天」面板：放在 3D 頁景點列右側。節氣、節日、今日一處、今日問答（蓋節氣章）。
// 計算都在 today.js（純函式）；資料 public/data/today.json；紀錄只存在這個瀏覽器。
import './today.css';
import { ymdTW, addDays, termOf, lunarOf, lunarLabel, festivalsOn, nextFestival, dailyPick, dailyQuiz, loadToday, markToday, streak, termStampId } from './today.js';
import { award, loadStamps } from './stamps.js';
import { loadThemes, themeForDate } from './themes.js';
import { BIRTHDAYS } from './temples.js';
import { CHANNEL } from './videos.js';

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

  // 小遊戲今日任務（遊戲台 src/game/invites.js）：放在今日小任務下面；建一次，每次重畫面板再放回去
  const gameBox = document.createElement('section'); gameBox.className = 'td-game';
  import('../game/invites.js').then(m => m.mountMission(gameBox)).then(a => {
    if (!a) return; gameBox.insertAdjacentHTML('afterbegin', '<h4>小遊戲・時光走讀 <small>自己的連續天數，和上面分開算</small></h4>');
  }).catch(err => console.warn('今日任務', err));

  function visit(id) { if (pick && id === pick.id && !loadToday().days[ymd]?.visit) { markToday(ymd, { visit: true }); render(); } }

  function render() {
    const rec = loadToday().days[ymd] || {}, st = loadStamps();
    const got = data.terms.filter(t => st[termStampId(t.name)]).length, n = streak(loadToday(), ymd);
    const todo = (pick && !rec.visit ? 1 : 0) + (rec.quiz ? 0 : 1);
    const festLine = todayFests.length ? `今天${todayFests.map(f => f.name).join('、')}` : upcoming ? `${upcoming.fest.name}再 ${upcoming.days} 天` : '';
    btn.title = '今天：節氣、節日、今日一處和小問答';
    btn.innerHTML = `<span class="td-seal" aria-hidden="true">${esc(tName.slice(-1))}</span>
      <span class="td-txt"><small><b class="td-k">今天</b> ${md(ymd)}（${wd}）・農曆${esc(lunar)}</small><strong>${esc(term.today ? `今天${tName}` : tName)}${festLine ? `<em>・${esc(festLine)}</em>` : ''}${pick ? `<em class="td-pickl">・今日一處 ${esc(pick.name)}</em>` : ''}</strong></span>
      ${todo ? `<b class="td-dot" aria-label="還有 ${todo} 個今日小任務">${todo}</b>` : '<b class="td-dot ok" aria-label="今日任務完成">✓</b>'}`;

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
    pop.querySelector('.td-foot').before(gameBox);
    pop.querySelector('.td-x').onclick = () => toggle(false);
    for (const b of pop.querySelectorAll('.td-opts button')) b.onclick = () => {
      const i = +b.dataset.i, ok = i === q.answer;
      markToday(ymd, { quiz: true, pick: i, ok });
      if (ok) award(termStampId(tName), 'today');
      render();
    };
  }
  function toggle(open = pop.hidden) {
    pop.hidden = !open; btn.setAttribute('aria-expanded', String(open)); slot.classList.toggle('open', open);
    if (open) pop.querySelector('.td-x')?.focus();
  }
  btn.onclick = () => toggle();
  addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) { toggle(false); btn.focus(); } });
  addEventListener('pointerdown', e => { if (!pop.hidden && !slot.contains(e.target)) toggle(false); });
  render(); visit(hereId);
  if (new URLSearchParams(location.search).has('today')) toggle(true);
  else nudge();
  // 每天第一次進 3D 頁、今日任務還沒做完時，畫面左下浮出一張小卡提醒（一天只出現一次，按 × 或開始就收起）
  function nudge() {
    const rec = loadToday().days[ymd] || {}, todo = [!rec.quiz && `答一題蓋「${tName}」章`, pick && !rec.visit && `去今日一處：${pick.name}`, '時光走讀的今日任務'].filter(Boolean);
    let seen = null; try { seen = localStorage.getItem(NUDGE_KEY); } catch { }
    const viewer = document.getElementById('viewer');
    if (seen === ymd || rec.quiz || !viewer) return;
    setTimeout(() => {
      if (!pop.hidden || document.querySelector('.td-nudge')) return;
      try { localStorage.setItem(NUDGE_KEY, ymd); } catch { }
      const card = document.createElement('div'); card.className = 'td-nudge'; card.setAttribute('role', 'note'); card.setAttribute('aria-label', '今日任務提醒');
      card.innerHTML = `<span class="td-seal" aria-hidden="true">${esc(tName.slice(-1))}</span><div><b>今日任務還有 ${todo.length} 項</b><ul>${todo.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
        <p><button type="button" class="td-nudge-go">開始 →</button><a href="./game.html">玩時光走讀</a></p></div><button type="button" class="td-nudge-x" aria-label="關閉提醒">×</button>`;
      viewer.append(card);
      const off = () => { card.classList.add('out'); setTimeout(() => card.remove(), 250); };
      card.querySelector('.td-nudge-go').onclick = () => { off(); toggle(true); };
      card.querySelector('.td-nudge-x').onclick = off;
      setTimeout(() => card.isConnected && !card.matches(':hover') && off(), 20000);
    }, 6000);
  }
  return { here: visit, open: () => toggle(true) };
}
