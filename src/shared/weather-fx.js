// 畫面天氣特效：疊在 3D 畫布上的 2D 圖層，所有場景共用（場景面板自動掛上）。
// 構想參考 origami_weather（GPL-3.0，Home Assistant 天氣卡）的「一種天氣一組參數」與 2D 粒子做法，
// 程式全部自己重寫，沒有複製它的程式碼或圖片。
//
// 新增兩種天氣（引擎仍收到 'rain'，特效疊在上面）：
//   storm   雷雨：午後雷陣雨，閃電照亮整個畫面＋一道雷電、斜雨
//   typhoon 颱風：強風斜雨、陣風忽強忽弱、低空碎雲快速掠過
// 另外：晴朗的夜裡偶爾有流星劃過。
// 考量光敏感：閃光亮度有上限、每秒最多兩次；系統設定「減少動態」時不閃光、雨量減半。

export const FX_WEATHERS = { storm: '雷雨', typhoon: '颱風' };
export const FX_BASE = { storm: 'rain', typhoon: 'rain' };

// 一種天氣一組參數（數值都是本專案自訂）
const RECIPE = {
  storm:   { rain: 1.0, lean: 0.18, speed: 1.0, len: 26, tint: [18, 26, 44, 0.20], bolt: [5, 14], scud: 0 },
  typhoon: { rain: 1.4, lean: 0.75, speed: 1.35, len: 34, tint: [52, 62, 70, 0.18], bolt: null, scud: 7 },
};
const rnd = (a, b) => a + Math.random() * (b - a);
const reduced = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// 雷電：中點位移折線，先畫寬的光暈再畫亮的芯
export function boltPath(x0, y0, y1, w, seed = Math.random) {
  let pts = [[x0, y0], [x0 + (seed() - 0.5) * w * 0.12, y1]];
  for (let k = 0, off = w * 0.06; k < 5; k++, off *= 0.55) {
    const n = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      n.push([(ax + bx) / 2 + (seed() - 0.5) * off * 2, (ay + by) / 2], pts[i]);
    }
    pts = n;
  }
  return pts;
}

