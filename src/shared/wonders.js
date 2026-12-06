// 場景裡的小互動（不跳視窗、不刻意的遊戲）：在 3D 街景裡不經意就能發現的東西。
//   鴿群   點一下整群飛起、繞一圈再落下；漫步走近也會被驚飛
//   燈籠   點一下亮起來；入夜自動點燈；一串都點亮會蓋章
//   人力車 沿著街道來回；點一下停下來搖鈴
//   貓     睡在屋簷或牆頭；點一下跳到別處（第一次會蓋章）
//   地點章 點到特定建物（例：某年代的站房鐘樓）會蓋章
//   祭典之夜 一個地點的章蓋齊後解鎖：燈籠全亮、夜空放煙火
//
// 資料驅動：public/data/wonders.json 依地點登記（見 docs/wonders.md），新景點只要加資料。
// 沒有登記的場景也會自動在畫面中央附近放一群鴿子。
// 效能：全部是低面數模型；離鏡頭遠的不更新；手機與低階裝置數量減半；
//       系統「減少動態效果」時鴿子只短短飛起、不放煙火閃爍、燈籠不擺動。
import { makePigeon, makeLantern, makeRickshaw, makeCat, makeFirework, glowTexture } from './wonder-kit.js';
import { makeRng, subRng, dailyLuck, cleanLuck } from './seed.js';
import { award, progress, sealFlash, mountStampBook } from './stamps.js';

const reduced = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const coarse = () => !!globalThis.matchMedia?.('(pointer: coarse)').matches;
const lowEnd = () => coarse() || (navigator.hardwareConcurrency || 8) <= 4;
const NOW_YEAR = 2026;

/** 年代 → 西元年（'1930'、'1930 年代' → 1930；'當代'、'今' → 今年） */
export function eraYear(e) {
  const m = String(e?.year ?? '').match(/\d{3,4}/) || String(e?.id ?? '').match(/^\d{3,4}$/);
  return m ? +m[0] : NOW_YEAR;
}
/** 這個圖項此刻要不要出現：years [起, 迄]（含）、hours [起, 迄]（可跨午夜，例 [18, 5]） */
export function activeAt(spec, year, hour) {
  if (spec.years && (year < spec.years[0] || year > spec.years[1])) return false;
  if (spec.hours && hour != null) { const [a, b] = spec.hours; if (a <= b ? (hour < a || hour > b) : (hour < a && hour > b)) return false; }
  return true;
}
export const isNight = h => h != null && (h >= 18.25 || h < 5.25);

/** 地點資料檢查（測試與載入時用）：回傳錯誤訊息陣列 */
export function validatePlace(key, p) {
  const err = [], ids = new Set((p.stamps || []).map(s => s.id));
  const v3 = a => Array.isArray(a) && (a.length === 2 || a.length === 3) && a.every(Number.isFinite);
  for (const s of p.stamps || []) if (!s.id || !s.name) err.push(`${key}: 印章缺 id 或 name`);
  (p.items || []).forEach((it, i) => {
    const at = `${key}.items[${i}]（${it.type}）`;
    if (!TYPES[it.type]) err.push(`${at}: 不認得的類型`);
    if (it.stamp && !ids.has(it.stamp)) err.push(`${at}: 印章 ${it.stamp} 沒有登記在 stamps`);
    if (it.years && !(it.years.length === 2 && it.years[0] <= it.years[1])) err.push(`${at}: years 要是 [起, 迄]`);
    if (it.type === 'pigeons' || it.type === 'spot') if (!v3(it.at)) err.push(`${at}: 缺 at`);
    if (it.type === 'rickshaw' && !(Array.isArray(it.path) && it.path.length >= 2 && it.path.every(v3))) err.push(`${at}: path 至少兩點`);
    if (it.type === 'cat' && !(Array.isArray(it.spots) && it.spots.length && it.spots.every(v3))) err.push(`${at}: 缺 spots`);
    if (it.type === 'lanterns' && !((v3(it.from) && v3(it.to)) || (Array.isArray(it.points) && it.points.every(v3)))) err.push(`${at}: 要有 from/to 或 points`);
  });
  for (const s of p.stamps || []) if (!(p.items || []).some(it => it.stamp === s.id)) err.push(`${key}: 印章 ${s.id} 沒有任何圖項會給`);
  return err;
}

