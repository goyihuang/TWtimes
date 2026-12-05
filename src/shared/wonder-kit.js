// 場景小互動的模型（鴿子、燈籠、人力車、貓、煙火）。全部是低面數的程序化模型，
// 只用 three.js 最基本的幾何與材質，所以舊版（public/three.min.js，app.js 場景）與 npm 版都能用：
// 每個函式都收場景自己的 THREE 命名空間 T。
// 正面朝本地 +Z、底面在 y=0；單位公尺。

const cache = new WeakMap();   // T → { geo, mat }
function kit(T) {
  let k = cache.get(T); if (k) return k;
  const mats = new Map();
  const mat = (color, o = {}) => { const key = color + JSON.stringify(o); if (!mats.has(key)) mats.set(key, new T.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.02, ...o })); return mats.get(key); };
  k = {
    geo: { ball: new T.SphereGeometry(1, 10, 8), box: new T.BoxGeometry(1, 1, 1), cyl: new T.CylinderGeometry(1, 1, 1, 10), cone: new T.ConeGeometry(1, 1, 10), wing: wingGeometry(T) },
    mat, glowTex: null,
  };
  cache.set(T, k); return k;
}
function wingGeometry(T) {
  // 一片三角翅膀，根部在原點、往 +X 伸出
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0.1, 0, 0, -0.12, 0.34, 0, -0.04, 0, 0, 0.1, 0.34, 0, -0.04, 0, 0, -0.12], 3));
  g.computeVertexNormals(); return g;
}
const mesh = (T, g, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); return o; };

/** 發光貼圖（徑向漸層），燈籠光暈與煙火用 */
export function glowTexture(T) {
  const k = kit(T); if (k.glowTex) return k.glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  k.glowTex = new T.CanvasTexture(c); return k.glowTex;
}

/** 鴿子：身體、頭、尾、兩片可拍動的翅膀（userData.wings） */
export function makePigeon(T, tone = 0) {
  const { geo, mat } = kit(T);
  const body = ['#7d8490', '#8c8a86', '#6f7682', '#a7a39c'][tone % 4];
  const g = new T.Group();
  g.add(mesh(T, geo.ball, mat(body), 0, 0.17, 0, 0.11, 0.1, 0.19));
  g.add(mesh(T, geo.ball, mat('#5d6773'), 0, 0.27, 0.15, 0.065, 0.065, 0.07));
  g.add(mesh(T, geo.cone, mat('#3b3a37'), 0, 0.26, 0.225, 0.015, 0.05, 0.015)).rotation.x = Math.PI / 2;
  g.add(mesh(T, geo.box, mat('#5f6670'), 0, 0.17, -0.2, 0.12, 0.025, 0.14));
  for (const s of [-1, 1]) g.add(mesh(T, geo.cyl, mat('#b45a4a'), s * 0.04, 0.04, 0.02, 0.012, 0.08, 0.012));
  const wings = [-1, 1].map(s => { const w = new T.Group(); w.position.set(s * 0.07, 0.2, 0); const m = mesh(T, geo.wing, mat('#6a717c', { side: T.DoubleSide })); m.scale.set(s, 1, 1); w.add(m); g.add(w); return w; });
  g.userData.wings = wings;
  g.scale.setScalar(1.25);   // 比真實略大一點，遠景也看得到
  return g;
}