export function mountWeatherFx(host, { hour = () => 12 } = {}) {
  const cv = document.createElement('canvas');
  cv.className = 'weather-fx'; cv.setAttribute('aria-hidden', 'true');
  Object.assign(cv.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '0' });
  host.append(cv);
  const g = cv.getContext('2d');
  let key = null, raf = 0, last = 0, W = 0, H = 0, dpr = 1;
  let drops = [], scud = [], meteors = [], flash = 0, pulses = [], bolt = null, nextBolt = 0, nextMeteor = 0, gust = 0;

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    const r = host.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    seed();
  }
  function seed() {
    const R = RECIPE[key]; drops = []; scud = [];
    if (!R) return;
    const n = Math.round(W * H / 2600 * R.rain * (reduced() ? 0.5 : 1));
    for (let i = 0; i < n; i++) drops.push({ x: rnd(-W * 0.3, W * 1.1), y: rnd(-H, H), z: rnd(0.35, 1) });
    for (let i = 0; i < R.scud; i++) scud.push({ x: rnd(-0.3, 1.2) * W, y: rnd(0.02, 0.32) * H, r: rnd(0.12, 0.3) * W, v: rnd(0.25, 0.5) });
  }
  const night = () => { const h = hour(); return h >= 19.5 || h < 4.6; };
  const want = () => !!RECIPE[key] || (key === 'clear' && night());

  function strike(t) {
    if (reduced()) return;
    // 一次落雷兩三下閃光（間隔 ≥ 0.5 秒以內不超過兩下，避免高頻閃爍）
    pulses = [t, t + rnd(0.12, 0.2)]; if (Math.random() < 0.4) pulses.push(t + rnd(0.55, 0.8));
    bolt = Math.random() < 0.7 ? { pts: boltPath(rnd(0.15, 0.85) * W, -10, rnd(0.45, 0.7) * H, W), t } : null;
  }

  function frame(now) {
    raf = 0; if (!want()) { g.clearRect(0, 0, cv.width, cv.height); return; }
    const t = now / 1000, dt = Math.min(0.05, last ? t - last : 0.016); last = t;
    const R = RECIPE[key];
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    if (R) {
      // 陣風：兩個慢正弦相加，颱風才明顯
      gust = 1 + (R.scud ? 0.45 : 0.12) * (Math.sin(t * 0.9) * 0.6 + Math.sin(t * 2.3 + 1) * 0.4);
      g.fillStyle = `rgba(${R.tint.join(',')})`; g.fillRect(0, 0, W, H);
      for (const s of scud) {
        s.x += s.v * W * dt * gust * 0.35; if (s.x - s.r > W) { s.x = -s.r * 1.2; s.y = rnd(0.02, 0.32) * H; }
        const rg = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r);
        rg.addColorStop(0, 'rgba(120,128,132,0.32)'); rg.addColorStop(1, 'rgba(120,128,132,0)');
        g.fillStyle = rg; g.beginPath(); g.ellipse(s.x, s.y, s.r, s.r * 0.32, 0, 0, Math.PI * 2); g.fill();
      }
      const lean = R.lean * gust, vy = 900 * R.speed;
      g.lineCap = 'round';
      for (const d of drops) {
        const sp = vy * (0.55 + d.z * 0.45);
        d.y += sp * dt; d.x += sp * lean * dt;
        if (d.y > H + 20 || d.x > W + 40) { d.y = rnd(-H * 0.3, -10); d.x = rnd(-W * 0.4, W); }
        const L = R.len * d.z;
        g.strokeStyle = `rgba(214,224,236,${0.18 + d.z * 0.32})`; g.lineWidth = 0.6 + d.z * 0.8;
        g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x - L * lean, d.y - L); g.stroke();
      }
      if (R.bolt) {
        if (!nextBolt) nextBolt = t + rnd(1.5, 4);
        if (t >= nextBolt) { strike(t); nextBolt = t + rnd(...R.bolt); }
        flash = 0; for (const p of pulses) { const u = t - p; if (u >= 0 && u < 0.35) flash = Math.max(flash, (1 - u / 0.35) ** 2); }
        if (flash > 0) { g.fillStyle = `rgba(232,238,255,${0.42 * flash})`; g.fillRect(0, 0, W, H); }
        if (bolt && t - bolt.t < 0.3) {
          const a = 1 - (t - bolt.t) / 0.3;
          for (const [w, c] of [[9, `rgba(170,190,255,${0.22 * a})`], [2.2, `rgba(250,252,255,${0.95 * a})`]]) {
            g.strokeStyle = c; g.lineWidth = w; g.beginPath(); bolt.pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
          }
        }
      }
    } else {
      // 晴夜流星：每 6–18 秒一顆，帶漸層尾巴
      if (!nextMeteor) nextMeteor = t + rnd(1, 4);
      if (t >= nextMeteor && !reduced()) {
        const dir = Math.random() < 0.5 ? -1 : 1, ang = rnd(0.25, 0.6), sp = rnd(380, 620);
        meteors.push({ x: rnd(0.15, 0.85) * W, y: rnd(0.03, 0.3) * H, vx: Math.cos(ang) * sp * dir, vy: Math.sin(ang) * sp, age: 0, life: rnd(0.6, 1.1) });
        nextMeteor = t + rnd(6, 18);
      }
      meteors = meteors.filter(m => (m.age += dt) < m.life);
      for (const m of meteors) {
        const x = m.x + m.vx * m.age, y = m.y + m.vy * m.age, a = Math.sin(Math.PI * m.age / m.life);
        const tx = x - m.vx * 0.16, ty = y - m.vy * 0.16, lg = g.createLinearGradient(x, y, tx, ty);
        lg.addColorStop(0, `rgba(255,250,235,${0.9 * a})`); lg.addColorStop(1, 'rgba(255,250,235,0)');
        g.strokeStyle = lg; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(tx, ty); g.stroke();
      }
    }
    raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (!raf && want()) { last = 0; raf = requestAnimationFrame(frame); } };

  new ResizeObserver(resize).observe(host); resize();
  setInterval(kick, 5000); // 時刻跨進夜裡時自動開始流星

  return {
    canvas: cv,
    get key() { return key; },
    set(k) { key = k; nextBolt = 0; nextMeteor = 0; pulses = []; bolt = null; meteors = []; seed(); if (!want()) g.clearRect(0, 0, cv.width, cv.height); kick(); },
    // 拍照：把當下的特效畫面疊進場景快照
    composite(src) {
      if (!want() || !src) return src;
      const out = document.createElement('canvas'); out.width = src.width; out.height = src.height;
      const o = out.getContext('2d'); o.drawImage(src, 0, 0); o.drawImage(cv, 0, 0, out.width, out.height);
      return out;
    },
  };
}