// ── 小音效（WebAudio 合成，音量很小；只在使用者點擊後才會響）──
let ac = null;
function sound(kind) {
  try {
    ac ||= new (globalThis.AudioContext || globalThis.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const t = ac.currentTime, out = ac.createGain(); out.gain.value = 0.05; out.connect(ac.destination);
    const tone = (f, t0, dur, type = 'sine', g = 1) => { const o = ac.createOscillator(), e = ac.createGain(); o.type = type; o.frequency.value = f; e.gain.setValueAtTime(0, t + t0); e.gain.linearRampToValueAtTime(g, t + t0 + 0.01); e.gain.exponentialRampToValueAtTime(0.001, t + t0 + dur); o.connect(e); e.connect(out); o.start(t + t0); o.stop(t + t0 + dur + 0.05); };
    const noise = (t0, dur, f, g = 1) => { const n = ac.sampleRate * dur | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), e = ac.createGain(); s.buffer = b; fl.type = 'bandpass'; fl.frequency.value = f; e.gain.value = g; s.connect(fl); fl.connect(e); e.connect(out); s.start(t + t0); };
    if (kind === 'bell') { tone(2350, 0, 0.5, 'triangle'); tone(2350, 0.16, 0.6, 'triangle'); }
    else if (kind === 'wings') for (let i = 0; i < 6; i++) noise(i * 0.07, 0.06, 900 + i * 60, 1.4);
    else if (kind === 'lantern') tone(660, 0, 0.25, 'sine', 0.6);
    else if (kind === 'meow') { const o = ac.createOscillator(), e = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(520, t); o.frequency.linearRampToValueAtTime(760, t + 0.12); o.frequency.linearRampToValueAtTime(430, t + 0.4); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.25, t + 0.04); e.gain.exponentialRampToValueAtTime(0.001, t + 0.45); const f = ac.createBiquadFilter(); f.frequency.value = 1400; o.connect(f); f.connect(e); e.connect(out); o.start(t); o.stop(t + 0.5); }
    else if (kind === 'stamp') { noise(0, 0.08, 300, 3); tone(180, 0, 0.12, 'sine', 0.8); }
    else if (kind === 'chime') { [523, 659, 784].forEach((f, i) => tone(f, i * 0.35, 1.4, 'sine', 0.7)); }
    else if (kind === 'boom') { noise(0, 0.5, 120, 4); }
  } catch { /* 沒有音效也沒關係 */ }
}

