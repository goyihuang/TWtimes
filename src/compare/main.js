// 今昔對照：任一景點、任兩個年代，滑動對照／並排全圖／全部年代，並可一鍵進入對應年代與鏡位的 3D 場景。
// 資料：public/data/compare.json（說明 docs/compare.md）。舊網址 taipei.html?left=&right=&angle= 轉到這裡。
import { threeURL, imagePath, hasReal, realPath } from './links.js';
import { eraTexts } from './eras.js';
import { mountSiteNav, recentScene } from '../shared/site-nav.js';
import { mountZukanTabs, markSeen } from '../shared/zukan.js';
import { siteForScene, streetHref } from '../sites/index.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const q = new URLSearchParams(location.search);
const { scenes } = await (await fetch('data/compare.json')).json();
// 沒指定景點時，開最近在 3D 看過的那一處
let scene = scenes.find(s => s.id === q.get('scene')) || scenes.find(s => s.place === q.get('place')) || scenes.find(s => s.id === recentScene()) || scenes[0];
let texts = {}, left, right, angle, mode = ['pair', 'all'].includes(q.get('mode')) ? q.get('mode') : 'wipe', revision = 0;
// 畫面：寫實（AI 生成、對齊 3D 鏡位）或 3D 重建。有寫實圖的景點預設寫實，?look=3d 指定 3D
let look = q.get('look') === '3d' ? '3d' : 'real';
const lookOf = (e, a) => look === 'real' && realPath(e, a) ? 'real' : '3d';
const nav = mountSiteNav({ current: 'zukan', sceneId: scene.id });
const tabs = mountZukanTabs('compare', { sceneId: scene.id });
const slider = $('split'), canvas = $('canvas'), status = $('status');

for (const s of scenes) $('scene').add(new Option(s.title, s.id));

const era = id => scene.eras.find(e => e.id === id);
const has = (e, a) => !!imagePath(scene, e, a);
// realKind：寫實那格不是 AI 圖（例：臺北第一代站房是收藏老照片），標它的來源、不掛 AI 標
const aiReal = (e, a) => lookOf(e, a) === 'real' && !e.realKind?.[a.id];
const AI_TAG = '<b class="ai-tag" title="AI 生成畫面，構圖依本站 3D 數位重建對齊；不是老照片">AI 生成</b>';
const yearOf = (e, a) => lookOf(e, a) === 'real' && e.realYear ? e.realYear : null;
const label = e => { const t = texts[e.id] || {}; return [t.year || e.year || e.id, t.short || t.name].filter(Boolean).join('　'); };

async function openScene(s, init = {}) {
  scene = s; $('scene').value = s.id; markSeen('compare', s.id); tabs?.update(s.id);
  texts = await eraTexts(s).catch(() => ({}));
  for (const side of ['left', 'right']) $(side).replaceChildren(...s.eras.map(e => new Option(label(e), e.id)));
  $('angle').replaceChildren(...s.angles.map(a => new Option(a.name, a.id)));
  left = era(init.left)?.id || s.left || s.eras[0].id;
  right = era(init.right)?.id || s.right || s.eras.at(-1).id;
  if (right === left) right = s.eras.find(e => e.id !== left)?.id || right;
  angle = s.angles.find(a => a.id === init.angle)?.id || s.angles[0].id;
  $('title').textContent = s.title; $('en').textContent = s.en || 'BEFORE · AFTER';
  document.title = s.title + '・今昔對照｜今昔街影';
  return update();
}

function setSplit(v) {
  slider.value = Math.max(0, Math.min(100, v)); canvas.style.setProperty('--split', slider.value + '%');
  slider.setAttribute('aria-valuetext', '左圖 ' + slider.value + '%，右圖 ' + (100 - slider.value) + '%');
}
setSplit(q.has('split') && Number.isFinite(+q.get('split')) ? +q.get('split') : 50);

function saveLink() {
  const u = new URL(location.href);
  u.search = new URLSearchParams({ scene: scene.id, left, right, angle, mode, split: slider.value, ...(hasReal(scene) && look === '3d' ? { look } : {}) });
  history.replaceState(null, '', u);
}

