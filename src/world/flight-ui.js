// 空拍模式的畫面：儀表、按鍵與觸控、拍照存分享圖、空拍打卡章。
// 飛行計算在 flight.js；引擎介面 api.flight（main.js）。網址 ?fly=plane|drone 直接起飛，&px=1 開像素風。
import { AIRFRAMES, VIEWS, bearingOf, bearingTo, relAngle, framedLandmarks } from './flight.js';
import { loadPlaces } from '../shared/places.js';
import { award, loadStamps, sealFlash } from '../shared/stamps.js';
import { makeShareCard, deliverCard } from '../shared/share-card.js';
import { creditsOf } from '../shared/credits.js';
import './flight.css';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DIRS = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];
const dirName = b => DIRS[Math.round(b / 45) % 8];
const fmtDist = m => m >= 1000 ? (m / 1000).toFixed(m >= 10000 ? 0 : 1) + ' km' : Math.round(m) + ' m';
export const STAMP_PREFIX = 'air-';

/** 載入可打卡的地標：今昔景點＋101 處全臺街景（有座標者） */
export async function loadLandmarks(base = document.baseURI) {
  const [reg, places] = await Promise.all([
    fetch(new URL('data/scene-registry.json', base)).then(r => r.json()).then(d => d.scenes).catch(() => []),
    loadPlaces(base).then(d => d.places).catch(() => []),
  ]);
  const seen = new Set(), out = [];
  for (const s of [...reg, ...places]) {
    if (!Number.isFinite(s.lat) || !Number.isFinite(s.lng) || seen.has(s.id)) continue;
    seen.add(s.id); out.push({ id: s.id, name: s.name, city: s.city || '', lat: s.lat, lng: s.lng });
  }
  return out;
}