/** 紅燈籠：燈身、上下金邊、流蘇；userData.lit(on) 切換發光 */
export function makeLantern(T, color = '#c23a2b') {
  const { geo, mat } = kit(T);
  const g = new T.Group();
  const shell = new T.MeshStandardMaterial({ color, roughness: 0.7, emissive: new T.Color('#ff7a3a'), emissiveIntensity: 0 });
  g.add(mesh(T, geo.ball, shell, 0, -0.32, 0, 0.22, 0.26, 0.22));
  for (const y of [-0.08, -0.56]) g.add(mesh(T, geo.cyl, mat('#c9a14a', { metalness: 0.4 }), 0, y, 0, 0.1, 0.05, 0.1));
  g.add(mesh(T, geo.cyl, mat('#d1b259'), 0, -0.7, 0, 0.02, 0.22, 0.02));
  g.add(mesh(T, geo.cyl, mat('#2c2a27'), 0, 0.02, 0, 0.008, 0.16, 0.008));
  const glow = new T.Sprite(new T.SpriteMaterial({ map: glowTexture(T), color: '#ffb066', transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
  glow.position.y = -0.32; glow.scale.setScalar(1.6); g.add(glow);
  g.userData.lit = on => { shell.emissiveIntensity = on ? 1.4 : 0; glow.material.opacity = on ? 0.85 : 0; g.userData.on = on; };
  g.userData.lit(false);
  return g;
}

/** 人力車＋車伕（斗笠、短衫）；userData.wheels、userData.legs 給動畫用 */
export function makeRickshaw(T) {
  // 比例參考日治時期人力車照片（與使用者提供的 Tripo 參考模型）：大輪（直徑約 1.1 m）、窄輪距、
  // 黑色車身與摺疊車篷、紅色坐墊、細長的原木色車轅；積木手工重建，不用 AI 模型。
  const { geo, mat } = kit(T);
  const g = new T.Group(), black = mat('#1f1e1c', { roughness: 0.5 }), wood = mat('#b98a4e', { roughness: 0.7 }), rim = mat('#2b2a27', { metalness: 0.35, roughness: 0.5 }), red = mat('#6e2126', { roughness: 0.55 });
  const wheels = [-1, 1].map(s => {
    const w = new T.Group(); w.position.set(s * 0.52, 0.56, -0.12);
    const tire = new T.Mesh(new T.TorusGeometry(0.54, 0.03, 5, 24), rim); tire.rotation.y = Math.PI / 2; w.add(tire);
    for (let i = 0; i < 6; i++) { const sp = mesh(T, geo.box, mat('#3a3833'), 0, 0, 0, 0.015, 1.06, 0.015); sp.rotation.x = i * Math.PI / 6; w.add(sp); }
    w.add(mesh(T, geo.cyl, rim, 0, 0, 0, 0.06, 0.12, 0.06).rotateZ(Math.PI / 2));
    g.add(w); return w;
  });
  g.add(mesh(T, geo.box, black, 0, 0.56, -0.12, 1.0, 0.04, 0.04));                     // 車軸
  g.add(mesh(T, geo.box, black, 0, 0.82, -0.12, 0.84, 0.36, 0.62));                    // 座箱
  g.add(mesh(T, geo.box, red, 0, 1.03, -0.08, 0.76, 0.1, 0.56));                       // 紅坐墊
  const back = mesh(T, geo.box, red, 0, 1.36, -0.4, 0.74, 0.62, 0.08); back.rotation.x = -0.2; g.add(back);
  const shell = mesh(T, geo.box, black, 0, 1.36, -0.46, 0.84, 0.72, 0.06); shell.rotation.x = -0.2; g.add(shell);
  for (const s of [-1, 1]) { g.add(mesh(T, geo.box, black, s * 0.42, 1.12, -0.12, 0.04, 0.18, 0.66)); g.add(mesh(T, geo.box, black, s * 0.52, 1.15, -0.12, 0.08, 0.02, 0.9)); }   // 扶手、擋泥板
  g.add(mesh(T, geo.box, black, 0, 0.5, 0.42, 0.6, 0.06, 0.46));                       // 腳踏板
  const fw = mesh(T, geo.box, black, 0, 0.7, 0.2, 0.6, 0.36, 0.05); fw.rotation.x = 0.35; g.add(fw);
  const hood = new T.Mesh(new T.CylinderGeometry(0.46, 0.46, 0.86, 12, 1, true, 0, Math.PI * 0.62), mat('#232220', { side: T.DoubleSide, roughness: 0.45 }));
  hood.rotation.z = Math.PI / 2; hood.rotation.y = Math.PI / 2; hood.position.set(0, 1.5, -0.32); hood.rotation.x = 0.35; g.add(hood);
  for (const s of [-1, 1]) { const st = mesh(T, geo.box, rim, s * 0.43, 1.55, -0.05, 0.015, 0.015, 0.7); st.rotation.x = 0.75; g.add(st); }   // 篷架
  for (const s of [-1, 1]) { const shaft = mesh(T, geo.box, wood, s * 0.3, 0.8, 1.15, 0.045, 0.05, 2.15); shaft.rotation.x = -0.05; g.add(shaft); }
  g.add(mesh(T, geo.box, wood, 0, 0.86, 2.2, 0.64, 0.04, 0.04));                       // 前橫桿
  // 車伕：站在兩根車轅之間
  const man = new T.Group(); man.position.set(0, 0, 2.05);
  const legs = [-1, 1].map(s => { const L = new T.Group(); L.position.set(s * 0.1, 0.82, 0); L.add(mesh(T, geo.cyl, mat('#5a5a58'), 0, -0.41, 0, 0.055, 0.82, 0.055)); man.add(L); return L; });
  man.add(mesh(T, geo.cyl, mat('#2f4d7a'), 0, 1.12, 0, 0.17, 0.6, 0.13));   // 衣櫥「人力車伕」配色：藍染短褂、灰褲、草笠
  man.add(mesh(T, geo.ball, mat('#b98a66'), 0, 1.53, 0.02, 0.1, 0.11, 0.1));
  man.add(mesh(T, geo.cone, mat('#d8c9a3'), 0, 1.66, 0.02, 0.3, 0.14, 0.3));
  for (const s of [-1, 1]) { const arm = mesh(T, geo.cyl, mat('#2f4d7a'), s * 0.22, 1.0, -0.08, 0.04, 0.42, 0.04); arm.rotation.x = 0.5; man.add(arm); }
  man.rotation.x = 0.12; g.add(man);
  g.userData.wheels = wheels; g.userData.legs = legs; g.userData.man = man;
  return g;
}

/** 貓（坐姿）：身體、頭、耳、尾；userData.tail 給動畫用 */
export function makeCat(T, coat = 0) {
  const { geo, mat } = kit(T);
  const fur = mat(['#d08a45', '#2d2a28', '#e9e2d3', '#8d8272'][coat % 4]);
  const g = new T.Group();
  g.add(mesh(T, geo.ball, fur, 0, 0.15, -0.02, 0.12, 0.15, 0.16));
  g.add(mesh(T, geo.ball, fur, 0, 0.33, 0.07, 0.085, 0.08, 0.08));
  for (const s of [-1, 1]) { const ear = mesh(T, geo.cone, fur, s * 0.05, 0.42, 0.07, 0.03, 0.06, 0.025); ear.rotation.z = -s * 0.25; g.add(ear); }
  for (const s of [-1, 1]) g.add(mesh(T, geo.ball, mat('#2a3a2a'), s * 0.035, 0.345, 0.14, 0.012, 0.014, 0.01));
  const tail = new T.Group(); tail.position.set(0, 0.06, -0.15);
  const t = mesh(T, geo.cyl, fur, 0, 0.0, -0.12, 0.022, 0.26, 0.022); t.rotation.x = Math.PI / 2 - 0.3; tail.add(t); g.add(tail);
  g.userData.tail = tail;
  g.scale.setScalar(1.3);
  return g;
}

/** 煙火：一個爆點 n 顆粒子；回傳 { points, fire(at, color, rng), update(dt) → 是否還在放 } */
export function makeFirework(T, n = 140) {
  const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3);
  const geom = new T.BufferGeometry(); geom.setAttribute('position', new T.BufferAttribute(pos, 3));
  const m = new T.PointsMaterial({ size: 3, fog: false, map: glowTexture(T), color: '#ffd27a', transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true });
  const points = new T.Points(geom, m); points.frustumCulled = false; points.visible = false;
  let age = 9, life = 2.4, rise = 0, to = null, sz = 1;
  return {
    points,
    get busy() { return points.visible; },
    fire(at, color, rng = Math.random, size = 1) {
      to = [at[0], at[1], at[2]]; sz = size; rise = 0.9; age = 0; life = 2.2 + rng() * 0.8;
      m.color.set(color); points.visible = true;
      for (let i = 0; i < n; i++) {
        const u = rng() * 2 - 1, a = rng() * Math.PI * 2, r = Math.sqrt(1 - u * u), sp = (22 + rng() * 6) * size;
        vel[i * 3] = r * Math.cos(a) * sp; vel[i * 3 + 1] = u * sp; vel[i * 3 + 2] = r * Math.sin(a) * sp;
        pos[i * 3] = to[0]; pos[i * 3 + 1] = to[1] - 30 * size; pos[i * 3 + 2] = to[2];
      }
      geom.attributes.position.needsUpdate = true;
    },
    update(dt) {
      if (!points.visible) return false;
      age += dt;
      if (age < rise) {   // 升空：一顆亮點往上
        const k = age / rise;
        for (let i = 0; i < n; i++) { pos[i * 3] = to[0]; pos[i * 3 + 1] = to[1] - 30 * sz * (1 - k); pos[i * 3 + 2] = to[2]; }
        m.opacity = 0.9; m.size = 2;
      } else {
        const t = age - rise;
        const drag = Math.exp(-dt * 1.25);
        for (let i = 0; i < n; i++) {
          vel[i * 3] *= drag; vel[i * 3 + 1] = vel[i * 3 + 1] * drag - 3.2 * dt; vel[i * 3 + 2] *= drag;
          pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        }
        m.opacity = Math.max(0, 1 - t / life) ** 0.7; m.size = 6 * sz;
        if (t > life) { points.visible = false; return false; }
      }
      geom.attributes.position.needsUpdate = true;
      return true;
    },
  };
}
