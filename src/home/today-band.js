// 首頁「今日任務」帶（緊接在時光之窗下面）：讓每天回來的理由一眼看到，並順勢邀訂閱。
//   左：今日問答（首頁就能直接答，答對蓋節氣章，和 3D 頁右上「今天」面板同一份紀錄）＋今日一處
//   中：小遊戲時光走讀的今日任務（src/game/invites.js mountMission）
//   右：每天一題、每週新影片 → 訂閱 YouTube／追蹤 Facebook
// 紀錄都只存在這個瀏覽器（today.js 的 twtimes.today.v1、stamps.js），不需要帳號。
import { ymdTW, termOf, dailyQuiz, dailyPick, loadToday, markToday, streak, termStampId } from '../shared/today.js';
import { award, loadStamps } from '../shared/stamps.js';
import { CHANNEL } from '../shared/videos.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** 首頁 HTML 的外框（內容由 mountTodayBand 填） */
export const todayBandHTML = () => `<section class="hm-band hm-in" id="hm-today" aria-labelledby="hm-band-h">
  <div class="hm-band-in"><div class="hm-band-quiz"></div><div class="hm-band-game"></div><div class="hm-band-sub"></div></div>
</section>`;

export async function mountTodayBand(root, { data, items = [] } = {}) {
  const box = root.querySelector('.hm-band'); if (!box || !data?.terms?.length) { box?.remove(); return; }
  const ymd = ymdTW(), term = termOf(ymd), tName = data.terms[term.index].name, quiz = dailyQuiz(data, ymd);
  const pick = dailyPick(items.filter(i => i.href), ymd);
  const quizEl = box.querySelector('.hm-band-quiz');
  const render = () => {
    const rec = loadToday().days[ymd] || {}, st = loadStamps(), n = streak(loadToday(), ymd);
    const got = data.terms.filter(t => st[termStampId(t.name)]).length;
    quizEl.innerHTML = `<p class="hm-eyebrow" id="hm-band-h">今日任務・${esc(ymd.slice(5).replace('-', '/'))}・${esc(tName)}</p>
      <h3>${rec.quiz ? (rec.ok ? `答對了！蓋了一枚「${esc(tName)}」章` : '明天再來挑戰') : '今日一題，答對蓋節氣章'}</h3>
      <p class="hm-q">${esc(quiz.q)}</p>
      <div class="hm-opts" role="group" aria-label="選一個答案">${quiz.options.map((o, i) => `<button type="button" data-i="${i}" ${rec.quiz ? 'disabled' : ''} class="${rec.quiz && i === quiz.answer ? 'right' : rec.quiz && i === rec.pick ? 'wrong' : ''}">${esc(o)}</button>`).join('')}</div>
      <p class="hm-band-meta">節氣章 <b>${got}</b>／24${n ? `・連續 <b>${n}</b> 天` : ''}${pick ? `・今日一處 <a href="${esc(pick.href)}">${esc(pick.name)} →</a>` : ''}</p>`;
    for (const b of quizEl.querySelectorAll('.hm-opts button')) b.onclick = () => {
      const i = +b.dataset.i, ok = i === quiz.answer;
      markToday(ymd, { quiz: true, pick: i, ok }); if (ok) award(termStampId(tName), 'home');
      render();
    };
  };
  render();
  const game = box.querySelector('.hm-band-game');
  game.innerHTML = `<p class="hm-eyebrow">小遊戲・時光走讀</p><h3>今天的任務</h3><div class="hm-mission"></div><p class="hm-band-meta"><a href="./game.html">找不同、夜巡收服年代殘影 →</a></p>`;
  import('../game/invites.js').then(m => m.mountMission(game.querySelector('.hm-mission'))).then(a => { if (!a) game.querySelector('.hm-mission').innerHTML = '<a class="pill gold" href="./game.html">開始玩 →</a>'; }).catch(() => { });
  box.querySelector('.hm-band-sub').innerHTML = `<p class="hm-eyebrow">每天一題・每週新影片</p><h3>不錯過下一集</h3>
    <p>車站系列、AI 今昔影片與 MV 都先上 YouTube 和粉專。訂閱後有新片就會通知你。</p>
    <div class="hm-sub-btns"><a class="pill gold" href="${esc(CHANNEL.subscribe)}" target="_blank" rel="noopener">▶ 訂閱 YouTube</a><a class="pill" href="${esc(CHANNEL.facebook)}" target="_blank" rel="noopener">追蹤 Facebook</a></div>`;
}
