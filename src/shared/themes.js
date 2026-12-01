// 節日換裝主題層：public/data/themes/<id>.json（清單 index.json，說明 docs/themes.md）。
//   ‧ 日期：農曆（calendar: "chinese"，用瀏覽器內建 Intl 農曆，不需要對照表）或國曆；在日期內自動套用，?theme=<id> 強制，?theme=off 關掉
//   ‧ 道具掛在「錨點」上，不逐一擺放：eaves（簷口線，一條條 [起點, 終點, 年代?]）、plaza（燈籠架，放在廣場一側、不擋主體）、sky（煙火、月亮的方向）。
//     錨點寫在 wonders.json 各地點的 anchors；沒寫時用該地點原有的燈籠線與祭典中心
//   ‧ 道具一種一次繪製（InstancedMesh／Points）：garland 簷下燈籠串、canopy 廣場燈籠架、moon 滿月、fireworks 煙火
//   ‧ 年代限定：每個道具可加 years [起, 迄]，避免穿越（例：跨年煙火只在 2000 年以後）
//   ‧ 只加一層，關掉即恢復原場景，不改動原始街景
import { glowTexture, makeFirework } from './wonder-kit.js';
import { eraYear, activeAt, isNight } from './wonders.js';
import { makeRng } from './seed.js';