// 兩邊都有影像的鏡位才能選；目前鏡位缺圖就換到第一個可用的
function fixAngle() {
  const L = era(left), R = era(right), opts = $('angle').options;
  scene.angles.forEach((a, i) => { opts[i].disabled = mode === 'all' ? !scene.eras.some(e => has(e, a)) : !(has(L, a) && has(R, a)); });
  const cur = scene.angles.find(a => a.id === angle);
  if (!cur || opts[scene.angles.indexOf(cur)].disabled) angle = (scene.angles.find((a, i) => !opts[i].disabled) || scene.angles[0]).id;
  $('angle').value = angle;
}

function info(side, e, a) {
  const t = texts[e.id] || {}, box = $(side + 'Info');
  const small = document.createElement('small'), h = document.createElement('h2'), p = document.createElement('p');
  const kind = lookOf(e, a) === 'real' ? e.realKind?.[a.id] || `AI 生成寫實圖${e.realYear ? `（${e.realYear} 年樣貌）` : ''}` : e.kind?.[a.id] || (a.render === false ? '情境重建圖' : '3D 場景畫面');
  small.textContent = (side === 'left' ? '左圖' : '右圖') + '　／　' + (t.year || e.year || '') + ' · ' + kind + ' · ' + a.name;
  h.textContent = t.name || label(e); p.textContent = t.story || '';
  const go = document.createElement('a'); go.href = threeURL(scene, e, a); go.textContent = '進入這一年代的 3D 場景（同鏡位）↗';
  const nodes = [small, h, p, go];
  if (lookOf(e, a) === 'real' && scene.realCredit) { const c = document.createElement('p'); c.className = 'ai-credit'; c.textContent = scene.realCredit; nodes.splice(3, 0, c); }
  if (t.source?.url) { const s = document.createElement('a'); s.href = t.source.url; s.textContent = (t.source.label || '查看史料') + ' ↗'; s.target = '_blank'; s.rel = 'noreferrer'; nodes.push(s); }
  if (t.evidence?.length) {
    const d = document.createElement('details'), sm = document.createElement('summary'); sm.textContent = '重建依據';
    const ul = document.createElement('ul');
    for (const [what, grade, src] of t.evidence) { const li = document.createElement('li'); li.innerHTML = '<b></b> <span></span>'; li.firstChild.textContent = grade; li.firstChild.className = 'g' + grade; li.lastChild.textContent = what + '：' + src; ul.append(li); }
    d.append(sm, ul); nodes.push(d);
  }
  box.replaceChildren(...nodes);
}

function show(side, id) {
  const e = era(id), a = scene.angles.find(x => x.id === angle), t = texts[id] || {};
  $(side + 'Tag').innerHTML = esc((yearOf(e, a) || t.year || e.year || '') + '　' + (t.short || t.name || '')) + (aiReal(e, a) ? AI_TAG : lookOf(e, a) === 'real' ? '' : look === 'real' && hasReal(scene) ? '<b class="d3-tag" title="這個年代的寫實圖還沒做，先用 3D 重建">3D</b>' : '');
  $(side + 'Go').href = threeURL(scene, e, a);
  info(side, e, a);
  const img = $(side + 'Img'); img.alt = (t.name || '') + '，' + a.name;
  img.src = imagePath(scene, e, a, look);
  return img.decode().then(() => { if (side === 'left' && img.naturalWidth) canvas.style.setProperty('--ar', img.naturalWidth + '/' + img.naturalHeight); });
}

function grid() {
  const a = scene.angles.find(x => x.id === angle), g = $('grid');
  g.replaceChildren(...scene.eras.filter(e => has(e, a)).map(e => {
    const t = texts[e.id] || {}, f = document.createElement('figure'), img = new Image(), cap = document.createElement('figcaption'), go = document.createElement('a');
    img.src = imagePath(scene, e, a, look); img.alt = (t.name || '') + '，' + a.name; img.loading = 'lazy';
    cap.innerHTML = esc((yearOf(e, a) || t.year || e.year || '') + '　' + (t.short || t.name || '')) + (aiReal(e, a) ? AI_TAG : '');
    go.className = 'go3d'; go.href = threeURL(scene, e, a); go.textContent = '3D ↗';
    f.append(img, cap, go); return f;
  }));
}

