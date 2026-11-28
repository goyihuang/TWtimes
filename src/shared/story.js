// 故事模式（捲動敘事）：所有場景共用。每個年代一章，往下捲時畫面在年代之間連續過渡（同時間軸拖曳），
// 停下來就對齊到最近的一章。章節內容取自場景 API 的 eras（年代、名稱、故事、重建依據），不必另外寫。
//
// 開啟：畫面右上「故事」按鈕、網址 &story=1。關閉：× 或 Esc。
const esc = s => String(s ?? '').replace(/[&<>"']/g, k => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[k]));

export function mountStory(timeline) {
  const viewer = document.getElementById('viewer'); if (!viewer) return null;
  const actions = viewer.querySelector('.viewer-actions');
  const btn = document.createElement('button'); btn.id = 'storyBtn'; btn.className = 'story-btn'; btn.type = 'button';
  btn.title = '故事模式：往下捲，一章一個年代'; btn.setAttribute('aria-pressed', 'false'); btn.textContent = '故事';
  actions?.prepend(btn);
  const box = document.createElement('section'); box.className = 'story'; box.hidden = true; box.setAttribute('aria-label', '故事模式');
  box.innerHTML = '<button class="story-close" type="button" aria-label="關閉故事模式">×</button><div class="story-scroll" tabindex="0"></div><div class="story-hint">往下捲，走過每個年代</div>';
  viewer.append(box);
  const sc = box.querySelector('.story-scroll');
  let api = null, chapters = [], raf = 0, idle = 0, programmatic = false, userScrolling = false;

  function render() {
    sc.replaceChildren(...api.eras.map((e, i) => {
      const c = document.createElement('article'); c.className = 'story-ch'; c.dataset.i = i;
      const ev = (e.evidence || []).slice(0, 3).map(([k, conf, src]) => `<li><b class="c-${esc(conf)}">${esc(conf)}</b>${esc(k)}<small>${esc(src)}</small></li>`).join('');
      c.innerHTML = `<span class="story-n">${i + 1} / ${api.eras.length}</span><h3><em>${esc(e.year)}</em>${esc(e.name)}</h3>${e.en ? `<p class="story-en">${esc(e.en)}</p>` : ''}<p>${esc(e.story)}</p>${ev ? `<ul class="story-ev">${ev}</ul>` : ''}`;
      return c;
    }));
    chapters = [...sc.children];
  }
  // 捲動位置 → 小數年代：視窗上方 30% 的閱讀線落在哪兩章的標題之間（長章節也從標題開始讀）
  const LINE = 0.3, HEAD = 30;
  function posFromScroll() {
    const mid = sc.scrollTop + sc.clientHeight * LINE, cs = chapters.map(c => c.offsetTop + HEAD);
    if (mid <= cs[0]) return 0;
    for (let i = 0; i < cs.length - 1; i++) if (mid <= cs[i + 1]) return i + (mid - cs[i]) / (cs[i + 1] - cs[i]);
    return cs.length - 1;
  }
  function scrollTo(i, smooth = true) {
    const c = chapters[i]; if (!c) return;
    programmatic = true; sc.scrollTo({ top: c.offsetTop + HEAD - sc.clientHeight * LINE, behavior: smooth ? 'smooth' : 'auto' });
    clearTimeout(idle); idle = setTimeout(() => { programmatic = false; }, smooth ? 900 : 50);
  }
  sc.addEventListener('scroll', () => {
    if (programmatic || !api) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      userScrolling = true;
      const p = posFromScroll(); timeline.preview(p);
      chapters.forEach((c, i) => c.classList.toggle('on', Math.round(p) === i));
      // 停下來：畫面播完到最近的一章，文字也對齊那一章
      clearTimeout(idle); idle = setTimeout(() => { const t = Math.round(posFromScroll()); timeline.commit(t); userScrolling = false; scrollTo(t); }, 260);
    });
  }, { passive: true });

  function open(on = true) {
    if (!api || api.eras.length < 2) on = false;
    box.hidden = !on; btn.setAttribute('aria-pressed', String(on)); document.body.classList.toggle('story-open', on);
    if (on) { render(); const i = api.state?.era ?? 0; chapters.forEach((c, j) => c.classList.toggle('on', j === i)); requestAnimationFrame(() => scrollTo(i, false)); sc.focus({ preventScroll: true }); }
  }
  btn.onclick = () => open(box.hidden);
  box.querySelector('.story-close').onclick = () => open(false);
  addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) open(false); });

  return {
    bind(a) { api = a; btn.hidden = !(a.eras?.length > 1); if (!box.hidden) open(true); if (new URLSearchParams(location.search).get('story') === '1' && !this.started) { this.started = true; open(true); } },
    // 時間軸或按鍵換了年代：故事跟著捲到那一章
    setEra(i) { if (box.hidden || userScrolling || !chapters.length || Math.abs(posFromScroll() - i) < 0.05) return; chapters.forEach((c, j) => c.classList.toggle('on', j === i)); scrollTo(i); },
    open,
  };
}