// ── 每一種互動 ──
// create(ctx, spec, rng) → { obj, picks: [{ world(v) → Vector3, r, tap() }], update(dt, env), show(on) }
const TYPES = {
  pigeons(ctx, s, rng) {
    const { T } = ctx, g = new T.Group(), home = ctx.ground(s.at);
    const n = Math.max(3, Math.round((s.count || 10) * (ctx.low ? 0.5 : 1))), spread = s.spread || 4;
    const birds = Array.from({ length: n }, (_, i) => {
      const b = makePigeon(T, i); g.add(b);
      const d = { b, x: 0, z: 0, yaw: rng() * Math.PI * 2, peck: rng() * 6, hop: 0, fly: null };
      place(d); return d;
    });
    function place(d) { const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * spread; d.x = home.x + Math.cos(a) * r; d.z = home.z + Math.sin(a) * r; d.b.position.set(d.x, home.y, d.z); d.b.rotation.y = d.yaw; }
    let flying = 0;
    function reground() { if (s.at.length === 3) return; home.y = ctx.ground(s.at).y; for (const d of birds) if (!d.fly) d.b.position.y = home.y; }
    function takeOff() {
      if (flying > 0) return;
      const R = reduced(), dur = R ? 2.6 : 7 + rng() * 2;
      flying = dur; sound('wings');
      for (const d of birds) {
        const nx = home.x + (rng() * 2 - 1) * spread, nz = home.z + (rng() * 2 - 1) * spread;
        d.fly = { t: -rng() * 0.35, dur: dur - 0.4, sx: d.x, sz: d.z, ex: nx, ez: nz, H: R ? 2.2 : 9 + rng() * 9, R: R ? 1.5 : 5 + rng() * 7, a0: rng() * Math.PI * 2, w: (rng() < 0.5 ? -1 : 1) * (0.9 + rng() * 0.5) };
      }
    }
    const tmp = new T.Vector3();
    return {
      obj: g, home, anchor: home, reground,
      picks: [{ world: v => v.copy(home).setY(home.y + 0.3), r: spread * 0.9, tap: takeOff, kind: 'pigeons' }],
      near: (cam) => { if (ctx.walking() && cam.distanceTo(tmp.set(home.x, home.y + 1.6, home.z)) < spread + 2.5) takeOff(); },
      update(dt, env) {
        if (env.far) return false;
        if (flying > 0) flying -= dt;
        let moving = flying > 0;
        for (const d of birds) {
          const f = d.fly;
          if (f) {
            f.t += dt; const k = Math.min(1, Math.max(0, f.t / f.dur)), s = Math.sin(Math.PI * k);
            const ang = f.a0 + f.w * f.t, r = f.R * Math.pow(s, 0.6);
            const x = f.sx + (f.ex - f.sx) * k + Math.cos(ang) * r, z = f.sz + (f.ez - f.sz) * k + Math.sin(ang) * r, y = home.y + f.H * Math.pow(s, 0.8);
            const dx = x - d.b.position.x, dz = z - d.b.position.z;
            if (dx * dx + dz * dz > 1e-6) d.b.rotation.y = Math.atan2(dx, dz);
            d.b.position.set(x, y, z);
            const flap = k > 0.92 ? 0.5 : 1;
            for (const [i, w] of d.b.userData.wings.entries()) w.rotation.z = (i ? -1 : 1) * Math.sin(f.t * 22 * flap) * 0.9;
            if (f.t >= f.dur) { d.fly = null; d.x = f.ex; d.z = f.ez; d.yaw = d.b.rotation.y; d.b.position.set(d.x, home.y, d.z); for (const w of d.b.userData.wings) w.rotation.z = 0; }
            moving = true;
          } else if (!env.still) {
            // 地上：低頭啄食、偶爾小跳轉身
            d.peck += dt;
            const p = Math.max(0, Math.sin(d.peck * 3.1)) ** 6;
            d.b.rotation.x = p * 0.5;
            if (d.peck > 5 + (d.b.id % 4)) { d.peck = 0; d.yaw += (rng() - 0.5) * 2.4; d.b.rotation.y = d.yaw; d.hop = 0.25; }
            if (d.hop > 0) { d.hop -= dt; d.b.position.y = home.y + Math.sin((0.25 - d.hop) / 0.25 * Math.PI) * 0.08; }
          }
        }
        return moving;
      },
    };
  },

  lanterns(ctx, s, rng) {
    const { T } = ctx, g = new T.Group();
    let pts = s.points ? s.points.map(p => ctx.abs(p)) : [];
    if (!pts.length) {
      const a = ctx.abs(s.from), b = ctx.abs(s.to), n = s.count || 6, sag = s.sag ?? 0.8;
      pts = Array.from({ length: n }, (_, i) => { const u = (i + 0.5) / n; return a.clone().lerp(b, u).add(new T.Vector3(0, -sag * 4 * u * (1 - u), 0)); });
      const line = new T.Line(new T.BufferGeometry().setFromPoints(Array.from({ length: 17 }, (_, i) => { const u = i / 16; return a.clone().lerp(b, u).add(new T.Vector3(0, -sag * 4 * u * (1 - u) + 0.03, 0)); })), new T.LineBasicMaterial({ color: '#3a3128' }));
      g.add(line);
    }
    const colors = s.colors || ['#c23a2b'];
    const ls = pts.map((p, i) => { const L = makeLantern(T, colors[i % colors.length]); L.position.copy(p); L.scale.setScalar(s.scale || 1); g.add(L); return { L, user: false, ph: rng() * 6 }; });
    let wasAll = false;
    const want = (l, env) => l.user || env.festival || (s.night !== false && isNight(env.hour));
    function check() { const all = ls.every(l => l.L.userData.on); if (all && !wasAll && s.stamp && ls.some(l => l.user)) ctx.stamp(s.stamp); wasAll = all; }
    return {
      obj: g, anchor: pts[pts.length >> 1],
      picks: ls.map(l => ({ world: v => v.copy(l.L.position).add({ x: 0, y: -0.3, z: 0 }), r: 0.5 * (s.scale || 1), tap() { l.user = !l.L.userData.on; l.L.userData.lit(!l.L.userData.on); sound('lantern'); check(); }, kind: 'lantern' })),
      update(dt, env) {
        for (const l of ls) { const w = want(l, env); if (w && !l.L.userData.on) l.L.userData.lit(true); else if (!w && l.L.userData.on && !l.user) l.L.userData.lit(false); }
        if (env.far || env.still) return false;
        for (const l of ls) { l.ph += dt; l.L.rotation.z = Math.sin(l.ph * 1.3) * 0.05; }
        return false;
      },
    };
  },

  rickshaw(ctx, s, rng) {
    const { T } = ctx, g = makeRickshaw(T);
    const path = s.path.map(p => ctx.ground(p));
    if (s.loop) path.push(path[0].clone());
    const seg = path.slice(1).map((p, i) => p.distanceTo(path[i])), L = seg.reduce((a, b) => a + b, 0);
    let u = rng() * L, dir = 1, pause = 0, spin = 0;
    const speed = s.speed || 2.4, P = new T.Vector3();
    function at(d) { let i = 0; while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; } const k = seg[i] ? Math.min(1, d / seg[i]) : 0; return { p: P.copy(path[i]).lerp(path[i + 1], k), a: path[i], b: path[i + 1] }; }
    function pose() { const { p, a, b } = at(u); g.position.copy(p); const f = dir > 0 ? 1 : -1; g.rotation.y = Math.atan2((b.x - a.x) * f, (b.z - a.z) * f); }
    pose();
    return {
      obj: g, anchor: g.position,
      picks: [{ world: v => v.copy(g.position).setY(g.position.y + 1), r: 1.6, tap() { pause = 1.8; sound('bell'); if (s.stamp) ctx.stamp(s.stamp); }, kind: 'rickshaw' }],
      update(dt, env) {
        if (pause > 0) { pause -= dt; return true; }
        if (env.still) return false;
        u += dir * speed * dt;
        if (u >= L) { if (s.loop) u -= L; else { u = L; dir = -1; } }
        if (u <= 0) { u = 0; dir = 1; }
        pose();
        if (env.far) return true;
        spin += speed * dt / 0.6;
        for (const w of g.userData.wheels) w.rotation.x = spin;
        g.userData.legs.forEach((l, i) => { l.rotation.x = Math.sin(spin * 1.4 + i * Math.PI) * 0.6; });
        g.userData.man.position.y = Math.abs(Math.sin(spin * 1.4)) * 0.04;
        return true;
      },
    };
  },

  cat(ctx, s, rng) {
    const { T } = ctx, g = makeCat(T, s.coat ?? Math.floor(rng() * 4));
    let spots = s.spots.map(p => ctx.abs(p)); const yaw = spots.map(() => rng() * Math.PI * 2);
    let i = Math.floor(rng() * spots.length), hop = null, ph = rng() * 6;
    g.position.copy(spots[i]); g.rotation.y = yaw[i];
    // 2D 座標的落點（屋頂、牆頭）每個年代不同：換年代後重新找高度
    const reground = () => { spots = s.spots.map(p => ctx.abs(p)); if (!hop) g.position.copy(spots[i]); };
    return {
      obj: g, anchor: g.position, reground,
      picks: [{ world: v => v.copy(g.position).setY(g.position.y + 0.3), r: 0.6, tap() {
        if (hop) return; sound('meow'); if (s.stamp) ctx.stamp(s.stamp);
        if (spots.length < 2) { hop = { t: 0, dur: 0.5, a: g.position.clone(), b: g.position.clone() }; return; }
        const j = (i + 1 + Math.floor(rng() * (spots.length - 1))) % spots.length;
        hop = { t: 0, dur: reduced() || spots[i].distanceTo(spots[j]) > 12 ? 0 : 0.8, a: spots[i].clone(), b: spots[j].clone() }; i = j;
      }, kind: 'cat' }],
      update(dt, env) {
        if (hop) {
          hop.t += dt; const k = hop.dur ? Math.min(1, hop.t / hop.dur) : 1;
          g.position.copy(hop.a).lerp(hop.b, k); g.position.y += Math.sin(Math.PI * k) * Math.max(0.4, hop.a.distanceTo(hop.b) * 0.35);
          if (hop.dur) g.rotation.y = Math.atan2(hop.b.x - hop.a.x, hop.b.z - hop.a.z) || g.rotation.y;
          if (k >= 1) { hop = null; g.rotation.y = yaw[i]; }
          return true;
        }
        if (env.far || env.still) return false;
        ph += dt; g.userData.tail.rotation.y = Math.sin(ph * 1.7) * 0.5;
        return false;
      },
    };
  },

  // 點到某棟建物的某個位置就蓋章（不加任何模型）
  spot(ctx, s) {
    const c = ctx.abs(s.at);
    return { obj: null, spot: { c, r: s.r || 3, hit() { sound(s.sound || 'chime'); ctx.ripple(c); if (s.stamp) ctx.stamp(s.stamp); if (s.say) ctx.say(s.say); } }, picks: [], update: () => false };
  },
};

