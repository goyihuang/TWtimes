// 故事導覽：讀 public/data/tours/<id>.json，一站一站飛過去。每站可指定鏡位、古地圖（淡入）、現代建物開關、時刻、
// 是否打開文化資產圖層，以及「進入 3D 場景」的連結。GSAP 負責鏡頭弧線飛行、時刻漸變與字卡轉場。
// 網址：tour=<id>&stop=<第幾站，從 0 起>。新增導覽或站點只要改資料檔（見 docs/tours.md）。
import { gsap } from 'gsap';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function loadTourIndex(base = document.baseURI) {
  const idx = await fetch(new URL('data/tours/index.json', base)).then(r => r.json());
  return Promise.all(idx.tours.map(id => fetch(new URL(`data/tours/${id}.json`, base)).then(r => r.json())));
}

/** api：全臺立體引擎；hooks：{ setHeritage(on), onChange() } */
export function mountTour(api, viewer, tours, hooks = {}) {
  const box = document.createElement('section'); box.className = 'wt'; box.hidden = true; box.setAttribute('aria-live', 'polite');
  box.innerHTML = `<div class="wt-card"><div class="wt-head"><small class="wt-tour"></small><button class="wt-x" aria-label="結束導覽">×</button></div>
    <div class="wt-body"><b class="wt-year"></b><h3 class="wt-title"></h3><p class="wt-text"></p><a class="wt-link go" hidden></a></div>
    <div class="wt-nav"><button class="wt-prev" aria-label="上一站">‹</button><ol class="wt-dots"></ol><button class="wt-play" aria-label="自動播放">▶</button><button class="wt-next" aria-label="下一站">›</button></div></div>`;
  viewer.appendChild(box);
  const $ = s => box.querySelector(s);
  let tour = null, idx = -1, playing = false, timer = 0, histTween = null, hourTween = null, run = 0;

  function dots() { $('.wt-dots').innerHTML = tour.stops.map((s, i) => `<li><button data-i="${i}" title="${esc(s.year)} ${esc(s.title)}" class="${i === idx ? 'on' : ''}"></button></li>`).join(''); }
  function setPlaying(v) { playing = v; $('.wt-play').textContent = v ? '❚❚' : '▶'; $('.wt-play').setAttribute('aria-label', v ? '暫停' : '自動播放'); clearTimeout(timer); }

  async function go(i, { instant = false } = {}) {
    if (!tour) return; i = Math.max(0, Math.min(tour.stops.length - 1, i));
    const s = tour.stops[i], my = ++run; idx = i; clearTimeout(timer);
    // 字卡轉場
    const body = $('.wt-body');
    gsap.to(body, { opacity: 0, y: 8, duration: instant ? 0 : 0.2, onComplete: () => {
      $('.wt-year').textContent = s.year || ''; $('.wt-title').textContent = s.title; $('.wt-text').textContent = s.text || '';
      const a = $('.wt-link'); a.hidden = !s.link; if (s.link) { a.href = s.link.href; a.textContent = s.link.label + ' ↗'; }
      gsap.fromTo(body, { opacity: 0, y: -8 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' });
    } });
    dots(); $('.wt-prev').disabled = i === 0; $('.wt-next').disabled = i === tour.stops.length - 1;
    hooks.onChange?.();
    // 古地圖先淡出
    histTween?.kill();
    const want = s.hist && api.historyLayers.some(l => l.id === s.hist) ? s.hist : null;
    if (api.state.hist && api.state.hist !== want) { const o = { v: api.state.histOp }; await new Promise(r => { histTween = gsap.to(o, { v: 0.02, duration: instant ? 0 : 0.5, onUpdate: () => api.setHistoryOpacity(o.v), onComplete: r, onInterrupt: r }); }); if (my !== run) return; api.setHistory(null); }
    api.setModern(s.modern !== false);
    if (s.heritage) hooks.setHeritage?.(true);
    // 日期、雲海：站點有指定就套用；這個導覽有站點用過雲海，沒指定的站就關掉
    if (s.date) api.setDate?.(s.date);
    if (s.cs != null) api.setCloudSea?.(s.cs); else if (tour.stops.some(x => x.cs != null)) api.setCloudSea?.(0);
    // 時刻跟著飛行漸變
    hourTween?.kill();
    if (s.hour != null) { const o = { h: api.state.hour }; hourTween = gsap.to(o, { h: s.hour, duration: instant ? 0 : 2.4, ease: 'sine.inOut', onUpdate: () => api.setHour(o.h) }); }
    const v = s.view, ok = await api.flyView({ ll: v.ll, d: v.d ?? 950, pt: v.pt ?? 45, hd: v.hd }, instant ? { seconds: 0.01 } : undefined);
    if (my !== run) return;
    if (want) { api.setHistory(want, 0.02); const o = { v: 0.02 }; histTween = gsap.to(o, { v: s.hop ?? 0.8, duration: 1.2, ease: 'power1.out', onUpdate: () => api.setHistoryOpacity(o.v) }); }
    hooks.onChange?.();
    if (!ok) { setPlaying(false); return; }   // 使用者中途拖曳：停在這裡
    if (playing && i < tour.stops.length - 1) timer = setTimeout(() => go(i + 1), Math.max(6000, (s.text || '').length * 130));
    else if (playing) setPlaying(false);
  }
  function start(id, i = 0, opts) {
    tour = tours.find(t => t.id === id) || tours[0]; if (!tour) return;
    $('.wt-tour').textContent = tour.title; box.hidden = false;
    gsap.fromTo(box, { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'power3.out' });
    document.body.classList.add('touring');
    go(i, opts);
  }
  function stop() { run++; setPlaying(false); api.stopFly(); tour = null; idx = -1; box.hidden = true; document.body.classList.remove('touring'); hooks.onChange?.(); }

  $('.wt-x').onclick = stop;
  $('.wt-prev').onclick = () => { setPlaying(false); go(idx - 1); };
  $('.wt-next').onclick = () => { setPlaying(false); go(idx + 1); };
  $('.wt-play').onclick = () => { if (playing) { setPlaying(false); return; } setPlaying(true); go(idx >= tour.stops.length - 1 ? 0 : idx + 1); };
  $('.wt-dots').onclick = e => { const b = e.target.closest('button[data-i]'); if (b) { setPlaying(false); go(+b.dataset.i); } };
  addEventListener('keydown', e => {
    if (!tour || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) return;
    if (e.key === 'ArrowRight' && !api.state.walk) { setPlaying(false); go(idx + 1); } else if (e.key === 'ArrowLeft' && !api.state.walk) { setPlaying(false); go(idx - 1); } else if (e.key === 'Escape') stop();
  });
  api.renderer.domElement.addEventListener('pointerdown', () => { if (playing) setPlaying(false); });

  const q = new URLSearchParams(location.search);
  if (q.get('tour')) setTimeout(() => start(q.get('tour'), Number(q.get('stop')) || 0, { instant: q.has('d') }), 300);
  return {
    start, stop, go, get active() { return !!tour; }, tours,
    url(u) { if (tour) { u.searchParams.set('tour', tour.id); u.searchParams.set('stop', idx); } else { u.searchParams.delete('tour'); u.searchParams.delete('stop'); } },
  };
}