export function mountFlightUI(api, { viewer = document.getElementById('stage')?.parentElement, canvas = document.getElementById('stage') } = {}) {
  if (!api?.flight || !viewer) return null;
  // 街景（src/shared/scene-flight.js）每次換場景會換掉 api.flight，所以一律從 api 取
  const FF = () => api.flight;
  const F = new Proxy({}, { get: (_, k) => FF()[k], set: (_, k, v) => { FF()[k] = v; return true; } });
  const street = !!F.street;
  let lms = [], got = loadStamps();
  // 街景只打卡這一處（F.landmarks()）；島嶼全景載入全部地標
  if (street) lms = F.landmarks(); else loadLandmarks().then(L => { lms = L.map(m => { const [x, z] = F.toWorld(m.lng, m.lat); return { ...m, x, z }; }); renderBook(); });

  // ── 入口：畫面右下「環繞／步行」旁加「飛行」──
  const modes = document.querySelector('.view-modes');
  const entry = document.createElement('button'); entry.id = 'flyBtn'; entry.type = 'button'; entry.title = street ? '開空拍機或小飛機在這一區上空飛，隨時拍照（F）' : '開小飛機或空拍機飛越全臺，飛到地標拍照打卡（F）';
  entry.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 13l8-2 4-8h2l-2 8 6 1 2-2h2l-1 4 1 4h-2l-2-2-6 1 2 8h-2l-4-8-8-2z" fill="currentColor"/></svg>飛行';
  modes?.append(entry);

  const hud = document.createElement('div'); hud.className = 'fl-hud'; hud.hidden = true; hud.innerHTML = `
    <div class="fl-top"><div class="fl-compass" aria-hidden="true"><div class="fl-tape" id="flTape"></div><i></i></div><b id="flHead" class="fl-num"></b></div>
    <div class="fl-left fl-box"><div><small>速度</small><b id="flSpd" class="fl-num"></b><small>km/h</small></div><div><small>離地</small><b id="flAgl" class="fl-num"></b><small>m</small></div><div><small>海拔</small><b id="flAlt" class="fl-num"></b><small>m</small></div></div>
    <div class="fl-right fl-box"><div class="fl-next"><small>下一站</small><b id="flNext">載入地標…</b><span id="flNextD"></span><i id="flArrow" class="fl-arrow" aria-hidden="true">▲</i></div>
      <details class="fl-book"><summary>飛行章 <b id="flCount">0</b></summary><div id="flBook" class="fl-bookgrid"></div></details></div>
    <div class="fl-reticle" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <div class="fl-bar">
      <div class="fl-seg" role="group" aria-label="機體">${Object.entries(AIRFRAMES).map(([k, a]) => `<button data-kind="${k}">${a.label}</button>`).join('')}</div>
      <button id="flView" title="切換視角（V）">視角</button>
      <button id="flAuto" aria-pressed="false" title="自動駕駛（T）：飛機保持高度直飛、空拍機緩慢環繞">自動</button>
      <button id="flPx" aria-pressed="false" title="像素風畫面（X）">像素風</button>
      <button id="flShot" class="fl-shot" title="拍照（空白鍵或 Enter）：存成分享圖，畫面中有地標就蓋飛行章">拍照</button>
      <button id="flExit" title="結束飛行（Esc）">結束</button>
    </div>
    <p class="fl-hint" id="flHint"></p>
    <div class="fl-stick" id="flStick" aria-hidden="true"><i></i></div>
    <button class="fl-boost" id="flBoost" aria-label="按住加速">加速</button>
    <div class="fl-lift" id="flLift"><button data-l="1" aria-label="上升">升</button><button data-l="-1" aria-label="下降">降</button></div>
    <div class="fl-flash" id="flFlash"></div>
    <p class="fl-toast" id="flToast" role="status" aria-live="polite"></p>`;
  viewer.append(hud);
  const $ = id => hud.querySelector('#' + id);
  // 羅盤刻度：每度 2px，-180–540° 鋪一條，依機頭方位平移
  { let h = ''; for (let d = -180; d <= 540; d += 15) { const n = ((d % 360) + 360) % 360, m = n % 45 === 0; h += `<span class="${m ? 'm' : ''}" style="left:${d * 2}px">${m ? `<b>${DIRS[n / 45]}</b>` : ''}</span>`; } $('flTape').innerHTML = h; }

  const HINT = {
    plane: '滑鼠指哪飛哪（往上爬升、往下俯衝、左右轉彎）・按住滑鼠或 Shift 加速、Ctrl 減速・方向鍵／WASD 也能飛・空白鍵拍照・V 視角・T 自動駕駛',
    drone: 'W S 前後、A D 左右、← → 轉向、R F 升降・拖曳轉向與鏡頭俯仰・Shift 加速・空白鍵拍照・V 視角・T 自動環繞',
  };
  const coarse = matchMedia('(pointer: coarse)').matches;
  const TOUCH_HINT = { plane: '左下搖桿操控方向・右下按住加速・拍照鈕存分享圖', drone: '左下搖桿前後左右・右半邊拖曳轉向與俯仰・升降鈕・拍照鈕存分享圖' };

  // ── 進出 ──
  let toastT = 0, lastCard = null;
  function toast(msg, ms = 3200, save = false) {
    const t = $('flToast'); t.textContent = msg;
    if (save) { const b = document.createElement('button'); b.textContent = '下載分享圖'; b.onclick = () => lastCard && deliverCard(lastCard.card, { filename: `飛行-${lastCard.here}.jpg`, title: `飛行・${lastCard.here}`, url: lastCard.url }); t.append(' ', b); }
    t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms);
  }
  function sync() {
    const k = F.pilot?.kind;
    hud.querySelectorAll('[data-kind]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kind === k)));
    $('flView').textContent = '視角：' + (VIEWS[k]?.find(([v]) => v === F.view)?.[1] || '');
    $('flAuto').setAttribute('aria-pressed', String(!!F.input.auto));
    $('flPx').setAttribute('aria-pressed', String(F.pixel));
    $('flHint').textContent = k ? (coarse ? TOUCH_HINT : HINT)[k] : '';
    $('flLift').hidden = k !== 'drone';
    $('flPx').hidden = !F.setPixel;
  }
  function start(kind = street ? 'drone' : 'plane') {
    if (street) { lms = F.landmarks(); renderBook(); }
    F.enter(kind); Object.assign(F.input, { x: 0, y: 0, turn: 0, lift: 0, throttle: 0, look: 0, auto: false });
    hud.hidden = false; document.body.classList.add('flying'); entry.classList.add('on');
    document.getElementById('orbitBtn')?.classList.remove('on'); document.getElementById('walkBtn')?.classList.remove('on');
    sync(); toast(street ? `${AIRFRAMES[kind].label}起飛！隨時按「拍照」，讓${lms[0]?.name || '這裡'}在畫面中間就能蓋飛行章` : `${AIRFRAMES[kind].label}起飛！飛到地標附近，讓它在畫面中間按「拍照」就能蓋飛行章`);
  }
  function stop() {
    if (!F.on) return; F.exit(); hud.hidden = true; document.body.classList.remove('flying'); entry.classList.remove('on');
    document.getElementById('orbitBtn')?.classList.add('on'); keys.clear();
  }
  entry.onclick = () => F.on ? stop() : start(F.pilot?.kind || (street ? 'drone' : 'plane'));
  hud.querySelectorAll('[data-kind]').forEach(b => { b.onclick = () => { if (F.pilot?.kind !== b.dataset.kind) start(b.dataset.kind); }; });
  $('flView').onclick = cycleView;
  $('flAuto').onclick = () => { F.input.auto = !F.input.auto; sync(); };
  $('flPx').onclick = () => { F.setPixel(!F.pixel); sync(); };
  $('flExit').onclick = stop;
  $('flShot').onclick = shoot;
  function cycleView() { const L = VIEWS[F.pilot?.kind] || []; const i = L.findIndex(([v]) => v === F.view); F.setView(L[(i + 1) % L.length]?.[0]); sync(); }
  // 其他模式（環繞、步行）按下去就先結束飛行
  ['orbitBtn', 'walkBtn'].forEach(id => document.getElementById(id)?.addEventListener('click', () => { if (F.on) stop(); }, true));

  // ── 鍵盤 ──
  const keys = new Set();
  addEventListener('keydown', e => {
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.ctrlKey && e.key !== 'Control' || e.metaKey) return;
    const k = e.key.toLowerCase();
    if (!F.on) { if (k === 'f' && !e.repeat && (street || document.body.classList.contains('world-platform'))) start(); return; }
    if (k === 'escape') { stop(); return; }
    if (k === ' ' || k === 'enter') { e.preventDefault(); if (!e.repeat) shoot(); return; }
    if (k === 'v' && !e.repeat) { cycleView(); return; }
    if (k === 't' && !e.repeat) { F.input.auto = !F.input.auto; sync(); return; }
    if (k === 'x' && !e.repeat) { F.setPixel?.(!F.pixel); sync(); return; }
    keys.add(k); if (k.startsWith('arrow')) e.preventDefault();
    if (/^[wasdrfqe]$|^arrow/.test(k) && F.input.auto) { F.input.auto = false; sync(); }
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());

  // ── 滑鼠：飛機指哪飛哪、按住加速；空拍機拖曳轉向與俯仰 ──
  let mouse = null, held = false, drag = null;
  canvas.addEventListener('pointermove', e => {
    if (!F.on) return;
    const r = canvas.getBoundingClientRect();
    if (e.pointerType === 'mouse') mouse = { x: (e.clientX - r.left) / r.width * 2 - 1, y: (e.clientY - r.top) / r.height * 2 - 1 };
    if (drag && e.pointerId === drag.id) { drag.dx += e.clientX - drag.x; drag.dy += e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; }
    if (stick && e.pointerId === stick.id) moveStick(e);
  });
  canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') mouse = null; });
  canvas.addEventListener('pointerdown', e => {
    if (!F.on) return;
    const r = canvas.getBoundingClientRect();
    if (e.pointerType !== 'mouse' && e.clientX - r.left < r.width / 2 && !stick) { startStick(e); return; }
    canvas.setPointerCapture?.(e.pointerId);
    if (F.pilot.kind === 'plane' && e.pointerType === 'mouse') { held = true; if (F.input.auto) { F.input.auto = false; sync(); } }
    else drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
  });
  const up = e => { held = false; if (drag?.id === e.pointerId) drag = null; if (stick?.id === e.pointerId) endStick(); };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('contextmenu', e => { if (F.on) e.preventDefault(); });

  // ── 觸控：左下虛擬搖桿、加速鈕、升降鈕 ──
  let stick = null; const stickEl = $('flStick');
  function startStick(e) { stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; canvas.setPointerCapture?.(e.pointerId); stickEl.classList.add('on'); stickEl.style.left = e.clientX - viewer.getBoundingClientRect().left + 'px'; stickEl.style.top = e.clientY - viewer.getBoundingClientRect().top + 'px'; if (F.input.auto) { F.input.auto = false; sync(); } }
  function moveStick(e) { stick.dx = clamp((e.clientX - stick.x) / 55, -1, 1); stick.dy = clamp((e.clientY - stick.y) / 55, -1, 1); stickEl.firstElementChild.style.transform = `translate(${stick.dx * 30}px,${stick.dy * 30}px)`; }
  function endStick() { stick = null; stickEl.classList.remove('on'); stickEl.firstElementChild.style.transform = ''; }
  let boostHeld = false, liftHeld = 0;
  const hold = (el, on, off) => { el.addEventListener('pointerdown', e => { e.preventDefault(); on(e); }); ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => el.addEventListener(t, off)); };
  hold($('flBoost'), () => { boostHeld = true; }, () => { boostHeld = false; });
  hud.querySelectorAll('#flLift button').forEach(b => hold(b, () => { liftHeld = +b.dataset.l; }, () => { liftHeld = 0; }));

  // ── 每幀：把按鍵與滑鼠變成 input，更新儀表 ──
  const K = (...ks) => ks.some(k => keys.has(k)) ? 1 : 0;
  let last = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    if (!F.on) return;
    const I = F.input, p = F.pilot, drone = p.kind === 'drone';
    const throttle = (K('shift') || held || boostHeld ? 1 : 0) - K('control');
    let x, y, turn = 0, lift = 0;
    if (drone) {
      x = K('d') - K('a'); y = K('w', 'arrowup') - K('s', 'arrowdown');
      turn = K('arrowright', 'e') - K('arrowleft', 'q'); lift = K('r', 'pageup') - K('f', 'pagedown') + liftHeld;
      if (stick) { x += stick.dx; y -= stick.dy; }
      if (drag) { turn += clamp(drag.dx / 6, -2.5, 2.5); I.look = (I.look || 0) - drag.dy * 0.004; drag.dx = 0; drag.dy = 0; }
    } else {
      x = K('d', 'arrowright') - K('a', 'arrowleft'); y = K('w', 'arrowup') - K('s', 'arrowdown');
      if (mouse && !x && !y) {
        const dz = v => Math.abs(v) < 0.08 ? 0 : (v - Math.sign(v) * 0.08) / 0.92;
        x = dz(mouse.x) * 1.4; y = -dz(mouse.y) * 1.6;
      }
      if (stick) { x += stick.dx; y -= stick.dy; }
    }
    Object.assign(I, { x: clamp(x, -1, 1), y: clamp(y, -1, 1), turn: clamp(turn, -1, 1), lift: clamp(lift, -1, 1), throttle });
    if (t - last > 120) { last = t; gauges(); }
  }
  requestAnimationFrame(frame);

  function nearest(p, filter = () => true) {
    let best = null, bd = Infinity;
    for (const m of lms) { if (!filter(m)) continue; const d = Math.hypot(m.x - p.pos.x, m.z - p.pos.z); if (d < bd) { bd = d; best = m; } }
    return best && { m: best, d: bd };
  }
  function gauges() {
    const p = F.pilot, head = bearingOf(p.yaw);
    $('flSpd').textContent = Math.round(p.speed * 3.6);
    $('flAgl').textContent = Math.round(p.agl());
    $('flAlt').textContent = Math.round(p.pos.y / (api.state.exaggeration || 1));
    $('flHead').textContent = `${Math.round(head)}° ${dirName(head)}`;
    $('flTape').style.transform = `translateX(${-head * 2}px)`;
    const n = nearest(p, m => !got[STAMP_PREFIX + m.id]) || nearest(p);
    if (n) {
      const rel = relAngle(bearingTo(p.pos.x, p.pos.z, n.m.x, n.m.z), head);
      $('flNext').textContent = n.m.name; $('flNextD').textContent = `${fmtDist(n.d)}・${Math.abs(rel) < 15 ? '正前方' : rel > 0 ? `右前 ${Math.round(rel)}°` : `左前 ${Math.round(-rel)}°`}`;
      $('flArrow').style.transform = `rotate(${rel}deg)`;
    }
  }
  function renderBook() {
    got = loadStamps();
    const mine = lms.filter(m => got[STAMP_PREFIX + m.id]);
    $('flCount').textContent = `${mine.length}／${lms.length}`;
    $('flBook').innerHTML = mine.length ? mine.map(m => `<span class="fl-seal" title="${esc(new Date(got[STAMP_PREFIX + m.id].t).toLocaleDateString('zh-TW'))}"><b>${esc(m.name[0])}</b>${esc(m.name)}</span>`).join('') : '<p>還沒有飛行章。飛到任何景點附近，讓它在畫面中間拍一張。</p>';
  }

  // ── 拍照：分享圖＋打卡 ──
  async function shoot() {
    if (!F.on) return;
    const p = F.pilot, f = $('flFlash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
    const cam = api.camera; cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const maxD = clamp(p.agl() * 4 + 600, 800, 9000);
    const hits = framedLandmarks(lms.map(m => ({ ...m, y: api.heightAt(m.x, m.z) + 15 })), cam, { maxD });
    const fresh = [];
    for (const m of hits) if (award(STAMP_PREFIX + m.id, m.name)) { fresh.push(m); sealFlash(viewer, { seal: m.name[0], name: '飛行・' + m.name }); }
    renderBook();
    const [lng, lat] = F.toLngLat(p.pos.x, p.pos.z);
    const near = hits[0] || nearest(p)?.m, here = hits[0]?.name || (near && Math.hypot(near.x - p.pos.x, near.z - p.pos.z) < 5000 ? `${near.name}附近` : '臺灣上空');
    const url = api.shareURL ? api.shareURL() : location.href;
    const card = makeShareCard(api.snapshot(), { place: here, year: '飛行', era: `${AIRFRAMES[p.kind].label}・離地 ${Math.round(p.agl())} m・${lat.toFixed(4)}°N ${lng.toFixed(4)}°E${hits.length > 1 ? '・畫面裡還有 ' + hits.slice(1, 4).map(h => h.name).join('、') : ''}`, credits: creditsOf(api), url });
    try { window.saveScenePhoto?.(card, `飛行・${here}`); } catch { }
    lastCard = { card, here, url };
    toast(fresh.length ? `蓋到飛行章：${fresh.map(m => m.name).join('、')}！照片已存進「我的攝影」` : hits.length ? `拍到 ${hits[0].name}（這枚章已經有了），照片已存進「我的攝影」` : '照片已存進「我的攝影」。讓地標在畫面中間、靠近一點就能蓋章', 5000, true);
  }

  // 網址 ?fly=plane|drone 直接起飛；&px=1 像素風
  const q = new URLSearchParams(location.search);
  if (AIRFRAMES[q.get('fly')]) setTimeout(() => { start(q.get('fly')); if (q.get('px') === '1' && F.setPixel) { F.setPixel(true); sync(); } }, 300);
  return { start, stop, shoot, get landmarks() { return lms; } };
}