const reduced = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** 某天（臺灣時間）的農曆月日；閏月回傳 leap: true */
export function lunarMD(date) {
  const parts = new Intl.DateTimeFormat('en-u-ca-chinese', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric' }).formatToParts(date);
  const m = parts.find(p => p.type === 'month')?.value || '', d = +parts.find(p => p.type === 'day')?.value;
  return { month: parseInt(m, 10), day: d, leap: /bis/.test(m) };
}
export function solarMD(date) {
  const t = new Date(date.getTime() + 8 * 3600e3); return { month: t.getUTCMonth() + 1, day: t.getUTCDate(), leap: false };
}
/** [月, 日] 是否落在 from–to（可跨年，例：臘月廿九到正月十五） */
export function inRange({ month, day, leap }, from, to) {
  if (leap) return false;
  const v = month * 100 + day, a = from[0] * 100 + from[1], b = to[0] * 100 + to[1];
  return a <= b ? v >= a && v <= b : v >= a || v <= b;
}
/** 這一天該套哪個主題（沒有就 null） */
export function themeForDate(themes, date = new Date()) {
  for (const t of themes) {
    const d = t.dates; if (!d) continue;
    const md = d.calendar === 'chinese' ? lunarMD(date) : solarMD(date);
    if (inRange(md, d.from, d.to)) return t;
  }
  return null;
}
/** 主題資料檢查（測試用） */
export function validateTheme(t) {
  const err = [], TYPES = ['garland', 'canopy', 'moon', 'fireworks'];
  if (!t.id || !t.name) err.push('缺 id 或 name');
  if (!t.dates || !['chinese', 'gregory'].includes(t.dates.calendar) || !Array.isArray(t.dates.from) || !Array.isArray(t.dates.to)) err.push(`${t.id}: dates 要有 calendar、from、to`);
  for (const p of t.props || []) {
    if (!TYPES.includes(p.type)) err.push(`${t.id}: 不認得的道具 ${p.type}`);
    if (!['eaves', 'plaza', 'sky'].includes(p.anchor)) err.push(`${t.id}.${p.type}: anchor 要是 eaves、plaza 或 sky`);
    if (p.years && !(p.years.length === 2 && p.years[0] <= p.years[1])) err.push(`${t.id}.${p.type}: years 要是 [起, 迄]`);
  }
  return err;
}
/** 地點的錨點：anchors 優先，否則從原有燈籠線、祭典中心推 */
export function anchorsOf(spec) {
  if (!spec) return null;
  const a = spec.anchors || {};
  // 簷口線：[起點, 終點, years?]；原有燈籠線帶著自己的年代範圍（例：臺中驛 1917–1945 的門廊），換年代不會掛到別代的屋簷
  const eaves = a.eaves || (spec.items || []).filter(i => i.type === 'lanterns' && i.from && i.to).map(i => [i.from, i.to, i.years]);
  const plaza = a.plaza || spec.festival?.at || null, sky = a.sky || spec.festival?.at || plaza;
  return eaves.length || plaza ? { eaves, plaza, sky } : null;
}

let dataCache = null;
export function loadThemes(base = document.baseURI) {
  return dataCache ||= fetch(new URL('data/themes/index.json', base)).then(r => r.json())
    .then(ix => Promise.all(ix.themes.map(id => fetch(new URL(`data/themes/${id}.json`, base)).then(r => r.json()))))
    .catch(err => { console.warn('themes', err); return []; });
}

/**
 * 在場景上掛節日主題。api 要有 THREE、scene、camera、state、eras；host：放「節日換裝」選單的元素。
 * 回傳 { set(id|null), current, decorateURL(u), dispose() }；這個地點沒有錨點就回傳 null（選單也不顯示）。
 */
export async function mountThemes(api, { host, status = () => { }, onHour = () => { }, wondersData } = {}) {
  const T = api.THREE, scene = api.scene; if (!T || !scene || !api.camera) return null;
  const q = new URLSearchParams(location.search);
  const placeKey = api.placeKey || q.get('place') || 'home';
  const data = wondersData || await fetch(new URL('data/wonders.json', document.baseURI)).then(r => r.json()).catch(() => ({}));
  const anchors = anchorsOf(data.places?.[placeKey]); if (!anchors) { if (host) host.hidden = true; return null; }
  const themes = await loadThemes(); if (!themes.length) return null;

  const root = new T.Group(); root.name = 'festival-theme'; root.userData.noPick = true; scene.add(root);
  const ray = new T.Raycaster(), V = new T.Vector3(), DOWN = new T.Vector3(0, -1, 0);
  function groundY(x, z) {
    const list = []; scene.traverseVisible(o => { if (o.isMesh && !o.isInstancedMesh) { let p = o; while (p && p !== root) p = p.parent; if (!p) list.push(o); } });
    ray.set(V.set(x, 300, z), DOWN); ray.far = 500;
    const hit = ray.intersectObjects(list, false).find(h => !h.face || h.face.normal.y > 0.3); return hit ? hit.point.y : 0;
  }
  const P = p => p.length === 3 ? new T.Vector3(p[0], p[1], p[2]) : new T.Vector3(p[0], groundY(p[0], p[1]), p[1]);

  // ── 共用幾何：燈籠身（壓扁的球）、金邊、光暈點 ──
  const bodyGeo = new T.SphereGeometry(1, 10, 8).scale(0.24, 0.3, 0.24);
  const capGeo = new T.CylinderGeometry(0.12, 0.12, 0.06, 8);
  let built = null;   // { theme, parts:[{ prop, obj, lamps?, fireworks? }] }

  function lanternSet(points, prop) {
    const n = points.length, colors = prop.colors || ['#c8261e'], s = prop.scale || 0.85;
    const shell = new T.MeshStandardMaterial({ roughness: 0.65, emissive: new T.Color(prop.glow || colors[0]).lerp(new T.Color('#ff8a3a'), 0.25), emissiveIntensity: 0 });
    const body = new T.InstancedMesh(bodyGeo, shell, n), caps = new T.InstancedMesh(capGeo, new T.MeshStandardMaterial({ color: '#c9a14a', metalness: 0.4, roughness: 0.5 }), n * 2);
    const M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(s, s, s), C = new T.Color();
    const glowPos = new Float32Array(n * 3), glowCol = new Float32Array(n * 3);
    points.forEach((p, i) => {
      M.compose(p, Q, S); body.setMatrixAt(i, M); body.setColorAt(i, C.set(colors[i % colors.length]));
      for (const [k, dy] of [[0, 0.3], [1, -0.3]]) { M.compose(V.copy(p).setY(p.y + dy * s), Q, S); caps.setMatrixAt(i * 2 + k, M); }
      glowPos.set([p.x, p.y, p.z], i * 3); C.set(colors[i % colors.length]).lerp(new T.Color('#ffb066'), 0.6); glowCol.set([C.r, C.g, C.b], i * 3);
    });
    const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.BufferAttribute(glowPos, 3)); gg.setAttribute('color', new T.BufferAttribute(glowCol, 3));
    const glow = new T.Points(gg, new T.PointsMaterial({ size: 1.9 * s, map: glowTexture(T), vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
    const g = new T.Group(); g.add(body, caps, glow);
    return { g, lit(on) { shell.emissiveIntensity = on ? 0.95 : 0; glow.material.opacity = on ? 0.7 : 0; } };
  }
  const sagLine = (a, b, sag, k) => a.clone().lerp(b, k).add(V.set(0, -sag * 4 * k * (1 - k), 0));
  function cables(lines) {
    const pts = [];
    for (const [a, b, sag] of lines) for (let i = 0; i < 16; i++) pts.push(sagLine(a, b, sag, i / 16), sagLine(a, b, sag, (i + 1) / 16));
    return new T.LineSegments(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: '#3a3128' }));
  }

  const MAKERS = {
    garland(prop) {
      const lines = anchors.eaves.filter(([, , yrs]) => activeAt({ years: yrs }, year)).map(([a, b]) => [P(a), P(b), prop.sag ?? 0.5]); if (!lines.length) return null;
      const pts = [];
      for (const [a, b, sag] of lines) {
        const n = Math.max(2, Math.round(a.distanceTo(b) / (prop.every || 1.5)));
        for (let i = 0; i < n; i++) pts.push(sagLine(a, b, sag, (i + 0.5) / n).add(V.set(0, -(prop.drop ?? 0.1) - 0.35 * (prop.scale || 0.85), 0)));
      }
      const L = lanternSet(pts, prop), g = new T.Group(); g.add(cables(lines), L.g);
      return { obj: g, lamps: L };
    },
    canopy(prop) {
      if (!anchors.plaza) return null;
      const c = P(anchors.plaza), top = c.clone().setY(c.y + (prop.height || 8)), R = prop.radius || 10, arms = prop.arms || 8;
      const g = new T.Group();
      const pole = new T.Mesh(new T.CylinderGeometry(0.12, 0.16, prop.height || 8, 8), new T.MeshStandardMaterial({ color: '#7a2a1e', roughness: 0.6 }));
      pole.position.copy(c).setY(c.y + (prop.height || 8) / 2); g.add(pole);
      const lines = [], pts = [];
      for (let k = 0; k < arms; k++) {
        const a = k / arms * Math.PI * 2, end = new T.Vector3(c.x + Math.cos(a) * R, 0, c.z + Math.sin(a) * R);
        end.y = c.y + 3.2;   // 廣場當平地：用射線找地面會打到屋頂
        lines.push([top, end, 0.6]);
        const n = Math.max(2, Math.round(top.distanceTo(end) / (prop.every || 1.7)));
        for (let i = 1; i < n; i++) pts.push(sagLine(top, end, 0.6, i / n).add(V.set(0, -0.45, 0)));
      }
      const L = lanternSet(pts, prop); g.add(cables(lines), L.g);
      return { obj: g, lamps: L };
    },
    moon(prop) {
      const c = anchors.sky ? P(anchors.sky) : new T.Vector3();
      const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d');
      const r = x.createRadialGradient(128, 128, 60, 128, 128, 128); r.addColorStop(0, 'rgba(255,236,190,0.5)'); r.addColorStop(1, 'rgba(255,236,190,0)'); x.fillStyle = r; x.fillRect(0, 0, 256, 256);
      x.fillStyle = '#fff3cf'; x.beginPath(); x.arc(128, 128, 62, 0, Math.PI * 2); x.fill();
      x.fillStyle = 'rgba(190,170,130,0.35)'; for (const [mx, my, mr] of [[108, 110, 16], [146, 140, 12], [122, 152, 9], [150, 104, 8]]) { x.beginPath(); x.arc(mx, my, mr, 0, Math.PI * 2); x.fill(); }
      const m = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(cv), fog: false, depthWrite: false, transparent: true }));
      // 月亮放在鏡頭看出去的方向偏右（prop.offset 度），掛上時就看得到；換鏡位不跟著動
      const fwd = api.camera.getWorldDirection(new T.Vector3()); const b = Math.atan2(fwd.x, -fwd.z) + (prop.offset ?? 22) * Math.PI / 180;
      const e = (prop.elevation ?? 22) * Math.PI / 180, d = prop.distance || 700, o = api.camera.position;
      m.position.set(o.x + Math.sin(b) * Math.cos(e) * d, o.y + Math.sin(e) * d, o.z - Math.cos(b) * Math.cos(e) * d);
      m.scale.setScalar((prop.size || 70) * 2); m.renderOrder = -1;
      return { obj: m, sky: true };
    },
    fireworks(prop) {
      if (!anchors.sky) return null;
      const c = P(anchors.sky), fw = Array.from({ length: 4 }, () => makeFirework(T, 130)), g = new T.Group(); fw.forEach(f => g.add(f.points));
      const rng = makeRng('theme:' + placeKey), pal = prop.palette || ['#ffcf6a'];
      let next = 0.5;
      return {
        obj: g, update(dt) {
          let moving = false;
          next -= dt; if (next <= 0 && !reduced()) {
            const f = fw.find(x => !x.busy); const [a, b] = prop.every || [1.5, 3];
            if (f) f.fire([c.x + (rng() * 2 - 1) * 35, c.y + 55 + rng() * 25, c.z + (rng() * 2 - 1) * 20], pal[Math.floor(rng() * pal.length)], rng, 1);
            next = a + rng() * (b - a);
          }
          for (const f of fw) if (f.update(dt)) moving = true;
          return moving || true;
        },
      };
    },
  };

  function clear() { if (!built) return; root.clear(); built = null; }
  let year = null;
  function build(theme) {
    clear(); if (!theme) return;
    year = eraYear(api.eras?.[api.state?.era]);
    const parts = [];
    for (const prop of theme.props || []) { try { const m = MAKERS[prop.type]?.(prop); if (m) { root.add(m.obj); parts.push({ prop, ...m }); } } catch (err) { console.warn('theme', prop.type, err); } }
    built = { theme, parts };
  }

  // ── 選單 ──
  const today = themeForDate(themes);
  const qt = q.get('theme');
  let current = qt === 'off' ? null : themes.find(t => t.id === qt) || today || null;
  if (host) {
    host.hidden = false;
    host.innerHTML = `<label class="sp-row">節日換裝<select id="themeSel"><option value="">不換裝（原場景）</option>${themes.map(t => `<option value="${t.id}">${t.name}${t === today ? '（今天）' : ''}</option>`).join('')}</select></label><p class="sp-theme-note" id="themeNote"></p>`;
    host.querySelector('#themeSel').value = current?.id || '';
    host.querySelector('#themeSel').onchange = e => set(e.target.value || null, true);
  }
  const note = t => { const n = host?.querySelector('#themeNote'); if (n) n.textContent = t || ''; };

  // 依年代、時刻顯示；煙火與燈光只在夜裡
  let raf = 0, lastYear = null, last = 0, lastHour = null, rebuiltAt = 0;
  function tick(now) {
    raf = requestAnimationFrame(tick); if (document.hidden || !built) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
    const st = api.state || {}, yr = eraYear(api.eras?.[st.era]), hour = st.hour ?? 15, night = isNight(hour) || hour >= 17.6;
    // 換年代：屋簷高度可能不同，等轉場結束再重建一次
    if (yr !== lastYear) { if (lastYear != null) rebuiltAt = now + 4200; lastYear = yr; applyYear(yr); }
    if (rebuiltAt && now > rebuiltAt) { rebuiltAt = 0; build(built.theme); applyYear(yr); return; }
    let moving = false;
    for (const p of built.parts) {
      if (!activeAt({ years: p.prop.years }, yr)) continue;
      if (p.lamps) p.lamps.lit(night);
      if (p.sky) p.obj.visible = hour >= 17 || hour < 6;
      if (p.update && activeAt({ hours: p.prop.hours }, yr, hour)) { if (p.update(dt)) moving = true; }
    }
    if (hour !== lastHour) { lastHour = hour; moving = true; }
    if (moving) api.redraw?.();
  }
  function applyYear(year) {
    let shown = 0;
    for (const p of built.parts) { p.obj.visible = activeAt({ years: p.prop.years }, year); if (p.obj.visible) shown++; }
    note(shown ? built.theme.about : `${built.theme.name}換裝在 ${year} 年沒有對應的景象（年代限定）`);
  }
  function set(id, byUser = false) {
    current = themes.find(t => t.id === id) || null; build(current); lastYear = null; rebuiltAt = 0;
    if (host) host.querySelector('#themeSel').value = current?.id || '';
    if (current && byUser && current.mood?.hour != null && api.setHour && !isNight(api.state?.hour)) { api.setHour(current.mood.hour); onHour(current.mood.hour); }
    status(current ? `節日換裝：${current.name}（關掉即回到原場景）` : '已回到原場景');
    if (!current) note('');
    api.redraw?.();
  }
  // 地面還沒載好就等一下再掛（射線要打得到屋簷與地面）
  setTimeout(() => { if (current) set(current.id); }, 600);
  raf = requestAnimationFrame(tick);
  return {
    get current() { return current?.id || null; }, set, themes, root,
    decorateURL(u) { const url = new URL(u, location.href); if (current && current !== today) url.searchParams.set('theme', current.id); else if (!current && today) url.searchParams.set('theme', 'off'); else url.searchParams.delete('theme'); return url.href; },
    dispose() { cancelAnimationFrame(raf); root.removeFromParent(); },
  };
}