async function update() {
  const ticket = ++revision;
  $('left').value = left; $('right').value = right; fixAngle();
  for (const m of ['wipe', 'pair', 'all']) $(m).setAttribute('aria-pressed', String(mode === m));
  $('looks').hidden = !hasReal(scene);
  for (const k of ['real', '3d']) $('look-' + k).setAttribute('aria-pressed', String(look === k));
  canvas.classList.toggle('pair', mode === 'pair'); canvas.hidden = mode === 'all'; $('grid').hidden = mode !== 'all';
  document.querySelector('.captions').hidden = mode === 'all';
  for (const id of ['left', 'right', 'swap']) $(id).disabled = mode === 'all';
  const a = scene.angles.find(x => x.id === angle);
  $('back').href = threeURL(scene, era(right), a);
  // 頁首「3D 街景」也到同一個年代與鏡位；年代記篩出這個景點的故事
  nav?.update(scene.id); const n3 = $('navScene'); if (n3) n3.href = $('back').getAttribute('href');
  $('toChron').href = './chronicle.html#sc=' + encodeURIComponent(scene.chronicle || scene.id);
  // 同一個地點的全臺街景（主角建物與 3D 場景同一個模型，src/sites/）
  { const site = siteForScene(scene.place), st = $('toStreet'); if (st) { st.hidden = !site; if (site) st.href = streetHref(site); } }
  $('hint').textContent = (mode === 'all' ? '這個取景的所有年代，依年代排列。' : mode === 'pair' ? '兩張全圖依序呈現。' : '左右拖曳，或用方向鍵移動分隔線。')
    + (a.render === false ? (scene.note || '館藏照片與情境圖的拍攝位置、比例各異。') : hasReal(scene) && look === 'real' ? '寫實圖是 AI 生成，已對齊 3D 同一個鏡位；標「3D」的年代寫實圖還沒做好。可切回「3D 重建」看考證版。' : '3D 畫面是同一個鏡位，點「在 3D 看這一年」可接著自己轉動鏡頭。');
  saveLink();
  if (mode === 'all') { grid(); status.hidden = true; return; }
  status.textContent = '載入影像中…'; status.hidden = false;
  try { await Promise.all([show('left', left), show('right', right)]); if (ticket === revision) status.hidden = true; }
  catch {
    if (ticket !== revision) return;
    status.textContent = '這一格影像還沒拍好或載入失敗，'; const b = document.createElement('button'); b.textContent = '重新載入'; b.onclick = update; status.append(b);
  }
}

$('scene').onchange = () => openScene(scenes.find(s => s.id === $('scene').value));
$('left').onchange = e => { const v = e.target.value; if (v === right) right = left; left = v; update(); };
$('right').onchange = e => { const v = e.target.value; if (v === left) left = right; right = v; update(); };
$('swap').onclick = () => { [left, right] = [right, left]; update(); };
for (const m of ['wipe', 'pair', 'all']) $(m).onclick = () => { mode = m; update(); };
for (const k of ['real', '3d']) $('look-' + k).onclick = () => { look = k; update(); };
$('angle').onchange = e => { angle = e.target.value; update(); };
slider.oninput = () => setSplit(slider.value); slider.onchange = saveLink;
const drag = e => { const b = canvas.getBoundingClientRect(); setSplit(Math.round(100 * (e.clientX - b.left) / b.width)); };
slider.onpointerdown = e => { e.preventDefault(); slider.focus({ preventScroll: true }); slider.setPointerCapture(e.pointerId); drag(e); };
slider.onpointermove = e => { if (slider.hasPointerCapture(e.pointerId)) drag(e); };
slider.onlostpointercapture = saveLink;
$('share').onclick = async () => { saveLink(); try { await navigator.clipboard.writeText(location.href); $('share').textContent = '已複製連結'; setTimeout(() => $('share').textContent = '複製此對照連結', 1800); } catch { prompt('複製此對照連結', location.href); } };

await openScene(scene, { left: q.get('left'), right: q.get('right'), angle: q.get('angle') });
window.compareReady = true;
