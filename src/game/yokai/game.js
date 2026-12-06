// 夜巡伏魔（時光走讀的開放街區捉妖模式）：遊戲主迴圈、操作、畫面上的按鈕與視窗。
// 說明 docs/game.md「夜巡伏魔」。地圖 data/taipei-city.osm.json，地點故事 data/chronicle.json、data/buildings.json。
import { buildWorld, polyLen, polyAt } from './world.js';
import { placeSpirits, validateYokai, blocked, onRoad, nearestFree, rng, hurt, heal, stats, perkChoices, canCapture, openChest, loadSave, writeSave, catchSpirit, caughtCount, levelOf, xpFor } from './logic.js';
import { TILE, drawTile, roadLabels, drawMinimap, drawHero, drawSpirit, drawFolk, drawCar, drawBike, drawItem, drawChest, drawGate, drawTalisman, drawWisp, bubble, FONT, INK } from './render.js';
import { goHref, goLabel } from '../../chronicle/links.js';
import { award } from '../../shared/stamps.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, k => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[k]));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export async function startYokai(host, { onExit, at = null } = {}) {
  host.innerHTML = '<p class="yk-load">夜巡準備中：載入臺北府城街道……</p>';
  const [D, osm, bj, cj] = await Promise.all(['data/game/yokai-taipei.json', 'data/taipei-city.osm.json', 'data/buildings.json', 'data/chronicle.json'].map(u => fetch(u).then(r => r.json())));
  const B = Object.fromEntries(bj.buildings.map(b => [b.id, b])), S = Object.fromEntries(cj.stories.map(s => [s.id, s]));
  const err = validateYokai(D, { buildings: B, stories: S }); if (err.length) console.warn('[夜巡伏魔] 資料有問題：', err);
  const world = buildWorld(osm, D.map.clip), { proj, grid } = world;
  const save = loadSave();
  const spirits = placeSpirits(D, { proj, grid, buildings: B, stories: S }).map(g => ({ ...g, hp: D.kinds[g.kind].hp, stun: 0, cd: 1 + Math.random() * 2, wt: [g.x, g.y], caught: !!save.caught[g.id], seen: false, suck: 0, said: 0 }));
  const spawn = nearestFree(grid, ...proj.fromLL(...D.map.spawn), { road: true }) || [proj.W / 2, proj.H / 2];
  const r = rng(77);
  const freeSpot = (road = true) => { for (let i = 0; i < 400; i++) { const x = 20 + r() * (proj.W - 40), y = 20 + r() * (proj.H - 40); if (road ? onRoad(grid, x, y) : !blocked(grid, x, y)) return [x, y]; } return spawn; };
  const items = Array.from({ length: D.items.count }, (_, i) => { const [x, y] = freeSpot(); return { x, y, kind: D.items.kinds[i % D.items.kinds.length], wait: 0 }; });
  const chests = D.chests.map(c => { const b = B[c.building], p = proj.fromLL(b.lat, b.lng), q = nearestFree(grid, p[0] + 10, p[1] + 8, { road: true }) || p; return { ...c, x: q[0], y: q[1], name: b.name }; });
  const bikes = Array.from({ length: D.bikes }, () => { const [x, y] = freeSpot(); return { x, y }; });
  const folks = Array.from({ length: D.folks.count }, (_, i) => { const [x, y] = freeSpot(); return { x, y, kind: D.folks.kinds[i % D.folks.kinds.length], wt: [x, y], wait: r() * 3, talk: 0, cool: r() * 4, line: '', moving: false }; });
  const carColors = ['#f2d14b', '#e8836b', '#7fb3d5', '#a5d28a', '#f6f1e6', '#e8a3c0'];
  const roadsByLen = world.carRoads.map(rd => ({ rd, len: polyLen(rd.pts) })).filter(o => o.len > 60);
  const cars = Array.from({ length: D.cars }, (_, i) => { const o = roadsByLen[Math.floor(r() * roadsByLen.length)]; return { road: o.rd.pts, len: o.len, d: r() * o.len, dir: r() < .5 ? 1 : -1, v: 7 + r() * 4, color: carColors[i % carColors.length], taxi: i % 3 === 0, x: 0, y: 0, ang: 0 }; });
  const wall = D.map.wall1884, wallPts = wall.line.map(([a, b]) => proj.fromLL(a, b)), gates = wall.gates.map(g => ({ name: g.name, p: proj.fromLL(...g.ll) }));
  const labels = roadLabels(world);
  const landmarkNames = Object.values(B).filter(b => b.lat && spirits.some(g => g.building === b.id)).map(b => ({ name: b.name.split('（')[0].split('・')[0], p: proj.fromLL(b.lat, b.lng) }));

  // ── 畫面 ──
  const touch = matchMedia('(pointer:coarse)').matches;
  host.innerHTML = `<div class="yk ${touch ? 'touch' : ''}">
  <canvas class="yk-cv"></canvas>
  <div class="yk-hud">
    <button class="yk-exit" aria-label="離開夜巡">←</button>
    <div class="yk-hearts" aria-label="血量"></div>
    <div class="yk-info"><b class="yk-count"></b><span class="yk-lv"></span><i class="yk-xp"><i></i></i></div>
    <button class="yk-menu" aria-label="選單">☰</button>
  </div>
  <div class="yk-radar" aria-hidden="true"><i class="yk-arrow">➤</i><span></span></div>
  <div class="yk-compass" hidden><i></i></div>
  <div class="yk-weapon" role="button" tabindex="0" title="換法器（Tab）"></div>
  <div class="yk-pad"><b></b></div>
  <div class="yk-btns">
    <button class="yk-b yk-fire" data-act="fire">符</button>
    <button class="yk-b yk-suck" data-act="suck">收</button>
    <button class="yk-b yk-past" data-act="past">昔</button>
    <button class="yk-b yk-ride" data-act="ride">騎</button>
    <button class="yk-b yk-map" data-act="map">圖</button>
  </div>
  <p class="yk-toast" role="status" aria-live="polite"></p>
  <div class="yk-modal" hidden><div class="yk-card"></div></div>
  </div>`;
  const $ = s => host.querySelector(s);
  const cv = $('.yk-cv'), c = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, ppm = 4, k = 1;
  const tiles = new Map();
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2); W = host.clientWidth; H = host.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    const np = clamp(Math.round(Math.min(W, H) / 170 * 4) / 4, 2.75, 4.5);
    if (np !== ppm) tiles.clear(); ppm = np; k = Math.max(.8, ppm / 4);
  }
  resize(); addEventListener('resize', resize);
  const toastEl = $('.yk-toast');
  const toast = t => { toastEl.textContent = t; toastEl.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => toastEl.classList.remove('on'), 2600); };

  // ── 狀態 ──
  let st = stats(save, D);
  const P = { x: save.pos?.[0] ?? spawn[0], y: save.pos?.[1] ?? spawn[1], face: [0, 1], hp: st.maxHp, inv: 0, ride: null, moving: false };
  if (blocked(grid, P.x, P.y)) [P.x, P.y] = spawn;
  // 從別的頁面直接來（#yokai&at=鬼的 id 或建物 id）：出現在那隻鬼附近
  const target = at && spirits.find(g => g.id === at || g.building === at);
  if (target) { const q = nearestFree(grid, target.home[0], target.home[1] + 28, { road: true }) || target.home; P.x = q[0]; P.y = q[1]; }
  const shots = [], wisps = [], pops = [];
  let T = 0, cd = 0, coinT = 0, compassE = st.compassMax, pastOn = false, paused = false, running = true, saveT = 0, lastSay = 0, suckTarget = null, suckHint = 0;
  const cam = { x: P.x, y: P.y };
  const input = { keys: new Set(), fire: false, suck: false, past: false, joy: null };
  const refresh = () => { st = stats(save, D); P.hp = Math.min(P.hp, st.maxHp); hud(); };

  // ── 操作：鍵盤 ──
  const keyMap = { KeyJ: 'fire', Space: 'fire', KeyK: 'suck', KeyQ: 'past' };
  const onKey = e => {
    if (!running) return;
    const down = e.type === 'keydown';
    if (keyMap[e.code]) { input[keyMap[e.code]] = down; e.preventDefault(); }
    else if (/^(Arrow|Key[WASD])/.test(e.code)) { down ? input.keys.add(e.code) : input.keys.delete(e.code); e.preventDefault(); }
    if (!down) return;
    if (e.code === 'KeyE') act('ride');
    if (e.code === 'KeyM') act('map');
    if (e.code === 'Tab') { e.preventDefault(); cycleWeapon(); }
    if (e.code === 'Escape') paused ? closeModal() : act('menu');
  };
  addEventListener('keydown', onKey); addEventListener('keyup', onKey);
  // 滑鼠：左鍵射符、右鍵收妖
  cv.addEventListener('mousedown', e => { if (e.button === 0) input.fire = true; if (e.button === 2) input.suck = true; });
  addEventListener('mouseup', e => { if (e.button === 0) input.fire = false; if (e.button === 2) input.suck = false; });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  // 觸控：左半邊是搖桿
  const pad = $('.yk-pad'), knob = pad.querySelector('b');
  cv.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' || e.clientX > W * .55) return;
    input.joy = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 };
    pad.style.left = e.clientX - 50 + 'px'; pad.style.top = e.clientY - 50 + 'px'; pad.classList.add('on'); knob.style.transform = '';
  });
  addEventListener('pointermove', e => {
    const j = input.joy; if (!j || e.pointerId !== j.id) return;
    let dx = e.clientX - j.x0, dy = e.clientY - j.y0; const l = Math.hypot(dx, dy); if (l > 40) { dx *= 40 / l; dy *= 40 / l; }
    j.dx = dx / 40; j.dy = dy / 40; knob.style.transform = `translate(${dx}px,${dy}px)`;
  });
  const endJoy = e => { if (input.joy && e.pointerId === input.joy.id) { input.joy = null; pad.classList.remove('on'); } };
  addEventListener('pointerup', endJoy); addEventListener('pointercancel', endJoy);
  for (const b of host.querySelectorAll('.yk-b')) {
    const a = b.dataset.act;
    if (['fire', 'suck', 'past'].includes(a)) {
      b.addEventListener('pointerdown', e => { e.preventDefault(); input[a] = true; b.classList.add('on'); });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => { input[a] = false; b.classList.remove('on'); });
      b.addEventListener('contextmenu', e => e.preventDefault());
    } else b.onclick = () => act(a);
  }
  $('.yk-exit').onclick = () => exit();
  $('.yk-menu').onclick = () => act('menu');
  $('.yk-weapon').onclick = cycleWeapon;

  function cycleWeapon() {
    const own = D.weapons.filter(w => !w.passive && save.weapons.includes(w.id));
    if (own.length < 2) { toast('打開地標旁的紅寶箱，可以拿到新法器。'); return; }
    const i = own.findIndex(w => w.id === save.weapon); save.weapon = own[(i + 1) % own.length].id; writeSave(save); refresh();
    toast('換成「' + own[(i + 1) % own.length].name + '」');
  }
  function act(a) {
    if (paused && a !== 'menu') return;
    if (a === 'ride') {
      if (P.ride) { P.ride.x = P.x; P.ride.y = P.y; bikes.push(P.ride); P.ride = null; toast('下車。'); return; }
      const b = bikes.find(b => dist(b, P) < 4); if (!b) { toast('附近沒有公共單車。地圖上黃色的腳踏車可以騎（E）。'); return; }
      bikes.splice(bikes.indexOf(b), 1); P.ride = b; toast('騎上單車，速度變快！再按一次下車。');
    }
    if (a === 'map') openMap();
    if (a === 'menu') paused ? closeModal() : openMenu();
  }

  // ── 視窗 ──
  const modal = $('.yk-modal'), card = $('.yk-card');
  function openModal(html, bind) { paused = true; input.fire = input.suck = input.past = false; input.keys.clear(); card.innerHTML = html; modal.hidden = false; bind?.(card); card.querySelector('button')?.focus(); }
  const queue = [];
  function closeModal() { modal.hidden = true; paused = false; if (queue.length) queue.shift()(); }
  function enqueue(fn) { queue.push(fn); if (!paused) queue.shift()(); }
  const next = closeModal;

  function intro() {
    openModal(`<img class="yk-face" src="${esc(D.hero.portrait)}" alt="" width="84" height="84">
    <h2>${esc(D.name)}</h2><p class="yk-sub">${esc(D.hero.name)}・${esc(D.hero.title)}（虛構角色）</p>
    <p>${esc(D.hero.intro)}</p>
    <div class="yk-kinds">${Object.values(D.kinds).map(x => `<div><i style="background:${x.color}"></i><b>${esc(x.name)}</b><small>${esc(x.say)}</small></div>`).join('')}</div>
    <p>全區藏了 <b>${spirits.length}</b> 隻鬼，收服 <b>${D.goal}</b> 隻就過關。被打一次扣半滴血，路邊的小吃可以補血；升級能挑永久能力，地標旁的紅寶箱有法器。</p>
    <p class="yk-sub">有 16 隻「地點鬼」守著城門、車站、總督府……收服後會拿到那個地方的年代故事，可以直接跳進 3D 場景看那一年。有些只在舊年代看得到：按住「昔」（Q）用時光羅盤找找。</p>
    ${touch ? '' : `<dl class="yk-keys"><dt>WASD／方向鍵</dt><dd>走路</dd><dt>J／空白鍵／滑鼠左鍵</dt><dd>射符（自動瞄準）</dd><dt>長按 K／滑鼠右鍵</dt><dd>收妖器</dd><dt>按住 Q</dt><dd>時光羅盤（看 1884 年的城）</dd><dt>E</dt><dd>騎／下單車</dd><dt>Tab</dt><dd>換法器</dd><dt>M</dt><dd>地圖</dd></dl>`}
    <button class="yk-go">開始夜巡</button>`, el => el.querySelector('.yk-go').onclick = next);
  }

  function spiritCard(g) {
    const s = g.story && S[g.story], b = g.building && B[g.building], kind = D.kinds[g.kind];
    const links = [];
    const ctx = { placeName: k2 => D.placeNames[k2] || k2, epochTitle: k2 => D.epochNames[k2] || k2, eraName: go => go.era === 'today' ? '今天' : /^\d+$/.test(go.era) ? go.era + ' 年' : '' };
    if (s?.go) for (const go of s.go) { if (go.tour || (go.place && !D.placeNames[go.place]) || (go.epochs && !D.epochNames[go.epochs])) continue; const h = goHref(go); if (h && links.length < 2) links.push({ href: h, label: goLabel(go, ctx) }); }
    if (b?.versions) for (const v of b.versions) if (v.street && links.length < 3 && !links.some(l => l.href === v.street)) links.push({ href: v.street, label: `進入 3D・${b.name.split('（')[0]}（${v.label}，${v.year}）` });
    const src = [...(s?.sources || []), ...(b?.sources || [])].map(x => x.label).filter(Boolean).slice(0, 3);
    return `<div class="yk-tie"><span class="yk-seal">妖</span><div><small>${esc(kind.name)}・守著 ${esc(b?.name || s?.place?.name || '')}</small><h2>${esc(g.name)}</h2></div></div>
    <p class="yk-say">「${esc(g.say)}」<small>（虛構台詞）</small></p>
    ${s ? `<h3>${esc(s.yearLabel || s.year)}・${esc(s.title)}</h3><p>${esc(s.text)}</p>` : ''}
    ${b && (!s || b.summary.length < 60) ? `<p>${esc(b.summary)}${b.grade ? ` <span class="yk-conf" title="可信度：A 有史料、B 推估、C 示意">${esc(b.grade)}</span>` : ''}</p>` : ''}
    ${src.length ? `<p class="yk-src">出處：${src.map(esc).join('；')}</p>` : ''}
    <p class="yk-src">鬼怪和台詞是虛構的；地點故事出自今昔街影的年代記與建物圖鑑。</p>
    <div class="yk-links">${links.map(l => `<a class="yk-link" href="${esc(l.href)}">${esc(l.label)}</a>`).join('')}</div>`;
  }
  function showCaught(g) {
    enqueue(() => openModal(spiritCard(g) + '<button class="yk-go">收進妖怪帖，繼續夜巡</button>', el => {
      el.querySelector('.yk-go').onclick = next;
      for (const a of el.querySelectorAll('.yk-link')) a.onclick = () => { savePos(); };
    }));
  }
  function showPerks() {
    const lv = levelOf(save.xp), list = perkChoices(save, D, lv);
    if (!list.length) return;
    enqueue(() => openModal(`<h2>升到 ${lv} 級！</h2><p class="yk-sub">挑一個永久能力</p>${list.map(p => `<button class="yk-opt" data-id="${esc(p.id)}"><b>${esc(p.name)}</b><small>${esc(p.say)}（${(save.perks[p.id] || 0) + 1}／${p.max}）</small></button>`).join('')}`, el => {
      for (const b of el.querySelectorAll('.yk-opt')) b.onclick = () => { save.perks[b.dataset.id] = (save.perks[b.dataset.id] || 0) + 1; writeSave(save); refresh(); if (b.dataset.id === 'heart') P.hp += 2; next(); };
    }));
  }
  function openMenu() {
    const n = caughtCount(save);
    openModal(`<h2>妖怪帖 ${n}／${spirits.length}</h2><p class="yk-sub">過關要 ${D.goal} 隻。紅框是地點鬼，點一下看它的年代故事。</p>
    <div class="yk-book">${spirits.map(g => g.caught ? `<button class="yk-cell on ${g.landmark ? 'lm' : ''}" data-id="${esc(g.id)}" style="--c:${D.kinds[g.kind].color}"><i></i><small>${esc(g.name)}</small></button>` : `<div class="yk-cell ${g.landmark ? 'lm' : ''}"><i>？</i><small>${g.landmark ? esc((B[g.building]?.name || S[g.story]?.place?.name || '').split('（')[0]) + '附近' : '街上某處'}</small></div>`).join('')}</div>
    <p class="yk-sub">等級 ${levelOf(save.xp)}・法器：${D.weapons.filter(w => save.weapons.includes(w.id)).map(w => esc(w.name)).join('、')}</p>
    <button class="yk-go">繼續夜巡</button><button class="yk-ghost" data-x="exit">回時光走讀</button>`, el => {
      el.querySelector('.yk-go').onclick = next; el.querySelector('[data-x=exit]').onclick = () => { closeModal(); exit(); };
      for (const b of el.querySelectorAll('.yk-cell.lm.on')) b.onclick = () => { const g = spirits.find(x => x.id === b.dataset.id); card.innerHTML = spiritCard(g) + '<button class="yk-go">回妖怪帖</button>'; card.querySelector('.yk-go').onclick = () => { closeModal(); openMenu(); }; };
    });
  }
  let mini = null;
  function openMap() {
    const sc = .2; mini ||= drawMinimap(world, sc);
    openModal(`<h2>臺北府城一帶</h2><canvas class="yk-mini"></canvas><p class="yk-sub">● 妳　■ 還沒開的寶箱　◆ 看過但還沒收的鬼。街道：© OpenStreetMap 貢獻者（ODbL）</p><button class="yk-go">回到街上</button>`, el => {
      const m = el.querySelector('.yk-mini'); m.width = mini.width; m.height = mini.height; const x = m.getContext('2d'); x.drawImage(mini, 0, 0);
      x.strokeStyle = 'rgba(120,90,60,.8)'; x.lineWidth = 2; x.setLineDash([4, 3]); x.beginPath(); wallPts.forEach(([a, b], i) => i ? x.lineTo(a * sc, b * sc) : x.moveTo(a * sc, b * sc)); x.stroke(); x.setLineDash([]);
      x.font = `11px ${FONT}`; x.textAlign = 'center';
      for (const l of landmarkNames) { x.fillStyle = INK; x.fillText(l.name, l.p[0] * sc, l.p[1] * sc - 6); }
      for (const ch of chests) if (!save.chests[ch.id]) { x.fillStyle = '#c23a2b'; x.fillRect(ch.x * sc - 3, ch.y * sc - 3, 6, 6); }
      for (const g of spirits) if (g.seen && !g.caught) { x.fillStyle = D.kinds[g.kind].color; x.beginPath(); x.moveTo(g.x * sc, g.y * sc - 4); x.lineTo(g.x * sc + 4, g.y * sc); x.lineTo(g.x * sc, g.y * sc + 4); x.lineTo(g.x * sc - 4, g.y * sc); x.fill(); x.strokeStyle = INK; x.lineWidth = .8; x.stroke(); }
      x.fillStyle = '#2b3350'; x.beginPath(); x.arc(P.x * sc, P.y * sc, 5, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 2; x.stroke();
      el.querySelector('.yk-go').onclick = next;
    });
  }
  function faint() {
    openModal(`<h2>小臺累倒了……</h2><p>在北門前醒來。收服的鬼、等級和法器都還在。</p><button class="yk-go">再出發</button>`, el => el.querySelector('.yk-go').onclick = () => {
      P.x = spawn[0]; P.y = spawn[1]; P.hp = st.maxHp; P.inv = 2; wisps.length = 0;
      for (const g of spirits) { g.x = g.home[0]; g.y = g.home[1]; g.stun = 0; g.hp = D.kinds[g.kind].hp; }
      next();
    });
  }
  function cleared() {
    award('g-yokai-50', 'taipei');
    enqueue(() => openModal(`<span class="yk-seal big">伏</span><h2>夜巡完成！</h2><p>收服 ${caughtCount(save)} 隻鬼，臺北府城今晚安靜了。印章帖多了一枚「伏」。</p><p class="yk-sub">還沒收齊的可以繼續找，全部 ${spirits.length} 隻。</p><button class="yk-go">繼續夜巡</button>`, el => el.querySelector('.yk-go').onclick = next));
  }
  function reward(ch) {
    const k2 = openChest(save, ch); if (!k2) return; writeSave(save);
    const w = D.weapons.find(x => x.id === k2);
    const text = k2 === 'heart' ? ['多一格血！', '血格上限永久 +1。'] : k2 === 'gourd' ? ['師父的大葫蘆', '收妖更快、範圍更大。'] : k2 === 'compass' ? ['銅框時光羅盤', '看舊年代的時間變長。'] : [`法器：${w.name}`, w.say + (w.passive ? '' : '　按 Tab 或點左下角的法器可以切換。')];
    refresh(); if (k2 === 'heart') P.hp += 2;
    enqueue(() => openModal(`<span class="yk-seal big">寶</span><h2>${esc(text[0])}</h2><p>${esc(text[1])}</p><p class="yk-sub">寶箱在 ${esc(ch.name)} 旁邊。</p><button class="yk-go">好</button>`, el => el.querySelector('.yk-go').onclick = next));
  }

  // ── 規則 ──
  function damage() {
    if (P.inv > 0 || paused) return;
    P.hp = hurt(P.hp); P.inv = 1.2; shake = .25; hud();
    if (P.hp <= 0) { faint(); }
  }
  let shake = 0;
  function tryMove(o, dx, dy, solid) {
    const R = .9, free = (x, y) => !solid || !(blocked(grid, x - R, y) || blocked(grid, x + R, y) || blocked(grid, x, y - R * .6) || blocked(grid, x, y + R * .4));
    const nx = clamp(o.x + dx, 2, proj.W - 2), ny = clamp(o.y + dy, 2, proj.H - 2);
    if (free(nx, o.y)) o.x = nx; if (free(o.x, ny)) o.y = ny;
  }
  const visible = g => !g.caught && (!g.past || pastOn) && dist(g, P) < st.sight;

  function update(dt) {
    T += dt; if (shake > 0) shake -= dt;
    // 時光羅盤
    pastOn = input.past && compassE > 0;
    compassE = pastOn ? Math.max(0, compassE - dt) : Math.min(st.compassMax, compassE + dt * .45);
    if (input.past && compassE <= 0 && !lastSay) { toast('羅盤沒力了，放開一下讓它充能。'); lastSay = 1; } if (!input.past) lastSay = 0;
    // 走路
    let mx = 0, my = 0;
    for (const c2 of input.keys) { if (/Left|KeyA/.test(c2)) mx--; if (/Right|KeyD/.test(c2)) mx++; if (/Up|KeyW/.test(c2)) my--; if (/Down|KeyS/.test(c2)) my++; }
    if (input.joy) { mx = input.joy.dx; my = input.joy.dy; }
    const ml = Math.hypot(mx, my); P.moving = ml > .15;
    if (P.moving) {
      if (ml > 1) { mx /= ml; my /= ml; }
      const sp = st.speed * (P.ride ? 1.8 : 1) * (input.suck ? .45 : 1);
      tryMove(P, mx * sp * dt, my * sp * dt, true); P.face = [mx / Math.max(ml, 1e-3), my / Math.max(ml, 1e-3)];
    }
    if (P.inv > 0) P.inv -= dt;
    // 射符
    cd -= dt;
    if (input.fire && cd <= 0) {
      let best = null, bd = 75;
      for (const g of spirits) if (visible(g) && !(g.stun > 0)) { const d = dist(g, P); if (d < bd) { bd = d; best = g; } }
      const ang = best ? Math.atan2(best.y - 6 - P.y, best.x - P.x) : Math.atan2(P.face[1], P.face[0]);
      for (let i = 0; i < st.shots; i++) {
        const off = st.shots === 1 ? 0 : (i - (st.shots - 1) / 2) * (st.shots === 2 ? .1 : st.spread);
        shots.push({ x: P.x, y: P.y - 4, a: ang + off, life: 1.3, hit: new Set() });
      }
      cd = st.cd;
    }
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i]; s.x += Math.cos(s.a) * 62 * dt; s.y += Math.sin(s.a) * 62 * dt; s.life -= dt;
      let dead = s.life <= 0 || blocked(grid, s.x, s.y + 4);
      for (const g of spirits) {
        if (dead || g.caught || s.hit.has(g) || (g.past && !pastOn) || Math.hypot(g.x - s.x, g.y - 6 - s.y) > 3.2) continue;
        hitSpirit(g, st.dmg); s.hit.add(g); if (!st.pierce) dead = true;
      }
      if (dead) shots.splice(i, 1);
    }
    // 銅錢劍
    if (st.coins && (coinT -= dt) <= 0) { coinT = .5; for (const g of spirits) if (visible(g) && dist(g, P) < 7) hitSpirit(g, 1); }
    // 收妖
    suckTarget = null;
    if (input.suck) {
      let best = null, bd = st.suckRange;
      for (const g of spirits) if (visible(g) && canCapture(g)) { const d = dist(g, P); if (d < bd) { bd = d; best = g; } }
      if (best) {
        suckTarget = best; best.suck += dt / st.suckTime;
        best.x += (P.x - best.x) * dt * 2.2; best.y += (P.y - best.y) * dt * 2.2;
        if (best.suck >= 1) capture(best);
      } else if (T > suckHint) {
        suckHint = T + 3;
        const near = spirits.find(g => visible(g) && dist(g, P) < st.suckRange + 8);
        toast(near ? `「${near.name}」還太有精神，先用符把它打暈（頭上冒星星）再收。` : '附近沒有可以收的鬼。靠近一點再長按。');
      }
    }
    for (const g of spirits) if (g !== suckTarget && g.suck > 0) g.suck = Math.max(0, g.suck - dt * 2);
    // 鬼怪
    for (const g of spirits) {
      if (g.caught) continue;
      const d = dist(g, P); if (d > 300) continue;
      const kd = D.kinds[g.kind], act2 = !g.past || pastOn;
      if (visible(g) && !g.seen) { g.seen = true; g.said = 3; }
      if (g.said > 0) g.said -= dt;
      if (g.stun > 0) { g.stun -= dt; if (g.stun <= 0) { g.hp = kd.hp; } continue; }
      if (g === suckTarget) continue;
      let tx = null, ty = null, sp = kd.speed;
      const alert = act2 && d < (kd.aggro + st.sight * .25) && d < st.sight + 20;
      if (g.kind === 'fierce' && alert) { tx = P.x; ty = P.y; if (d < 1.8) { damage(); const a = Math.atan2(g.y - P.y, g.x - P.x); g.x += Math.cos(a) * 8; g.y += Math.sin(a) * 8; } }
      else if (g.kind === 'sly' && alert) {
        const a = Math.atan2(g.y - P.y, g.x - P.x);
        if (d < 24) { tx = g.x + Math.cos(a) * 20; ty = g.y + Math.sin(a) * 20; }
        else if (d > 42) { tx = P.x; ty = P.y; sp *= .7; }
        else { tx = g.x + Math.cos(a + 1.4) * 10; ty = g.y + Math.sin(a + 1.4) * 10; sp *= .5; }
        if ((g.cd -= dt) <= 0 && d < 50) { g.cd = 1.8 + Math.random(); const b = Math.atan2(P.y - 6 - (g.y - 8), P.x - g.x); wisps.push({ x: g.x, y: g.y - 8, vx: Math.cos(b) * 15, vy: Math.sin(b) * 15, life: 3.6 }); }
      } else {
        if (Math.hypot(g.wt[0] - g.x, g.wt[1] - g.y) < 1.5 || Math.random() < dt * .15) g.wt = [g.home[0] + (Math.random() - .5) * 36, g.home[1] + (Math.random() - .5) * 36];
        tx = g.wt[0]; ty = g.wt[1]; sp *= g.kind === 'meek' ? .6 : .3;
      }
      if (Math.hypot(g.x - g.home[0], g.y - g.home[1]) > 110) { tx = g.home[0]; ty = g.home[1]; }
      const l = Math.hypot(tx - g.x, ty - g.y); if (l > .3) { g.x += (tx - g.x) / l * sp * dt; g.y += (ty - g.y) / l * sp * dt; }
      g.x = clamp(g.x, 4, proj.W - 4); g.y = clamp(g.y, 4, proj.H - 4);
    }
    // 鬼火
    for (let i = wisps.length - 1; i >= 0; i--) {
      const w = wisps[i]; w.x += w.vx * dt; w.y += w.vy * dt; w.life -= dt;
      if (Math.hypot(w.x - P.x, w.y - (P.y - 6)) < 2.6) { damage(); wisps.splice(i, 1); continue; }
      if (w.life <= 0) wisps.splice(i, 1);
    }
    // 補血小吃
    for (const it of items) {
      if (it.wait > 0) { it.wait -= dt; continue; }
      if (dist(it, P) < 2.8) {
        if (P.hp >= st.maxHp) { if (T > (it.told || 0)) { toast(`${it.kind.name}：血是滿的，先留著。`); it.told = T + 5; } continue; }
        P.hp = heal(P.hp, it.kind.heal, st.maxHp); it.wait = D.items.respawn; hud();
        toast(`吃了${it.kind.name}，補 ${it.kind.heal === 2 ? '一' : '半'}滴血！`); pops.push({ x: it.x, y: it.y - 10, t: 1, text: '+' + (it.kind.heal / 2) });
      }
    }
    for (const ch of chests) if (!save.chests[ch.id] && dist(ch, P) < 3.4) reward(ch);
    // 路人
    for (const f of folks) {
      const d = dist(f, P); if (d > 260) continue;
      if (f.talk > 0) f.talk -= dt; f.cool -= dt;
      if (d < 6 && f.cool <= 0) { const L = D.folks.lines[f.kind.type]; f.line = L[Math.floor(Math.random() * L.length)]; f.talk = 3.2; f.cool = 14; }
      if ((f.wait -= dt) > 0) { f.moving = false; continue; }
      const l = Math.hypot(f.wt[0] - f.x, f.wt[1] - f.y);
      if (l < 1) { f.wait = 1 + Math.random() * 4; const a = Math.random() * 7, rr = 8 + Math.random() * 20; f.wt = [f.x + Math.cos(a) * rr, f.y + Math.sin(a) * rr]; if (blocked(grid, ...f.wt)) f.wt = [f.x, f.y]; continue; }
      const sp = f.kind.type === 'animal' ? 2.6 : 1.6, ox = f.x, oy = f.y; tryMove(f, (f.wt[0] - f.x) / l * sp * dt, (f.wt[1] - f.y) / l * sp * dt, true);
      f.moving = true; if (Math.hypot(f.x - ox, f.y - oy) < 1e-4) f.wt = [f.x, f.y];
    }
    // 車子：前面有人就停
    for (const car of cars) {
      const [x, y, a] = polyAt(car.road, car.d); car.x = x; car.y = y; car.ang = car.dir > 0 ? a : a + Math.PI;
      const ahead = (P.x - x) * Math.cos(car.ang) + (P.y - y) * Math.sin(car.ang), side = Math.abs(-(P.x - x) * Math.sin(car.ang) + (P.y - y) * Math.cos(car.ang));
      if (ahead > 0 && ahead < 12 && side < 5) continue;
      car.d += car.dir * car.v * dt; if (car.d > car.len || car.d < 0) { car.dir *= -1; car.d = clamp(car.d, 0, car.len); }
    }
    for (let i = pops.length - 1; i >= 0; i--) if ((pops[i].t -= dt) <= 0) pops.splice(i, 1);
    // 鏡頭
    cam.x += (P.x - cam.x) * Math.min(1, dt * 6); cam.y += (P.y - cam.y) * Math.min(1, dt * 6);
    if ((saveT += dt) > 8) { saveT = 0; savePos(); }
  }
  function hitSpirit(g, dmg) {
    if (g.stun > 0 || g.kind === 'meek') { pops.push({ x: g.x, y: g.y - 20, t: .6, text: g.kind === 'meek' ? '♪' : '' }); return; }
    g.hp -= dmg; pops.push({ x: g.x, y: g.y - 22, t: .6, text: '-' + dmg });
    if (g.hp <= 0) { g.stun = 7; g.hp = 0; pops.push({ x: g.x, y: g.y - 28, t: 1.2, text: '暈了！快收！' }); }
  }
  function capture(g) {
    g.caught = true; g.suck = 0;
    const res = catchSpirit(save, g, D); writeSave(save);
    pops.push({ x: g.x, y: g.y - 20, t: 1.4, text: `收服！+${D.kinds[g.kind].xp + (g.landmark ? 15 : 0)}` });
    if (g.landmark) { award('g-yk-' + g.id, 'taipei'); showCaught(g); }
    else toast(`收服「${g.name}」（${D.kinds[g.kind].name}）　${caughtCount(save)}／${D.goal}`);
    if (res.levelUp) for (let i = 0; i < res.levelUp; i++) showPerks();
    if (!save.cleared && caughtCount(save) >= D.goal) { save.cleared = true; writeSave(save); cleared(); }
    hud();
  }
  function savePos() { save.pos = [Math.round(P.x), Math.round(P.y)]; writeSave(save); }

  // ── HUD ──
  function hud() {
    const max = st.maxHp, hp = P.hp;
    $('.yk-hearts').innerHTML = Array.from({ length: max / 2 }, (_, i) => `<i class="${hp >= (i + 1) * 2 ? 'full' : hp === i * 2 + 1 ? 'half' : ''}"></i>`).join('');
    $('.yk-hearts').setAttribute('aria-label', `血量 ${hp / 2}／${max / 2}`);
    const lv = levelOf(save.xp), a = xpFor(lv - 1), b = xpFor(lv);
    $('.yk-count').textContent = `收服 ${caughtCount(save)}／${D.goal}`;
    $('.yk-lv').textContent = `Lv.${lv}`;
    $('.yk-xp i').style.width = Math.round((save.xp - a) / (b - a) * 100) + '%';
    const w = D.weapons.find(x => x.id === save.weapon);
    $('.yk-weapon').innerHTML = `<b>${esc(w.name)}</b>${st.coins ? '<small>＋銅錢劍</small>' : ''}`;
  }
  hud();

  // ── 畫 ──
  function tile(tx, ty) {
    const key = tx + ',' + ty; let t = tiles.get(key);
    if (!t) { t = drawTile(world, tx, ty, ppm); tiles.set(key, t); if (tiles.size > 48) tiles.delete(tiles.keys().next().value); }
    return t;
  }
  function draw() {
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sx = shake > 0 ? (Math.random() - .5) * 6 : 0, sy = shake > 0 ? (Math.random() - .5) * 6 : 0;
    const vx0 = cam.x - W / 2 / ppm, vy0 = cam.y - H / 2 / ppm, vw = W / ppm, vh = H / ppm;
    const X = x => (x - vx0) * ppm + sx, Y = y => (y - vy0) * ppm + sy;
    c.fillStyle = '#d6cfb4'; c.fillRect(0, 0, W, H);
    for (let ty = Math.floor(vy0 / TILE); ty <= Math.floor((vy0 + vh) / TILE); ty++) for (let tx = Math.floor(vx0 / TILE); tx <= Math.floor((vx0 + vw) / TILE); tx++) {
      if (tx < 0 || ty < 0 || tx * TILE > proj.W || ty * TILE > proj.H) continue;
      c.drawImage(tile(tx, ty), Math.round(X(tx * TILE)), Math.round(Y(ty * TILE)), Math.ceil(TILE * ppm) + 1, Math.ceil(TILE * ppm) + 1);
    }
    const on = (x, y, m = 30) => x > vx0 - m && x < vx0 + vw + m && y > vy0 - m && y < vy0 + vh + m * 2;
    // 路名
    c.font = `bold ${Math.round(10 + k * 2)}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const l of labels) { if (!on(l.x, l.y, 0)) continue; c.save(); c.translate(X(l.x), Y(l.y)); c.rotate(l.ang); c.lineWidth = 3; c.strokeStyle = 'rgba(255,250,235,.9)'; c.strokeText(l.name, 0, 0); c.fillStyle = '#6b5a48'; c.fillText(l.name, 0, 0); c.restore(); }
    c.textBaseline = 'alphabetic';
    // 地標名牌（城門另外畫）
    c.font = `bold ${Math.round(12 + k * 2)}px ${FONT}`;
    for (const l of landmarkNames) {
      if (/門$/.test(l.name) || !on(...l.p)) continue;
      const x = X(l.p[0]), y = Y(l.p[1]), w = c.measureText(l.name).width + 16;
      c.fillStyle = '#c23a2b'; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.roundRect(x - w / 2, y - 14, w, 24, 6); c.fill(); c.stroke();
      c.fillStyle = '#fffdf5'; c.textAlign = 'center'; c.fillText(l.name, x, y + 3);
    }
    // 城門（今日）
    if (!pastOn) for (const g of gates) if (on(...g.p)) drawGate(c, X(g.p[0]), Y(g.p[1]), k, g.name, false);
    // 依 y 排序的東西
    const list = [];
    for (const it of items) if (it.wait <= 0 && on(it.x, it.y)) list.push([it.y, () => drawItem(c, X(it.x), Y(it.y), k, it.kind, T)]);
    for (const ch of chests) if (!save.chests[ch.id] && on(ch.x, ch.y)) list.push([ch.y, () => drawChest(c, X(ch.x), Y(ch.y), k, T)]);
    for (const b of bikes) if (on(b.x, b.y)) list.push([b.y, () => drawBike(c, X(b.x), Y(b.y), k)]);
    for (const car of cars) if (on(car.x, car.y)) list.push([car.y, () => drawCar(c, X(car.x), Y(car.y), k, car, T)]);
    for (const f of folks) if (on(f.x, f.y)) list.push([f.y, () => drawFolk(c, X(f.x), Y(f.y), k, f, f.kind, T)]);
    for (const g of spirits) {
      if (g.caught || !on(g.x, g.y)) continue;
      if (g.past) continue;          // 舊年代的鬼在羅盤畫面另外畫（泛黃）
      const d = dist(g, P), a = clamp((st.sight - d) / 10, 0, 1);
      if (a <= 0) { if (d < st.sight * 1.7 && Math.sin(T * 5 + g.x) > .6) list.push([g.y, () => { c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.arc(X(g.x) + Math.sin(T * 3) * 3, Y(g.y) - 12 * k, 2 * k, 0, 7); c.fill(); }]); continue; }
      list.push([g.y, () => drawSpirit(c, X(g.x), Y(g.y), k, g, D.kinds, T, a, g.past)]);
    }
    list.push([P.y, () => drawHero(c, X(P.x), Y(P.y), k, P, D.hero.colors, T)]);
    list.sort((a, b) => a[0] - b[0]); for (const [, f] of list) f();
    // 收妖光束
    if (suckTarget) { c.strokeStyle = 'rgba(150,220,235,.85)'; c.lineWidth = 4 * k; c.setLineDash([6, 5]); c.lineDashOffset = -T * 40; c.beginPath(); c.moveTo(X(P.x + 1.5), Y(P.y - 4)); c.lineTo(X(suckTarget.x), Y(suckTarget.y - 10)); c.stroke(); c.setLineDash([]); }
    for (const s of shots) drawTalisman(c, X(s.x), Y(s.y), s.a, k, st.pierce);
    for (const w of wisps) drawWisp(c, X(w.x), Y(w.y), k, T);
    if (st.coins) { c.fillStyle = '#d9a43b'; c.strokeStyle = INK; c.lineWidth = 1; for (let i = 0; i < 5; i++) { const a = T * 4 + i * 1.2566; const x = X(P.x + Math.cos(a) * 6), y = Y(P.y - 5 + Math.sin(a) * 4); c.beginPath(); c.arc(x, y, 3 * k, 0, 7); c.fill(); c.stroke(); c.fillStyle = INK; c.fillRect(x - k, y - k, 2 * k, 2 * k); c.fillStyle = '#d9a43b'; } }
    // 夜色：小臺身邊亮
    const px = X(P.x), py = Y(P.y - 6), R = st.sight * ppm;
    const gr = c.createRadialGradient(px, py, R * .55, px, py, Math.max(W, H));
    gr.addColorStop(0, 'rgba(20,24,60,0)'); gr.addColorStop(.3, 'rgba(20,24,60,.22)'); gr.addColorStop(1, 'rgba(15,18,45,.42)');
    c.fillStyle = gr; c.fillRect(0, 0, W, H);
    // 時光羅盤：1884 年的城牆（示意）
    if (pastOn) {
      c.fillStyle = 'rgba(160,110,50,.30)'; c.fillRect(0, 0, W, H);
      c.lineCap = 'round'; c.lineJoin = 'round';
      c.strokeStyle = 'rgba(90,140,170,.55)'; c.lineWidth = 16 * ppm; c.beginPath(); wallPts.forEach(([a, b], i) => i ? c.lineTo(X(a), Y(b)) : c.moveTo(X(a), Y(b))); c.stroke();
      c.strokeStyle = '#8d8172'; c.lineWidth = 7 * ppm; c.stroke(); c.strokeStyle = '#b3a690'; c.lineWidth = 5 * ppm; c.stroke();
      c.strokeStyle = '#6e6356'; c.lineWidth = 1.6 * ppm; c.setLineDash([2 * ppm, 2 * ppm]); c.stroke(); c.setLineDash([]);
      for (const g of gates) if (on(...g.p)) drawGate(c, X(g.p[0]), Y(g.p[1]) - 4 * k, k * 1.3, g.name, true);
      for (const g of spirits) if (g.past && !g.caught && on(g.x, g.y) && dist(g, P) < st.sight) drawSpirit(c, X(g.x), Y(g.y), k, g, D.kinds, T, clamp((st.sight - dist(g, P)) / 10, 0, 1), true);
      c.font = `bold ${Math.round(14 * Math.max(1, k))}px ${FONT}`; c.textAlign = 'center'; c.fillStyle = 'rgba(70,45,20,.9)'; c.fillText(wall.label, W / 2, H - (touch ? 200 : 40));
    }
    // 對話泡泡、數字
    for (const f of folks) if (f.talk > 0 && on(f.x, f.y)) bubble(c, X(f.x), Y(f.y) - 26 * k, f.line, k);
    for (const g of spirits) if (g.said > 0 && !g.caught && (!g.past || pastOn) && on(g.x, g.y)) bubble(c, X(g.x), Y(g.y) - 30 * k, `${g.name}：${g.say}`, k);
    c.font = `bold ${Math.round(13 * Math.max(1, k))}px ${FONT}`; c.textAlign = 'center';
    for (const p of pops) { c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,.9)'; c.strokeText(p.text, X(p.x), Y(p.y) - (1 - p.t) * 20); c.fillStyle = '#c23a2b'; c.fillText(p.text, X(p.x), Y(p.y) - (1 - p.t) * 20); }
    // 靈力羅盤（最近的鬼在哪個方向）
    let best = null, bd = st.radar;
    for (const g of spirits) if (!g.caught) { const d = dist(g, P); if (d < bd) { bd = d; best = g; } }
    const rad = $('.yk-radar');
    if (best && bd > st.sight * .8) { rad.hidden = false; rad.classList.toggle('past', !!best.past); rad.querySelector('i').style.transform = `rotate(${Math.atan2(best.y - P.y, best.x - P.x)}rad)`; rad.querySelector('span').textContent = `${Math.round(bd)} 公尺${best.past ? '・要用羅盤' : ''}`; }
    else if (best) rad.hidden = true;
    else { rad.hidden = false; rad.classList.remove('past'); rad.querySelector('span').textContent = '附近沒有鬼的氣息'; rad.querySelector('i').style.transform = 'scale(0)'; }
    const cb = $('.yk-compass'); cb.hidden = compassE >= st.compassMax && !pastOn; cb.querySelector('i').style.width = Math.round(compassE / st.compassMax * 100) + '%';
  }

  let last = performance.now(), raf = 0;
  function loop(now) {
    if (!running) return;
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!paused) update(dt);
    draw();
    raf = requestAnimationFrame(loop);
  }
  function exit() {
    if (!running) return;
    savePos(); running = false; cancelAnimationFrame(raf);
    removeEventListener('keydown', onKey); removeEventListener('keyup', onKey); removeEventListener('resize', resize);
    removeEventListener('pointerup', endJoy); removeEventListener('pointercancel', endJoy); removeEventListener('pagehide', savePos);
    host.innerHTML = ''; onExit?.();
  }
  addEventListener('pagehide', savePos);
  raf = requestAnimationFrame(loop);
  const hello = () => toast(target ? (target.caught ? `「${target.name}」已經收服了。附近還有其他鬼的氣息……` : `${target.where || ''}附近有「${target.name}」的氣息……${target.past ? '要按住「昔」才看得到。' : ''}`) : `歡迎回來！已收服 ${caughtCount(save)}／${D.goal}`);
  if (!save.seenIntro) { save.seenIntro = 1; writeSave(save); intro(); if (target) queue.push(() => { hello(); }); }
  else hello();
  // 測試用（無頭瀏覽器）：window.__yokai
  globalThis.__yokai = { P, spirits, save, world, get paused() { return paused; }, capture, damage, hitSpirit, openMenu, openMap, closeModal: next, st: () => st, pastOn: () => pastOn, exit };
  return { exit };
}
