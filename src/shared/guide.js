// 全站統一的「引導」形式（2026-12-06 使用者：提示出現在左下、按鈕在右上，提示消失後還是不知道去哪找 → 引導要統一）
//   coach(target, { title, body, actions })：提示卡貼在「要引導去的那個按鈕」旁邊，有小箭頭指著它；
//     收起時（按 ×、按動作、時間到）提示卡縮成一顆金色光點，飛進目標按鈕，按鈕亮一圈 → 之後知道去哪裡找。
//   flyInto(from, target)：只要光點飛進按鈕（例：蓋了章飛進印章／今天按鈕）。
//   pulse(target)：按鈕亮一圈。
// 新的引導（遊戲邀請、新功能提示、蓋章）都用這三個，不要再各自做浮卡。樣式 guide.css。
import './guide.css';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** 目標按鈕亮一圈（可重複呼叫） */
export function pulse(target) {
  if (!target) return;
  target.classList.remove('gd-pulse'); void target.offsetWidth; target.classList.add('gd-pulse');
  setTimeout(() => target.classList.remove('gd-pulse'), 1400);
}

/** 光點從 from（元素或 DOMRect）飛進 target，到了按鈕亮一圈；回傳 Promise */
export function flyInto(from, target, { label = '' } = {}) {
  if (!target) return Promise.resolve();
  const a = from instanceof Element ? from.getBoundingClientRect() : from, b = target.getBoundingClientRect();
  if (calm() || !a) { pulse(target); return Promise.resolve(); }
  const dot = document.createElement('i'); dot.className = 'gd-dot'; if (label) dot.dataset.label = label;
  const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
  dot.style.left = x0 + 'px'; dot.style.top = y0 + 'px';
  document.body.append(dot);
  // 微微往上拋的弧線
  const mid = { x: (x0 + x1) / 2, y: Math.min(y0, y1) - Math.max(40, Math.abs(x1 - x0) * 0.18) };
  const anim = dot.animate([
    { transform: 'translate(-50%,-50%) scale(1.6)', opacity: 1, left: x0 + 'px', top: y0 + 'px' },
    { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, left: mid.x + 'px', top: mid.y + 'px', offset: 0.55 },
    { transform: 'translate(-50%,-50%) scale(.35)', opacity: .9, left: x1 + 'px', top: y1 + 'px' },
  ], { duration: 820, easing: 'cubic-bezier(.5,0,.2,1)' });
  return anim.finished.catch(() => { }).then(() => { dot.remove(); pulse(target); });
}

/**
 * 提示卡貼在 target 旁（下方優先，放不下就上方），箭頭指著 target。
 * actions：[{ label, primary, onClick }]；auto：幾毫秒後自己收起（滑鼠停在卡上不收）。
 * 回傳 { close() }；收起時飛進 target（給 into 就飛進 into：例如場景裡的泡泡收起後飛進「今天」）。
 */
export function coach(target, { title = '', body = '', actions = [], auto = 15000, seal = '', into = null } = {}) {
  if (!target || !target.isConnected) return null;
  document.querySelector('.gd-coach')?.remove();
  const card = document.createElement('div'); card.className = 'gd-coach'; card.setAttribute('role', 'note'); card.setAttribute('aria-label', title);
  card.innerHTML = `<i class="gd-arrow" aria-hidden="true"></i>${seal ? `<span class="gd-seal" aria-hidden="true">${esc(seal)}</span>` : ''}<div class="gd-body"><b>${esc(title)}</b>${body}
    <p class="gd-acts">${actions.map((x, i) => `<button type="button" data-i="${i}" class="${x.primary ? 'primary' : ''}">${esc(x.label)}</button>`).join('')}</p></div>
    <button type="button" class="gd-x" aria-label="關閉提示">×</button>`;
  document.body.append(card);
  const place = () => {
    const r = target.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight;
    const below = r.bottom + 12 + h < innerHeight;
    const left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w * 0.75));
    card.style.left = left + 'px'; card.style.top = (below ? r.bottom + 12 : r.top - 12 - h) + 'px';
    card.classList.toggle('above', !below);
    card.style.setProperty('--ax', Math.max(14, Math.min(w - 14, r.left + r.width / 2 - left)) + 'px');
  };
  place(); addEventListener('resize', place); addEventListener('scroll', place, { passive: true });
  pulse(target);
  let closed = false, timer = 0;
  const close = () => {
    if (closed) return; closed = true; clearTimeout(timer);
    removeEventListener('resize', place); removeEventListener('scroll', place);
    const rect = card.getBoundingClientRect(); card.classList.add('out');
    setTimeout(() => card.remove(), 220);
    const to = typeof into === 'function' ? into() : into;
    return flyInto(rect, to && to.isConnected ? to : target);
  };
  card.querySelector('.gd-x').onclick = close;
  for (const b of card.querySelectorAll('.gd-acts button')) b.onclick = () => { const a = actions[+b.dataset.i]; a?.onClick?.(); close(); };
  const arm = () => { clearTimeout(timer); if (auto) timer = setTimeout(close, auto); };
  card.addEventListener('pointerenter', () => clearTimeout(timer)); card.addEventListener('pointerleave', arm); arm();
  return { el: card, close };
}