/**
 * 在場景 API 上掛小互動。api 要有 scene、THREE、camera（可以是 getter）；renderer 選配。
 * opts：{ viewer（蓋章動畫的容器）, bookHost（印章帖放哪）, status(text), data（測試用，省略則載 data/wonders.json） }
 */
export async function mountWonders(api, { viewer, bookHost, status = () => {}, onHour = () => {}, data } = {}) {
  const T = api.THREE, scene = api.scene;
  if (!T || !scene || !api.camera) return null;
  const q = new URLSearchParams(location.search);
  const placeKey = api.placeKey || q.get('place') || 'home';
  const userLuck = cleanLuck(q.get('luck'));
  const luck = userLuck || dailyLuck();
  if (!data) data = await (mountWonders.cache ||= fetch('data/wonders.json').then(r => r.ok ? r.json() : {}).catch(() => ({})));
  if (api.placeKey && api.placeKey !== placeKey) return null;
  const spec = data.places?.[placeKey] || (placeKey === 'osm' && q.get('id') && data.places?.['osm:' + q.get('id')]) || null;
  const stamps = spec?.stamps || [];
  let festival = q.get('fest') === '1';
  if (!spec && placeKey === 'tw') return null;   // 全臺地景（公里尺度）不放小互動

  const root = new T.Group(); root.name = 'wonders'; root.userData.noPick = true; scene.add(root);
  const ray = new T.Raycaster(), ndc = new T.Vector2(), V = new T.Vector3(), W = new T.Vector3();
  const canvas = api.renderer?.domElement || document.querySelector('#stage canvas');
  const stage = document.getElementById('stage') || canvas?.parentElement;

  // 場景裡看得到的實心網格（地面高度與遮擋判斷用；排除自己、天空、粒子）
  function solids() {
    const out = [];
    scene.traverseVisible(o => { if (o === root || !o.isMesh || o.isInstancedMesh && !o.count) return; let p = o; while (p) { if (p === root) return; p = p.parent; } const m = o.material; if (m && (m.transparent && m.opacity < 0.5 || m.side === T.BackSide)) return; out.push(o); });
    return out;
  }
  let solidCache = null, solidEra = -1;
  const solidList = () => { const e = api.state?.era; if (!solidCache || solidEra !== e) { solidCache = solids(); solidEra = e; } return solidCache; };
  function groundY(x, z, top = 400) {
    ray.set(V.set(x, top, z), W.set(0, -1, 0)); ray.far = top + 200;
    const hit = ray.intersectObjects(solidList(), false).find(h => !h.face || h.face.normal.clone().transformDirection(h.object.matrixWorld).y > 0.3);
    return hit ? hit.point.y : 0;
  }
  const ctx = {
    T, low: lowEnd(),
    walking: () => !!api.state?.walk,
    abs: p => p.length === 3 ? new T.Vector3(p[0], p[1], p[2]) : new T.Vector3(p[0], groundY(p[0], p[1]), p[1]),
    ground: p => new T.Vector3(p[0], p.length === 3 ? p[1] : groundY(p[0], p[p.length - 1]), p[p.length - 1]),
    stamp: id => giveStamp(id),
    say: t => status(t),
    ripple: c => ripple(c),
  };

  // ── 建立圖項（每個圖項各自的種子，換掉一個不影響其他）──
  const items = [];
  const groundOK = () => solidList().length > 0;
  function build() {
    const list = (spec?.items || []).slice();
    if (!spec || spec.autoPigeons !== false) { const a = autoAnchor(); if (a) list.push({ type: 'pigeons', at: a, count: 9, spread: 3.5, hours: [5.5, 18.5], auto: true }); }
    list.forEach((s, i) => {
      try {
        const made = TYPES[s.type]?.(ctx, s, subRng(luck, placeKey + ':' + i + ':' + s.type));
        if (!made) return;
        if (made.obj) root.add(made.obj);
        items.push({ s, ...made });
      } catch (err) { console.warn('wonders', s.type, err); }
    });
  }
  // 沒有登記的場景：在畫面中央看到的地面上、往鏡頭拉近一點放鴿子
  function autoAnchor() {
    const cam = api.camera; if (!cam || placeKey === 'tw') return null;
    ray.setFromCamera(ndc.set(0, -0.25), cam); ray.far = 600;
    const hit = ray.intersectObjects(solidList(), false)[0]; if (!hit || hit.face && hit.face.normal.clone().transformDirection(hit.object.matrixWorld).y < 0.6) return null;
    const p = hit.point.clone().lerp(cam.position, 0.25);
    return [p.x, groundY(p.x, p.z, p.y + 60), p.z];
  }

  // ── 蓋章 ──
  let book = null;
  function giveStamp(id) {
    const st = stamps.find(s => s.id === id); if (!st) return;
    if (!award(id, placeKey)) return;
    sound('stamp'); sealFlash(viewer, st); book?.render();
    const p = progress(stamps);
    status(p.done ? `蓋到「${st.name}」，這裡的章蓋齊了：印章帖裡可以開啟「祭典之夜」` : `蓋到一枚章：「${st.name}」（${p.got}／${p.total}）・到時光走讀還有更多可以收集`);
  }
  if (bookHost && stamps.length) book = mountStampBook(bookHost, { list: stamps, festivalOn: () => festival, onFestival: setFestival });

  // ── 煙火（祭典之夜）──
  const fireworks = Array.from({ length: lowEnd() ? 2 : 4 }, () => makeFirework(T, lowEnd() ? 90 : 140));
  for (const f of fireworks) root.add(f.points);
  const fwRng = makeRng(luck + ':fw'), PALETTE = ['#ffcf6a', '#ff6a5a', '#9fe0ff', '#c8ff8a', '#ffa8e0', '#ffffff'];
  let nextFw = 1;
  function launch(at) {
    const f = fireworks.find(x => !x.busy); if (!f) return;
    const c = at || (spec?.festival?.at ? ctx.ground(spec.festival.at) : null); if (!c) return;
    const h = spec?.festival?.height || 70, sp = spec?.festival?.spread || 40;
    const p = at ? [c.x, c.y, c.z] : [c.x + (fwRng() * 2 - 1) * sp, c.y + h + fwRng() * 20, c.z + (fwRng() * 2 - 1) * sp * 0.5];
    f.fire(p, PALETTE[Math.floor(fwRng() * PALETTE.length)], fwRng, spec?.festival?.size || 1);
    setTimeout(() => sound('boom'), 1000);
  }
  function setFestival(on) {
    festival = on;
    if (on && api.setHour && !isNight(api.state?.hour)) { api.setHour(19.5); onHour(19.5); }
    status(on ? '祭典之夜：燈籠全亮，入夜後放煙火' : '');
  }

  // ── 點擊漣漪（點到地點章時）──
  const rippleMat = new T.SpriteMaterial({ map: glowTexture(T), color: '#ffe2a8', transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: T.AdditiveBlending });
  const rip = new T.Sprite(rippleMat); rip.visible = false; root.add(rip); let ripT = 0;
  function ripple(c) { rip.position.copy(c); rip.visible = true; ripT = 0.9; }

  // ── 點擊／觸控：螢幕距離挑最近的（手指容許範圍較大），再用場景射線排除被建物擋住的 ──
  let down = null;
  const toScreen = (v, rect) => { const p = v.clone().project(api.camera); return p.z > 1 ? null : [(p.x + 1) / 2 * rect.width, (1 - p.y) / 2 * rect.height]; };
  function candidates(x, y, touch) {
    const rect = canvas.getBoundingClientRect(), cam = api.camera, out = [];
    for (const it of items) if (it.obj?.visible !== false && it.on) for (const p of it.picks) {
      const w = p.world(new T.Vector3()), s = toScreen(w, rect); if (!s) continue;
      const dist = cam.position.distanceTo(w), rpx = p.r / (dist * Math.tan(cam.fov * Math.PI / 360)) * rect.height / 2;
      const d = Math.hypot(s[0] - x, s[1] - y), lim = Math.max(touch ? 30 : 18, rpx);
      if (d < lim) out.push({ p, d: d / lim, dist });
    }
    return out.sort((a, b) => a.d - b.d);
  }
  function onDown(e) { if (e.button > 0) return; down = { x: e.clientX, y: e.clientY, t: performance.now(), touch: e.pointerType === 'touch' }; }
  function onUp(e) {
    if (!down || !items.length) return; const d = down; down = null;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > (d.touch ? 12 : 6) || performance.now() - d.t > 600) return;
    const rect = canvas.getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top;
    ndc.set(x / rect.width * 2 - 1, -(y / rect.height) * 2 + 1); ray.setFromCamera(ndc, api.camera); ray.far = 5000;
    const hit = ray.intersectObjects(solidList(), false)[0];
    const c = candidates(x, y, d.touch).find(c => !hit || c.dist < hit.distance + 2.5);
    if (c) { c.p.tap(); return; }
    if (hit) for (const it of items) if (it.on && it.spot && hit.point.distanceTo(it.spot.c) < it.spot.r) { it.spot.hit(); return; }
    // 祭典之夜：點夜空放一發
    if (!hit && festival && isNight(api.state?.hour) && !reduced()) { const p = ray.ray.at(160, new T.Vector3()); if (p.y > 25) launch(p); }
  }
  let hoverT = 0;
  function onMove(e) {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const now = performance.now(); if (now - hoverT < 120) return; hoverT = now;
    const rect = canvas.getBoundingClientRect();
    canvas.style.cursor = candidates(e.clientX - rect.left, e.clientY - rect.top, false).length ? 'pointer' : '';
  }
  stage?.addEventListener('pointerdown', onDown, true);
  stage?.addEventListener('pointerup', onUp, true);
  stage?.addEventListener('pointermove', onMove, { passive: true });

  // ── 每幀：依年代與時刻顯示／隱藏，離鏡頭遠的不更新 ──
  let raf = 0, last = 0, lastRedraw = 0, built = false, stopped = false, tries = 0, lastYear = null, regroundAt = 0;
  const TRANSITION_MS = () => (api.grow?.active ? 600 : 0) + 3600;
  function tick(now) {
    raf = requestAnimationFrame(tick);
    if (document.hidden || stopped) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
    if (!built) { if (!groundOK() && tries++ < 120) return; build(); built = true; }
    // 依需求重畫的引擎（app.js）：有東西在動時要它重畫（約 30 fps）
    if (step(dt, now) && api.redraw && now - lastRedraw > 33) { lastRedraw = now; api.redraw(); }
  }
  function step(dt, now) {
    const st = api.state || {}, year = eraYear(api.eras?.[st.era]), hour = st.hour;
    const cam = api.camera, still = reduced();
    // 換年代：地面與屋頂高度可能不同，轉場結束後重新貼地
    if (year !== lastYear) { lastYear = year; regroundAt = now + (TRANSITION_MS()); }
    if (regroundAt && now > regroundAt) { regroundAt = 0; solidCache = null; for (const it of items) it.reground?.(); }
    let moving = false;
    for (const it of items) {
      const on = activeAt(it.s, year, hour) && !(it.s.type === 'pigeons' && hour != null && isNight(hour) && !it.s.hours);
      if (on !== it.on) { it.on = on; if (it.obj) it.obj.visible = on; }
      if (!on) continue;
      const far = it.anchor ? cam.position.distanceTo(it.anchor) > 260 : false;
      it.near?.(cam.position);
      if (it.update(dt, { year, hour, far, still, festival })) moving = true;
    }
    if (rip.visible) { ripT -= dt; rippleMat.opacity = Math.max(0, Math.sin(ripT / 0.9 * Math.PI)) * 0.9; rip.scale.setScalar(2 + (0.9 - ripT) * 6); if (ripT <= 0) rip.visible = false; moving = true; }
    if (festival && isNight(hour) && !still && spec?.festival) { nextFw -= dt; if (nextFw <= 0) { launch(); nextFw = 1.6 + fwRng() * 2.6; } }
    for (const f of fireworks) if (f.update(dt)) moving = true;
    return moving;
  }
  raf = requestAnimationFrame(tick);
  // 第一次來（全站一次）：狀態列輕輕提示一句
  try { if (stamps.length && !localStorage.getItem('tw-wonders-hint')) { localStorage.setItem('tw-wonders-hint', '1'); setTimeout(() => status('畫面裡有些東西可以點點看'), 2500); } } catch { }

  return {
    root, items, get luck() { return luck; }, get festival() { return festival; }, setFestival, launch,
    /** 分享網址加上種子與祭典 */
    decorateURL(u) { const url = new URL(u, location.href); url.searchParams.set('luck', luck); if (festival) url.searchParams.set('fest', '1'); else url.searchParams.delete('fest'); return url.href; },
    /** 測試、截圖用：快轉 sec 秒（軟體繪圖很慢時，動畫照樣走到該走的位置） */
    advance(sec) { const n = Math.round(sec / 0.05); for (let i = 0; i < n; i++) step(0.05, performance.now()); api.redraw?.(); },
    /** 測試用：直接點某一類 */
    tapKind(kind, n = 0) { const p = items.filter(i => i.on).flatMap(i => i.picks).filter(p => p.kind === kind)[n]; p?.tap(); return !!p; },
    hitSpot(n = 0) { const s = items.filter(i => i.on && i.spot)[n]; s?.spot.hit(); return !!s; },
    screenOf(kind, n = 0) { const rect = canvas.getBoundingClientRect(); const p = items.filter(i => i.on).flatMap(i => i.picks).filter(p => p.kind === kind)[n]; return p ? toScreen(p.world(new T.Vector3()), rect) : null; },
    pick(x, y) { const rect = canvas.getBoundingClientRect(); ndc.set(x / rect.width * 2 - 1, -(y / rect.height) * 2 + 1); ray.setFromCamera(ndc, api.camera); const h = ray.intersectObjects(solidList(), false)[0]; return h ? h.point.toArray().map(v => +v.toFixed(1)) : null; },
    dispose() {
      stopped = true; cancelAnimationFrame(raf); root.removeFromParent(); book?.el.remove();
      stage?.removeEventListener('pointerdown', onDown, true); stage?.removeEventListener('pointerup', onUp, true); stage?.removeEventListener('pointermove', onMove);
    },
  };
}
