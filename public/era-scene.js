/* 年代場景（era scene）：把「每個年代多了什麼、少了什麼」寫成資料檔，給 app.js 街景引擎用。
   資料檔：public/data/eras/<id>.json，格式見 docs/era-scenes.md。這裡只放共用建構器，不放任何地點的配置。
   流程：model.js 蓋好昔（world 0）、今（world 1）兩個世界後呼叫 addEraScene(T, world, modern, geo)，
   依資料在對應世界加上各年代群組（一開始都隱藏）；app.js 依目前年代決定顯示哪些群組，切換時只長出／沉下差異。 */
(function () {
  // 每個資料檔對應一張街區地圖（app.js cities 的 map 全域名稱）與一個地點 key（app.js places 的 key）
  const INDEX = window.ERA_SCENE_INDEX = [
    { id: 'taichung-station', place: 'station', geo: 'GEODATA' },
    // also：同一張地圖的其他地點（鏡位不同）共用這份年代資料
    { id: 'taipei-walls', place: 'beimen', also: ['dongmen', 'nanmen', 'xiaonanmen', 'ximen'], geo: 'TAIPEICITY' },
    // 同一張地圖的第二條時間軸：只列年代（groupsFrom），群組由上一筆建；臺北車站五代站房（2026-11-30 與府城分開）
    { id: 'taipei-station', place: 'taipei', geo: 'TAIPEICITY' },
    // 大稻埕・永樂町 1930 → 今日迪化街（2026-12-04，參考使用者原創《島都物語》的街道還原）
    { id: 'dadaocheng', place: 'dadaocheng', geo: 'DADAOCHENG' },
  ];
  const loaded = window.eraScenes = {};   // place key → 資料

  // 資料檔用同步讀取：app.js 在 defer 腳本裡就開始蓋場景，要在那之前拿到資料。只讀目前城市用到的檔案。
  function load(entry) {
    if (entry.def !== undefined) return entry.def;
    entry.def = null;
    try {
      const x = new XMLHttpRequest(); x.open('GET', `data/eras/${entry.id}.json`, false); x.send();
      if (x.status >= 200 && x.status < 300) entry.def = JSON.parse(x.responseText);
      else console.warn('年代場景讀取失敗', entry.id, x.status);
    } catch (err) { console.warn('年代場景讀取失敗', entry.id, err); }
    if (entry.def) applyPacks(entry.id, entry.def);
    if (entry.def) for (const k of [entry.place, ...(entry.also || [])]) loaded[k] = entry.def;
    return entry.def;
  }

  // ── 外掛場景包：網址 ?pack=名稱（可逗號分隔）讀 packs/<名稱>.json，替同一地點加年代、群組、材質 ──
  // 用途：不公開的專案（影片、委託案）在本機放自己的場景包，公開網站不含任何包的內容（public/packs/ 不進版本控制）。
  // 包格式：{ "target": "<年代資料檔 id>", "materials": {}, "shapes": {}, "groups": {}, "eras": [{ …, "after": "<年代 id>" }] }
  // 年代用 after 指定插在哪個年代後面，沒有就排到同一世界的最後；同 id 的年代會被包取代（沒寫 after 就留在原位）。
  window.eraScenePack = (def, pack) => {
    if (!pack || typeof pack !== 'object') return def;
    for (const k of ['materials', 'shapes', 'groups']) if (pack[k]) def[k] = { ...(def[k] || {}), ...pack[k] };
    for (const era of pack.eras || []) {
      const { after, ...e } = era;
      const old = def.eras.findIndex(x => x.id === e.id); if (old >= 0) def.eras.splice(old, 1);
      let at = after ? def.eras.findIndex(x => x.id === after) + 1 : 0;
      if (!after && old >= 0) at = old;
      else if (!after || at === 0) { at = def.eras.length; for (let i = def.eras.length - 1; i >= 0; i--) if ((def.eras[i].world || 0) === (e.world || 0)) { at = i + 1; break; } }
      def.eras.splice(at, 0, e);
    }
    return def;
  };
  function applyPacks(id, def) {
    const names = (new URLSearchParams(location.search).get('pack') || '').split(',').filter(n => /^[a-z0-9-]{1,40}$/.test(n));
    for (const n of names) {
      try {
        const x = new XMLHttpRequest(); x.open('GET', `packs/${n}.json`, false); x.send();
        if (x.status < 200 || x.status >= 300) { console.warn('場景包讀取失敗', n, x.status); continue; }
        const pack = JSON.parse(x.responseText);
        if (pack.target === id) window.eraScenePack(def, pack);
      } catch (err) { console.warn('場景包讀取失敗', n, err); }
    }
  }

  // ── 水面：可平鋪的波紋法線圖（整數頻率正弦波疊加），全場共用一張，隨行人動畫時間平移 ──
  let waterTex = null;
  function waterNormals(T) {
    if (waterTex) return waterTex;
    const N = 128, H = new Float32Array(N * N), waves = []; let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 28; k++) { const f = 1 + Math.floor(rnd() * (k < 8 ? 3 : 10)), a = rnd() * Math.PI * 2; waves.push([Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), rnd() * 6.28, 1 / (f * .9 + .6)]); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let h = 0; for (const [fx, fy, ph, amp] of waves) h += Math.sin((fx * i + fy * j) / N * Math.PI * 2 + ph) * amp; H[j * N + i] = h; }
    const d = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const hx = H[j * N + (i + 1) % N] - H[j * N + (i - 1 + N) % N], hy = H[((j + 1) % N) * N + i] - H[((j - 1 + N) % N) * N + i], l = Math.hypot(hx * .9, hy * .9, 1), k = (j * N + i) * 4;
      d[k] = (-hx * .9 / l * .5 + .5) * 255; d[k + 1] = (-hy * .9 / l * .5 + .5) * 255; d[k + 2] = (1 / l * .5 + .5) * 255; d[k + 3] = 255;
    }
    waterTex = new T.DataTexture(d, N, N); waterTex.wrapS = waterTex.wrapT = T.RepeatWrapping; waterTex.magFilter = T.LinearFilter; waterTex.minFilter = T.LinearMipmapLinearFilter; waterTex.generateMipmaps = true; waterTex.needsUpdate = true;
    return waterTex;
  }
  // app.js 每次畫行人動畫時呼叫：水波緩緩流動（關掉動態時水面靜止）
  window.eraSceneTick = t => { if (waterTex) waterTex.offset.set(t * .035, t * .021); window.twCrowdTick?.(t); };

  // ── 共用建構器 ──
  function kit(T, def) {
    const mats = new Map(), geos = { box: new T.BoxGeometry(1, 1, 1), ball: new T.SphereGeometry(1, 12, 9), cyl: new T.CylinderGeometry(1, 1, 1, 14) };
    const tex = (name, rx = 1, ry = 1) => { const t = window.streetTexture(name).clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return t; };
    // 材質：'#色碼'、'@材質名'（資料檔 materials 裡定義）、或 { color, tex, repeat, roughness, metalness, opacity, double }
    function mat(spec, extra = {}) {
      if (typeof spec === 'string' && spec[0] === '@') { const named = def.materials?.[spec.slice(1)]; if (!named) console.warn('年代場景：找不到材質', spec); return mat(named || '#888888', extra); }
      const o = typeof spec === 'string' ? { color: spec } : { ...spec };
      Object.assign(o, extra);
      const k = JSON.stringify(o); if (mats.has(k)) return mats.get(k);
      const m = new T.MeshStandardMaterial({ color: o.color || '#ffffff', roughness: o.roughness ?? .85, metalness: o.metalness ?? .03 });
      if (o.tex) m.map = tex(o.tex, ...(o.repeat || [1, 1]));
      // waves：水面波紋（法線圖＋低粗糙度，太陽在波紋上反光）；值是波紋起伏強度
      if (o.waves) { m.normalMap = waterNormals(T); m.normalScale = new T.Vector2(o.waves, o.waves); }
      if (o.opacity !== undefined) { m.transparent = true; m.opacity = o.opacity; }
      if (o.depthWrite === false) m.depthWrite = false;
      if (o.double) m.side = T.DoubleSide;
      // lift：貼地面往鏡頭拉近（polygonOffset），避免與街區地面深度打架（遠景、軟體繪圖時會整片露出底下地面）
      if (o.lift) { m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -o.lift; }
      mats.set(k, m); return m;
    }
    const shape = p => typeof p === 'string' ? (def.shapes?.[p.replace(/^@/, '')] || (console.warn('年代場景：找不到形狀', p), [])) : p;
    const ring = (cx, cz, rx, rz, n = 48, ph = 0) => Array.from({ length: n }, (_, i) => { const a = ph + i / n * Math.PI * 2; return [cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]; });
    const outline = it => it.ring ? ring(it.ring.at[0], it.ring.at[1], ...[].concat(it.ring.r, it.ring.r).slice(0, 2), it.ring.n || 48, it.ring.phase || 0)
      : it.rect ? (([x, z], [w, d]) => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]])(it.rect.at, it.rect.size) : shape(it.points);
    function mesh(g, geo, m, x, y, z) { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; }
    function box(g, m, x, y, z, w, h, d, yaw = 0) { const o = mesh(g, geos.box, m, x, y, z); o.scale.set(w, h, d); o.rotation.y = yaw; return o; }
    function cyl(g, m, x, y, z, r, h) { const o = mesh(g, geos.cyl, m, x, y, z); o.scale.set(r, h, r); return o; }
    function surface(g, pts, y, m, period = 4) {
      const ids = T.ShapeUtils.triangulateShape(pts.map(p => new T.Vector2(...p)), []), pos = [], uv = [];
      for (const t of ids) for (const i of [t[2], t[1], t[0]]) { pos.push(pts[i][0], y, pts[i][1]); uv.push(pts[i][0] / period, pts[i][1] / period); }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
      const o = new T.Mesh(geo, m); o.receiveShadow = true; g.add(o); return o;
    }
    const facades = new Map();
    function facade(wall, kind) {
      const k = wall + kind; if (facades.has(k)) return facades.get(k);
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
      x.fillStyle = wall; x.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 900; i++) { x.fillStyle = Math.random() > .5 ? '#00000010' : '#ffffff14'; x.fillRect(Math.random() * 128, Math.random() * 128, 3, 2); }
      if (kind === 'glass') { x.fillStyle = '#3d5257'; x.fillRect(0, 22, 128, 84); x.fillStyle = '#c9cfc9'; for (let i = 0; i < 128; i += 32) x.fillRect(i, 22, 3, 84); x.fillRect(0, 104, 128, 6); }
      else if (kind === 'plain') { /* 素牆 */ }
      else { x.fillStyle = '#e9e2d0'; x.fillRect(26, 26, 76, 66); x.fillStyle = '#3e4647'; x.fillRect(31, 31, 66, 56); x.fillStyle = '#d8d2c2'; x.fillRect(62, 31, 4, 56); x.fillStyle = '#ffffff30'; x.fillRect(31, 31, 30, 10); }
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 16;
      const m = new T.MeshStandardMaterial({ map: t, roughness: .8 }); facades.set(k, m); return m;
    }
    const leafCache = {};
    const leaf = palm => leafCache[palm] ||= new T.MeshLambertMaterial({ map: window.streetTexture('leaves'), alphaTest: .37, color: palm ? '#9fb07a' : '#d6e0c2', side: T.DoubleSide });

    // 每種圖項：(群組, 圖項) → 加進群組。座標都是「場景本地公尺」[x, z]，y 朝上。
    const B = {
      surface(g, it) { return surface(g, outline(it), it.y ?? .16, mat(it.mat || '#999999'), it.period ?? 4); },
      building(g, it) {
        const [x, z] = it.at, [w, d, h] = it.size, yaw = it.yaw || 0;
        const geo = new T.BoxGeometry(w, h, d), uv = geo.attributes.uv, span = [d, d, w, w, w, w], tall = [h, h, d, d, h, h];
        for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * span[f] / 3.6, uv.getY(i) * tall[f] / 3.3); }
        const wm = facade(it.wall || '#d6d0c2', it.kind || 'win'), rm = mat(it.roof || '#77746c');
        const b = new T.Mesh(geo, [wm, wm, rm, rm, wm, wm]); b.position.set(x, h / 2 + .05, z); b.rotation.y = yaw; b.castShadow = b.receiveShadow = true; g.add(b);
        if (it.cornice !== false) box(g, mat('#e2dccd'), x, h + .2, z, w + .5, .4, d + .5, yaw);
      },
      sign(g, it) {
        const text = it.text, color = it.color || '#1f2422', [x, z] = it.at;
        const c = document.createElement('canvas'); c.width = 64; c.height = 64 * text.length; const k = c.getContext('2d');
        k.fillStyle = color; k.fillRect(0, 0, c.width, c.height); k.fillStyle = it.ink || '#f3ecd8'; k.font = 'bold 48px "Noto Serif TC",serif'; k.textAlign = 'center'; k.textBaseline = 'middle';
        [...text].forEach((ch, i) => k.fillText(ch, 32, 32 + i * 64));
        const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const face = new T.MeshStandardMaterial({ map: t }), side = mat(color);
        const o = new T.Mesh(new T.BoxGeometry(1.3, it.h, .3), [side, side, side, side, face, face]);
        o.position.set(x, it.y, z); o.rotation.y = it.yaw || 0; o.castShadow = true; g.add(o);
      },
      car(g, it) {
        const [x, z] = it.at, yaw = it.yaw || 0, bus = !!it.bus, L = bus ? 10 : 4.3, W = bus ? 2.5 : 1.75;
        box(g, mat({ color: it.color || '#3a3f44', roughness: .4, metalness: .25 }), x, bus ? 1.6 : .62, z, W, bus ? 2.6 : .62, L, yaw);
        const cab = box(g, mat({ color: bus ? '#e9e4d6' : '#2c3438', roughness: .3, metalness: .2 }), x, bus ? 3.05 : 1.15, z, W * .94, bus ? .35 : .5, bus ? L * .98 : L * .52, yaw);
        if (!bus) cab.position.add(new T.Vector3(Math.sin(yaw) * -.2, 0, Math.cos(yaw) * -.2));
        for (const s of [-1, 1]) for (const f of [-1, 1]) { const w = new T.Mesh(geos.cyl, mat('#1d1d1d')); w.scale.set(.34, .22, .34); w.rotation.z = Math.PI / 2; w.position.set(x + Math.cos(yaw) * s * W * .48 + Math.sin(yaw) * f * L * .32, .34, z - Math.sin(yaw) * s * W * .48 + Math.cos(yaw) * f * L * .32); g.add(w); }
      },
      tree(g, it) {
        const s = it.scale ?? 1, palm = !!it.palm;
        for (const [x, z] of it.points || [it.at]) {
          cyl(g, mat('#6d5d47'), x, (palm ? 3.5 : 1.8) * s, z, .16 * s, (palm ? 7 : 3.6) * s);
          for (let i = 0; i < (palm ? 8 : 14); i++) { const a = i * 2.4, r = palm ? 1.6 * s : Math.sqrt((i + .5) / 14) * 1.9 * s, p = new T.Mesh(new T.PlaneGeometry(2.6 * s, 2.4 * s), leaf(palm)); p.position.set(x + Math.cos(a) * r, (palm ? 7 : 4.4 + Math.sin(i) * .6) * s, z + Math.sin(a) * r); p.rotation.set(palm ? -.7 : 0, a, 0); p.castShadow = true; g.add(p); }
        }
      },
      statue(g, it) {
        const [x, z] = it.at, h = it.h ?? 7, base = mat(it.base || '#e5e0d4'), b = mat({ color: it.bronze || '#3b3a35', roughness: .45, metalness: .5 });
        box(g, base, x, .45, z, 3.2, .9, 3.2); box(g, base, x, .9 + h * .26, z, 1.7, h * .52, 1.7);
        cyl(g, b, x, .9 + h * .52 + h * .17, z, .42, h * .34); const head = mesh(g, geos.ball, b, x, .9 + h * .9, z); head.scale.setScalar(.32);
      },
      // 六角（或 n 角）噴水池：池緣、水面、水柱
      fountain(g, it) {
        const [hx, hz] = it.at, r = it.r ?? 3.9, n = it.sides ?? 6, y = it.y ?? .24, rimH = it.rim ?? .45;
        const rimShape = new T.Shape(ring(hx, hz, r, r, n, Math.PI / n).map(p => new T.Vector2(p[0], -p[1])));
        const rg = new T.ExtrudeGeometry(rimShape, { depth: rimH, bevelEnabled: false }); rg.rotateX(-Math.PI / 2);
        const o = new T.Mesh(rg, mat(it.stone || '#ece7dc')); o.position.y = y; o.castShadow = o.receiveShadow = true; g.add(o);
        surface(g, ring(hx, hz, r - .5, r - .5, n, Math.PI / n), y + rimH + .02, mat({ color: it.water || '#6fa4b4', roughness: .08, metalness: .1 }), 2);
        if (it.jet !== false) cyl(g, mat({ color: '#e9f2f2', opacity: .55 }), hx, 1.4, hz, .12, 1.5);
      },
      box(g, it) { const [x, z] = it.at, [w, h, d] = it.size; box(g, mat(it.mat || '#cccccc'), x, it.y ?? h / 2, z, w, h, d, it.yaw || 0); },
      cylinder(g, it) { const [x, z] = it.at; cyl(g, mat(it.mat || '#cccccc'), x, it.y ?? it.h / 2, z, it.r, it.h); },
      // 鷹架：外框線、四面防塵網
      scaffold(g, it) {
        const [X0, Z0] = it.min, [X1, Z1] = it.max, H = it.h, pos = [], add = (a, b) => pos.push(...a, ...b);
        for (let y = 0; y <= H; y += 2.4) { add([X0, y, Z0], [X1, y, Z0]); add([X0, y, Z1], [X1, y, Z1]); add([X0, y, Z0], [X0, y, Z1]); add([X1, y, Z0], [X1, y, Z1]); }
        for (let x = X0; x <= X1; x += 3) for (const z of [Z0, Z1]) add([x, 0, z], [x, H, z]);
        for (let z = Z0; z <= Z1; z += 3) for (const x of [X0, X1]) add([x, 0, z], [x, H, z]);
        for (let x = X0; x < X1; x += 6) for (const z of [Z0, Z1]) add([x, 0, z], [x + 6, H * .5, z]);
        const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        g.add(new T.LineSegments(lg, new T.LineBasicMaterial({ color: it.color || '#c9cdca', transparent: true, opacity: .8 })));
        if (it.net === false) return;
        const netM = new T.MeshStandardMaterial({ color: it.net || '#6f8a7a', transparent: true, opacity: .5, side: T.DoubleSide, depthWrite: false });
        for (const [w, x, z, ry] of [[X1 - X0, (X0 + X1) / 2, Z1 + .1, 0], [X1 - X0, (X0 + X1) / 2, Z0 - .1, 0], [Z1 - Z0, X0 - .1, (Z0 + Z1) / 2, Math.PI / 2], [Z1 - Z0, X1 + .1, (Z0 + Z1) / 2, Math.PI / 2]]) {
          const net = new T.Mesh(new T.PlaneGeometry(w, H * .62), netM); net.position.set(x, H * .31, z); net.rotation.y = ry; g.add(net);
        }
      },
      // 臺中驛站房（landmark.js makeStation）：放在場景原點、與本地座標同向
      station(g, it) { const o = window.makeStation(T, !!it.modern, { elevated: it.elevated }); g.add(o); },
      // 臺北車站歷代站房（taipei-station.js，gen 1–5）：原本畫在臺北站前地圖的本地座標，at 為那張地圖原點在本場景的位置
      tpstation(g, it) { if (!window.addTaipeiStation) return; const h = new T.Group(); h.position.set(it.at[0], 0, it.at[1]); window.addTaipeiStation(T, h, it.gen === 5, it.gen); g.add(h); },
      // GLB 模型（Blender 匯出）：at 為底面中心，yaw 為弧度、scale 倍率。非同步載入，載完才出現。
      model(g, it) {
        if (!T.GLTFLoader) { console.warn('年代場景：沒有 GLTFLoader（gltf-loader.js）'); return; }
        const holder = new T.Group(); holder.name = it.name || it.url; holder.position.set(it.at[0], it.y || 0, it.at[1]); holder.rotation.y = it.yaw || 0; holder.scale.setScalar(it.scale ?? 1); g.add(holder);
        new T.GLTFLoader().load(it.url, gl => { gl.scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); holder.add(gl.scene); window.dispatchEvent(new Event('era-scene-model')); }, undefined, err => console.warn('年代場景：模型載入失敗', it.url, err));
      },
      // 城牆：沿 path 的連續牆段（每段一個量體）＋頂上雉堞（InstancedMesh），h 高、w 厚
      wall(g, it) {
        const P = it.closed ? [...shape(it.points), shape(it.points)[0]] : shape(it.points), h = it.h ?? 5, w = it.w ?? 4, m = mat(it.mat || '#9a917f'), cm = mat(it.cap || it.mat || '#857c6c');
        const step = it.merlon ?? 2.2, mer = [];
        for (let i = 0; i < P.length - 1; i++) {
          const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < .1) continue;
          const yaw = -Math.atan2(bz - az, bx - ax), nx = -(bz - az) / L, nz = (bx - ax) / L;
          box(g, m, (ax + bx) / 2, h / 2, (az + bz) / 2, L + w * .6, h, w, yaw);
          for (let s = step / 2; s < L; s += step) for (const side of [-1, 1]) mer.push([ax + (bx - ax) * s / L + nx * side * (w / 2 - .25), az + (bz - az) * s / L + nz * side * (w / 2 - .25), yaw]);
        }
        if (it.crenel === false || !mer.length) return;
        const im = new T.InstancedMesh(geos.box, cm, mer.length), o = new T.Object3D();
        mer.forEach(([x, z, yaw], i) => { o.position.set(x, h + .45, z); o.rotation.set(0, yaw, 0); o.scale.set(step * .55, .9, .45); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
        im.castShadow = im.receiveShadow = true; g.add(im);
      },
      // 帶狀路面：沿 points 的寬 w 色帶（三線道、護城河、舊路）
      strip(g, it) {
        const P = shape(it.points), hw = (it.w ?? 8) / 2, y = it.y ?? .12, pos = [], uv = [], per = it.period ?? 4;
        for (let i = 0; i < P.length - 1; i++) {
          const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < .1) continue;
          const nx = -(bz - az) / L * hw, nz = (bx - ax) / L * hw, q = [[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz]];
          for (const k of [0, 2, 1, 0, 3, 2]) { pos.push(q[k][0], y, q[k][1]); uv.push(q[k][0] / per, q[k][1] / per); }
        }
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
        const o = new T.Mesh(geo, mat(it.mat || '#999999', { double: true })); o.receiveShadow = true; g.add(o);
      },
      // 鐵道：沿 points 的道碴帶＋鋼軌＋枕木（InstancedMesh）；tracks 股數、spacing 股距（公尺），一次繪製
      rail(g, it) {
        const P = shape(it.points), n = it.tracks ?? 1, sp = it.spacing ?? 4.5, y = it.y ?? .2;
        const offsets = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * sp);
        B.strip(g, { points: P, w: n * sp + 1.6, y, mat: it.ballast || { color: '#8d877b', tex: 'gravel', roughness: .95, lift: 5 } });
        const rails = [], ties = [];
        for (let i = 0; i < P.length - 1; i++) {
          const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < .1) continue;
          const ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz, nz = ux, yaw = -Math.atan2(uz, ux);
          for (const o of offsets) {
            for (const r of [-.72, .72]) rails.push([(ax + bx) / 2 + nx * (o + r), (az + bz) / 2 + nz * (o + r), L + .05, yaw]);
            for (let t = .35; t < L; t += .7) ties.push([ax + ux * t + nx * o, az + uz * t + nz * o, yaw]);
          }
        }
        const o = new T.Object3D();
        const railM = new T.InstancedMesh(geos.box, mat({ color: '#5b5752', roughness: .45, metalness: .6 }), rails.length);
        rails.forEach(([x, z, L, yaw], i) => { o.position.set(x, y + .2, z); o.rotation.set(0, yaw, 0); o.scale.set(L, .14, .09); o.updateMatrix(); railM.setMatrixAt(i, o.matrix); });
        const tieM = new T.InstancedMesh(geos.box, mat({ color: it.tie || '#5e4a38', roughness: .95 }), ties.length);
        ties.forEach(([x, z, yaw], i) => { o.position.set(x, y + .08, z); o.rotation.set(0, yaw, 0); o.scale.set(.24, .12, 2.5); o.updateMatrix(); tieM.setMatrixAt(i, o.matrix); });
        railM.receiveShadow = tieM.receiveShadow = true; g.add(railM, tieM);
      },
      // 街屋群：多邊形輪廓擠出（[{ p: [[x,z]…], h, c? }]），全部合成一個網格；立面用 facade 窗格，屋頂另一材質
      blocks(g, it) {
        const pos = [], uv = [], rpos = [];
        for (const b of it.list) {
          const P = b.p, h = b.h, n = P.length;
          for (let i = 0; i < n; i++) {
            const [ax, az] = P[i], [bx, bz] = P[(i + 1) % n], L = Math.hypot(bx - ax, bz - az); if (L < .05) continue;
            for (const [x, yy, z, u, v] of [[ax, 0, az, 0, 0], [bx, 0, bz, L, 0], [bx, h, bz, L, h], [ax, 0, az, 0, 0], [bx, h, bz, L, h], [ax, h, az, 0, h]]) { pos.push(x, yy, z); uv.push(u / 3.6, v / 3.3); }
          }
          const ids = T.ShapeUtils.triangulateShape(P.map(q => new T.Vector2(...q)), []);
          for (const t of ids) for (const i of [t[2], t[1], t[0]]) rpos.push(P[i][0], h, P[i][1]);
        }
        // 牆面法線朝外：輪廓順序不一定，用雙面材質避免背面消失
        const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); wg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); wg.computeVertexNormals();
        const wm = facade(it.wall || '#d9cfbb', it.kind || 'win').clone(); wm.side = T.DoubleSide;
        const w = new T.Mesh(wg, wm); w.name = 'eraBlocks'; w.castShadow = w.receiveShadow = true; g.add(w);
        const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute(rpos, 3)); rg.computeVertexNormals();
        const r = new T.Mesh(rg, mat({ color: it.roof || '#8a7f72', double: true })); r.castShadow = r.receiveShadow = true; g.add(r);
      },
      // 用目前街區地圖（例：TAIPEICITY）的 OSM 輪廓蓋「降層」的舊街屋：center/r 範圍、面積上下限、高度區間 h、skip 矩形 [x0,z0,x1,z1]、part [第幾份, 共幾份] 分色；
      // split [面寬, 進深]：超過 maxArea 的今日大樓輪廓切成小街屋（不給就略過）
      osmtown(g, it) {
        const lineDist = (c, L) => Math.min(...L.slice(1).map((b, i) => { const a = L[i], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((c[0] - a[0]) * dx + (c[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(c[0] - a[0] - t * dx, c[1] - a[1] - t * dz); }));
        const map = window[it.map || 'TAIPEICITY']; if (!map) return;
        const hs = n => ((Math.sin(n * 12.9898) * 43758.5453) % 1 + 1) % 1, [k, of] = it.part || [0, 1], list = [];
        map.buildings.forEach((b, i) => {
          if (i % of !== k) return;
          const P = b.points, c = P.reduce((a, q) => [a[0] + q[0] / P.length, a[1] + q[1] / P.length], [0, 0]);
          if (Math.hypot(c[0] - it.center[0], c[1] - it.center[1]) > it.r) return;
          const A = Math.abs(P.reduce((a, q, j) => { const r = P[(j + 1) % P.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0) / 2);
          if (A < (it.minArea ?? 0)) return;
          if ((it.skip || []).some(([x0, z0, x1, z1]) => c[0] > x0 && c[0] < x1 && c[1] > z0 && c[1] < z1)) return;
          // avoid：[{ points, w }] 沿線 w 寬的帶狀範圍（例：高架引道）不蓋，輪廓任一角或中心進到帶內就略過（場景品質關卡抓到街屋穿過忠孝橋引道）
          if ((it.avoid || []).some(a => [c, ...P].some(q => lineDist(q, a.points) < a.w / 2))) return;
          const hgt = n => it.cap ? Math.min(it.cap, b.height || 10) : it.h[0] + hs(n) * (it.h[1] - it.h[0]);   // cap：用 OSM 實際樓高，但不超過該年代上限
          if (A > (it.maxArea ?? 1e9)) {
            // 今日的大樓輪廓：有 split 就切成舊式小街屋（沿最長邊排成 面寬×進深 的格子，只留落在輪廓內的格），沒有就略過
            if (!it.split) return;
            let ux = 1, uz = 0, best = 0;
            for (let j = 0; j < P.length; j++) { const a = P[j], q = P[(j + 1) % P.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L > best) { best = L; ux = (q[0] - a[0]) / L; uz = (q[1] - a[1]) / L; } }
            const [fw, fd] = it.split, U = P.map(q => q[0] * ux + q[1] * uz), V = P.map(q => -q[0] * uz + q[1] * ux);
            const u0 = Math.min(...U), u1 = Math.max(...U), v0 = Math.min(...V), v1 = Math.max(...V);
            const inside = (x, z) => { let k = false; for (let j = 0, m = P.length - 1; j < P.length; m = j++) { const a = P[j], q = P[m]; if ((a[1] > z) !== (q[1] > z) && x < (q[0] - a[0]) * (z - a[1]) / (q[1] - a[1]) + a[0]) k = !k; } return k; };
            const toXZ = (u, v) => [u * ux - v * uz, u * uz + v * ux];
            let n = +b.id % 9973 || i;
            for (let v = v0 + .6; v + fd * .6 < v1; v += fd + .8) for (let u = u0 + .6; u + fw * .6 < u1; u += fw + .3) {
              const w = Math.min(fw, u1 - u - .6), d = Math.min(fd, v1 - v - .6), cc = toXZ(u + w / 2, v + d / 2);
              if (!inside(cc[0], cc[1]) || hs(++n) < .12) continue;
              list.push({ p: [toXZ(u, v), toXZ(u + w, v), toXZ(u + w, v + d), toXZ(u, v + d)], h: hgt(n) });
            }
            return;
          }
          list.push({ p: P, h: hgt(+b.id % 9973 || i) });
        });
        B.blocks(g, { list, wall: it.wall, roof: it.roof, kind: it.kind });
      },
      // 人群：在 rect（{ at, size }）或 points 附近隨機站立的路人（身體＋頭，InstancedMesh），colors 是該年代服裝色盤
      crowd(g, it) {
        let seed = it.seed ?? 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        const spots = it.points || Array.from({ length: it.count ?? 40 }, () => [it.rect.at[0] + (rnd() - .5) * it.rect.size[0], it.rect.at[1] + (rnd() - .5) * it.rect.size[1]]);
        const cols = it.colors || ['#3b3f45', '#e8e1d2', '#5d6b78', '#8a6d4e', '#2f3a34'], o = new T.Object3D(), c = new T.Color(), N = spots.length;
        // 上身（彩色、略扁）＋雙腿（深色）＋頭：三個 InstancedMesh，遠看像人而不是柱子
        const body = new T.InstancedMesh(geos.cyl, new T.MeshStandardMaterial({ roughness: .85 }), N), legs = new T.InstancedMesh(geos.cyl, new T.MeshStandardMaterial({ roughness: .9 }), N), head = new T.InstancedMesh(geos.ball, mat('#c9a58a'), N);
        spots.forEach(([x, z], i) => {
          const hgt = 1.55 + rnd() * .25, yaw = rnd() * Math.PI * 2, col = cols[Math.floor(rnd() * cols.length)];
          o.rotation.set(0, yaw, 0);
          o.position.set(x, hgt * .7, z); o.scale.set(.2, hgt * .36, .13); o.updateMatrix(); body.setMatrixAt(i, o.matrix); body.setColorAt(i, c.set(col));
          o.position.set(x, hgt * .26, z); o.scale.set(.13, hgt * .52, .09); o.updateMatrix(); legs.setMatrixAt(i, o.matrix); legs.setColorAt(i, c.set(rnd() < .7 ? '#2a2c30' : col).multiplyScalar(.8));
          o.position.set(x, hgt * .94, z); o.scale.setScalar(.11); o.updateMatrix(); head.setMatrixAt(i, o.matrix);
        });
        body.castShadow = legs.castShadow = head.castShadow = true; g.add(body, legs, head);
        // 共用換裝行人（src/shared/legacy-crowd.js）載入後接手：這三組色塊收起，換成依年代穿衣、會動的素體行人
        const job = ['era', g, it, [body, legs, head], spots];
        if (window.twCrowd) window.twCrowd.era(...job.slice(1)); else (window.__twCrowdQueue = window.__twCrowdQueue || []).push(job);
      },
      // 立面店屋（shophouse.js）：list [{ p: 四邊形（第 0 邊臨街）, floors, finish: brick|tile|plaster, arcade, sign, balcony }]，modern 今世界配色。
      // 一棟一個 Group 太多 draw call：建完依材質合併成幾個網格（招牌各自一張貼圖，不合併）
      shophouses(g, it) {
        if (!window.makeShopHouse) return;
        const merged = new Map();   // 招牌材質各棟獨立，自成一組
        it.list.forEach((b, i) => {
          const h = window.makeShopHouse(T, { id: (it.seed || 'sh') + i, points: b.p }, { floors: b.floors || 2, finish: b.finish, arcade: b.arcade ?? 0, sign: b.sign || '', balcony: !!b.balcony, front: 0, parapet: b.parapet, parapetColor: b.parapetColor, awning: b.awning }, !!it.modern);
          h.traverse(o => {
            if (!o.isMesh) return;
            if (!merged.has(o.material)) merged.set(o.material, []);
            merged.get(o.material).push(o.geometry);
          });
        });
        for (const [m, list] of merged) {
          const names = ['position', 'normal', 'color', 'uv'].filter(k => list.every(x => x.attributes[k])), arr = {};
          for (const k of names) { const size = list[0].attributes[k].itemSize, total = list.reduce((a, x) => a + x.attributes[k].array.length, 0), A = new Float32Array(total); let o = 0; for (const x of list) { A.set(x.attributes[k].array, o); o += x.attributes[k].array.length; } arr[k] = new T.Float32BufferAttribute(A, size); }
          const geo = new T.BufferGeometry(); for (const k of names) geo.setAttribute(k, arr[k]); geo.computeBoundingSphere();
          const mesh = new T.Mesh(geo, m); mesh.castShadow = mesh.receiveShadow = true; mesh.name = 'eraShophouses'; g.add(mesh);
          list.forEach(x => x.dispose());
        }
      },
      // 廟（閩南式，依霞海城隍廟）：at、size [寬, 深]（主殿）、yaw（正面朝本地 −z）；前拜殿＋後正殿兩落燕尾脊（後落較高），
      // side（−1／1）在一側加偏殿與過水廊，屋脊中央塔形脊飾、兩端雙龍（積木示意）
      temple(g, it) {
        const [x, z] = it.at, [w, d] = it.size, yaw = it.yaw || 0;
        const o = new T.Group(); o.position.set(x, 0, z); o.rotation.y = yaw; g.add(o);
        const wallM = mat(it.wall || { color: '#a9483a', tex: 'brick', roughness: .9 }), roofM = mat(it.roof || { color: '#b8553a', roughness: .8, double: true }), ridgeM = mat(it.ridge || '#8c3b2c'),
          trimM = mat('#d8c48a'), dragonM = mat('#4f7f62'), woodM = mat('#6a2a22'), darkM = mat('#2a1c18'), stoneM = mat('#bdb7aa');
        // 兩坡頂（屋脊沿 x），r 是兩端起翹
        function roof(x0, x1, z0, z1, eave, rh, ov = .6) {
          const W0 = x0 - ov, W1 = x1 + ov, Zf = z0 - ov, Zb = z1 + ov, zm = (z0 + z1) / 2, top = eave + rh, P = [];
          const quad = (a, b, c, e) => P.push(...a, ...b, ...c, ...a, ...c, ...e);
          quad([W0, eave, Zf], [W1, eave, Zf], [W1, top, zm], [W0, top, zm]); quad([W1, eave, Zb], [W0, eave, Zb], [W0, top, zm], [W1, top, zm]);
          const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.computeVertexNormals();
          const r = new T.Mesh(geo, roofM); r.castShadow = r.receiveShadow = true; o.add(r);
          return { W0, W1, zm, top };
        }
        // 燕尾脊：中段略彎、兩端往上翹出屋面
        function ridge(R, big) {
          const L = R.W1 - R.W0, cx = (R.W0 + R.W1) / 2;
          box(o, ridgeM, cx, R.top + .35, R.zm, L * .7, .5, .45); box(o, trimM, cx, R.top + .62, R.zm, L * .66, .08, .5);
          for (const s of [-1, 1]) {
            const a = box(o, ridgeM, cx + s * L * .38, R.top + .55, R.zm, L * .16, .42, .4); a.rotation.z = s * .22;
            const t = box(o, ridgeM, cx + s * (L / 2 + .2), R.top + 1.05, R.zm, 1.6, .26, .3); t.rotation.z = s * .7;
            if (big) { const dg = box(o, dragonM, cx + s * L * .2, R.top + 1.15, R.zm, 1.1, .5, .22); dg.rotation.z = -s * .35; }
          }
          if (big) { cyl(o, mat('#c9a44a'), cx, R.top + 1.3, R.zm, .22, 1.6); box(o, mat('#c9a44a'), cx, R.top + 2.2, R.zm, .18, .5, .18); }
        }
        const H = it.h ?? 4.2, front = -d / 2;
        box(o, stoneM, 0, .15, 0, w + .8, .3, d + .8);
        // 前拜殿：開敞正面（深色門扇三開間、紅柱、燈籠）
        box(o, wallM, -w / 2 + .45, H / 2 + .3, front + 3, .9, H, 6); box(o, wallM, w / 2 - .45, H / 2 + .3, front + 3, .9, H, 6);
        box(o, darkM, 0, H / 2 + .3, front + 1.6, w - 1.8, H, .2);
        for (const u of [-1, 1]) cyl(o, woodM, u * w * .2, H / 2 + .3, front + .5, .18, H);
        for (let k = -2; k <= 2; k++) { cyl(o, mat('#c8402e'), k * w * .17, H - .4, front + .3, .22, .45); }
        const R1 = roof(-w / 2, w / 2, front, front + 6, H + .3, 2.2); ridge(R1, true);
        // 後正殿：較高、較寬
        box(o, wallM, 0, (H + 1) / 2 + .3, front + 6 + (d - 6) / 2, w, H + 1, d - 6);
        const R2 = roof(-w / 2 - .3, w / 2 + .3, front + 6, d / 2, H + 1.3, 2.8); ridge(R2, true);
        if (it.text) B.sign(o, { text: it.text, at: [0, front + .15], y: H - .9, h: 2.2, yaw: 0, color: '#1e2a2a', ink: '#e8c46a' });
        // 偏殿與過水廊
        if (it.side) {
          const s = it.side, sw = it.sideW ?? 5, sx = s * (w / 2 + sw / 2 + .2);
          box(o, mat('#e6ddcc'), sx, (H - .5) / 2, front + d * .425, sw, H - .5, d * .85);
          box(o, darkM, sx, 1.3, front - .05, sw * .55, 2.6, .1);
          const R3 = roof(sx - sw / 2, sx + sw / 2, front, front + d * .85, H - .5, 1.6, .4); box(o, ridgeM, sx, R3.top + .2, R3.zm, sw * .9, .35, .3);
          if (it.sideText) box(o, mat('#9a1f1a'), sx, H + 1.1, front - .25, sw + 2, 1.2, .2);
        }
      },
      // 大棚建築（市場、倉庫）：at、size [寬, 深, 牆高]、yaw；兩坡頂沿長邊，頂上一條通風高窗（越屋頂）
      hall(g, it) {
        const [x, z] = it.at, [w, d, h] = it.size, yaw = it.yaw || 0, rh = it.rh ?? w * .22;
        const o = new T.Group(); o.position.set(x, 0, z); o.rotation.y = yaw; g.add(o);
        const wm = facade(it.wall || '#b7735a', it.kind || 'win').clone(); wm.side = T.DoubleSide;
        const body = new T.Mesh(geos.box, wm); body.position.set(0, h / 2, 0); body.scale.set(w, h, d); body.castShadow = body.receiveShadow = true; o.add(body);
        const roofM = mat(it.roof || { color: '#6d6158', roughness: .85, double: true });
        const gable = (W, D, y, R, m) => {
          const P = [], half = W / 2, quad = (a, b, c, e) => P.push(...a, ...b, ...c, ...a, ...c, ...e);
          quad([-half, y, -D / 2], [0, y + R, -D / 2], [0, y + R, D / 2], [-half, y, D / 2]);
          quad([half, y, D / 2], [0, y + R, D / 2], [0, y + R, -D / 2], [half, y, -D / 2]);
          P.push(-half, y, -D / 2, half, y, -D / 2, 0, y + R, -D / 2, half, y, D / 2, -half, y, D / 2, 0, y + R, D / 2);
          const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.computeVertexNormals();
          const r = new T.Mesh(geo, m); r.castShadow = r.receiveShadow = true; o.add(r);
        };
        gable(w + 1.4, d + 1.4, h, rh, roofM);
        if (it.clerestory !== false) { box(o, wm, 0, h + rh * .78, 0, w * .3, 1.4, d * .9); gable(w * .38, d * .92, h + rh * .78 + .7, rh * .32, roofM); }
        if (it.text) B.sign(o, { text: it.text, at: [0, -d / 2 - .3], y: h - 1.2, h: 2.6, yaw: 0, color: it.signColor || '#2a2420', ink: '#efe3c4' });
      },
      // 清末閩南街屋（1884 南街、建昌街、後街的臨街店屋）：list 每筆 { at:[臨街中點], yaw（本地 +z 朝屋內）, w 面寬, d 進深, f 層數 1／2,
      //   wall 'brick'|'lime', sign 店號索引（-1 無）, open 店面開門, swallow 燕尾脊, goods 'tea'|'sack'|'' }。
      // 前落：簷廊（木柱、出簷）＋木板店門＋店號匾＋燈籠，兩層的二樓木格窗；進深夠就加天井、過水廊與後落。全部依材質合併成少數幾個網格。
      qingshops(g, it) {
        const buf = new Map(), add = (m, pos, uv) => { if (!buf.has(m)) buf.set(m, { p: [], u: [] }); const b = buf.get(m); b.p.push(...pos); b.u.push(...uv); };
        // 店面圖集（1024×1024）：木板門、開店內景、二樓木格窗、竹簾、十六塊店號匾
        const NAMES = ['福隆號', '瑞興', '合春', '益源', '泉利', '協和', '金順', '長發', '源記', '茂盛', '德和', '寶泰', '南北貨', '茶行', '米行', '藥材'];
        const c = document.createElement('canvas'); c.width = c.height = 1024; const k = c.getContext('2d');
        const R = { door: [0, 0, 512, 256], shop: [512, 0, 512, 256], win: [0, 256, 256, 192], blind: [256, 256, 256, 192] };
        k.fillStyle = '#4a3324'; k.fillRect(0, 0, 512, 256);
        for (let i = 0; i < 512; i += 26) { k.fillStyle = i % 52 ? '#3b2819' : '#55392a'; k.fillRect(i, 0, 22, 256); k.fillStyle = '#2a1c14'; k.fillRect(i + 22, 0, 4, 256); }
        k.fillStyle = '#2a1c14'; k.fillRect(0, 0, 512, 10); k.fillRect(0, 246, 512, 10);
        k.fillStyle = '#1d1712'; k.fillRect(512, 0, 512, 256); k.fillStyle = '#3d2c20'; k.fillRect(512, 150, 512, 106);
        for (let i = 0; i < 9; i++) { k.fillStyle = ['#8a6b3e', '#b49562', '#6f5a3a', '#a37a4a'][i % 4]; k.fillRect(530 + i * 54, 60 + (i % 3) * 12, 40, 90 - (i % 3) * 12); }
        k.fillStyle = '#5a3d2b'; k.fillRect(512, 0, 16, 256); k.fillRect(1008, 0, 16, 256); k.fillRect(512, 0, 512, 14);
        k.fillStyle = '#4b3526'; k.fillRect(0, 256, 256, 192); k.fillStyle = '#20160f'; k.fillRect(24, 278, 208, 150);
        k.fillStyle = '#6a4a34'; for (let i = 0; i <= 6; i++) k.fillRect(21 + i * 34.6, 278, 6, 150);
        for (let j = 0; j <= 4; j++) k.fillRect(24, 275 + j * 37.5, 208, 6);
        k.fillStyle = '#b89a62'; k.fillRect(256, 256, 256, 192); for (let i = 256; i < 448; i += 7) { k.fillStyle = '#9a7c48'; k.fillRect(256, i, 256, 2); }
        k.fillStyle = '#5a3d2b'; k.fillRect(256, 256, 256, 10); k.fillRect(256, 438, 256, 10);
        NAMES.forEach((t, i) => {
          const x = (i % 4) * 256, y = 512 + Math.floor(i / 4) * 128;
          k.fillStyle = '#2a2420'; k.fillRect(x, y, 256, 128); k.fillStyle = '#6b4a2a'; k.fillRect(x, y, 256, 8); k.fillRect(x, y + 120, 256, 8);
          k.fillStyle = '#e2c06e'; k.font = 'bold 74px "Noto Serif TC",serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(t, x + 128, y + 66, 236);
        });
        const at = new T.CanvasTexture(c); at.colorSpace = T.SRGBColorSpace; at.anisotropy = 8;
        const frontM = new T.MeshStandardMaterial({ map: at, roughness: .85 });
        // 紅瓦：一溝一溝順著坡往下
        const rc = document.createElement('canvas'); rc.width = rc.height = 128; const r = rc.getContext('2d');
        r.fillStyle = '#9c4a35'; r.fillRect(0, 0, 128, 128);
        for (let i = 0; i < 128; i += 16) { r.fillStyle = '#b25a40'; r.fillRect(i + 3, 0, 9, 128); r.fillStyle = '#7d3627'; r.fillRect(i + 13, 0, 3, 128); }
        for (let j = 0; j < 128; j += 21) { r.fillStyle = '#00000022'; r.fillRect(0, j, 128, 3); }
        const rt = new T.CanvasTexture(rc); rt.colorSpace = T.SRGBColorSpace; rt.wrapS = rt.wrapT = T.RepeatWrapping; rt.anisotropy = 8;
        const roofM = new T.MeshStandardMaterial({ map: rt, roughness: .82, side: T.DoubleSide });
        const D2 = { double: true }, brickM = mat({ color: '#f4e2d6', tex: 'brick' }, D2), limeM = mat('#e4dbc8', D2), baseM = mat('#a39d90', D2), woodM = mat('#5a3d2b', D2), ridgeM = mat('#8a3d2c', D2), lampM = mat({ color: '#c8402e', roughness: .5 }, D2),
          teaM = mat('#a9875a', D2), sackM = mat('#d4c6a4', D2), pitM = mat('#6f6a60', D2), redM = mat({ color: '#e8b8a0', tex: 'brick' }, D2), trimM = mat('#ece4d2', D2);
        frontM.side = T.DoubleSide;
        // 從街上看本地 +x 在觀者左手邊：u 反過來排，字才不會左右顛倒
        const atlasUV = ([x, y, w, h]) => [(x + w) / 1024, 1 - (y + h) / 1024, x / 1024, 1 - y / 1024];
        const signUV = i => atlasUV([(i % 4) * 256, 512 + Math.floor(i / 4) * 128, 256, 128]);
        for (const L of it.list) {
          const [X, Z] = L.at, s = Math.sin(L.yaw), co = Math.cos(L.yaw), w = L.w, d = L.d, hw = w / 2;
          const W = (lx, y, lz) => [X + co * lx + s * lz, y, Z - s * lx + co * lz];
          // 四角面：a b c e（逆時針朝外），uv 為 [u0,v0,u1,v1] 或每頂點的 [u,v]
          const quad = (m, a, b, cc, e, uv = [0, 0, 1, 1]) => {
            const [A, B, C, E] = [a, b, cc, e].map(q => W(...q)), U = !Array.isArray(uv[0]) ? [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]] : uv;
            add(m, [...A, ...B, ...C, ...A, ...C, ...E], [...U[0], ...U[1], ...U[2], ...U[0], ...U[2], ...U[3]]);
          };
          const tri = (m, a, b, cc, uv) => { const [A, B, C] = [a, b, cc].map(q => W(...q)); add(m, [...A, ...B, ...C], uv || [0, 0, 1, 0, .5, 1]); };
          // 盒子（本地軸對齊）：x0..x1、y0..y1、z0..z1；牆面 uv 以公尺／2 平鋪
          const bx = (m, x0, x1, y0, y1, z0, z1, top = true) => {
            const t = (a, b) => [a / 2, b / 2];
            quad(m, [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [t(x0, y0), t(x1, y0), t(x1, y1), t(x0, y1)]);
            quad(m, [x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1], [t(-x1, y0), t(-x0, y0), t(-x0, y1), t(-x1, y1)]);
            quad(m, [x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [t(-z1, y0), t(-z0, y0), t(-z0, y1), t(-z1, y1)]);
            quad(m, [x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [t(z0, y0), t(z1, y0), t(z1, y1), t(z0, y1)]);
            if (top) quad(m, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [t(x0, z0), t(x1, z0), t(x1, z1), t(x0, z1)]);
          };
          // 燈籠：八角、中間鼓起（三圈頂點），上下深色蓋
          const lantern = (lx, y0, lz, r0 = .2, h = .5) => {
            const ring = (y, r) => Array.from({ length: 8 }, (_, i) => [lx + Math.cos(i * Math.PI / 4) * r, y, lz + Math.sin(i * Math.PI / 4) * r]);
            const rs = [ring(y0, r0 * .6), ring(y0 + h / 2, r0), ring(y0 + h, r0 * .6)];
            for (let j = 0; j < 2; j++) for (let i = 0; i < 8; i++) quad(lampM, rs[j][i], rs[j][(i + 1) % 8], rs[j + 1][(i + 1) % 8], rs[j + 1][i]);
            bx(woodM, lx - r0 * .5, lx + r0 * .5, y0 + h, y0 + h + .07, lz - r0 * .5, lz + r0 * .5); bx(woodM, lx - r0 * .5, lx + r0 * .5, y0 - .07, y0, lz - r0 * .5, lz + r0 * .5);
          };
          // 兩坡頂（屋脊平行街道）：z0..z1、簷高 eave、脊高 eave+rh，坡面兩段略凹；兩側山牆三角
          const roof = (x0, x1, z0, z1, eave, rh, wallM) => {
            const zm = (z0 + z1) / 2, top = eave + rh, segs = [[z0, eave], [z0 + (zm - z0) * .55, eave + rh * .42], [zm, top]];
            for (const back of [false, true]) for (let i = 0; i < 2; i++) {
              const [za, ya] = segs[i], [zb, yb] = segs[i + 1], ZA = back ? z1 - (za - z0) : za, ZB = back ? z1 - (zb - z0) : zb;
              const v0 = (i ? 1.1 : 0), v1 = v0 + Math.hypot(zb - za, yb - ya) / 2;
              if (!back) quad(roofM, [x0, ya, ZA], [x1, ya, ZA], [x1, yb, ZB], [x0, yb, ZB], [x0 / 2.6, v0, x1 / 2.6, v1]);
              else quad(roofM, [x1, ya, ZA], [x0, ya, ZA], [x0, yb, ZB], [x1, yb, ZB], [x1 / 2.6, v0, x0 / 2.6, v1]);
            }
            for (const sx of [x0 + .02, x1 - .02]) { const f = sx < 0; const pts = [[sx, eave - .05, z0 + .5], [sx, eave - .05, z1 - .5], [sx, top + .18, zm]]; tri(wallM, ...(f ? [pts[1], pts[0], pts[2]] : pts), [0, 0, 1, 0, .5, .5]); }
            // 屋脊：脊身＋兩端（燕尾起翹或馬背收圓）
            bx(ridgeM, x0 - .05, x1 + .05, top - .05, top + .32, zm - .18, zm + .18);
            if (L.swallow) for (const e of [-1, 1]) { const ex = e < 0 ? x0 : x1; quad(ridgeM, [ex, top + .1, zm - .12], [ex + e * .9, top + .75, zm - .12], [ex + e * .9, top + .95, zm - .12], [ex, top + .32, zm - .12]); quad(ridgeM, [ex + e * .9, top + .75, zm + .12], [ex, top + .1, zm + .12], [ex, top + .32, zm + .12], [ex + e * .9, top + .95, zm + .12]); }
            else for (const ex of [x0, x1]) bx(ridgeM, ex - .12, ex + .12, top - .05, top + .5, zm - .3, zm + .3);
            return top;
          };
          const wallM = L.wall === 'lime' ? limeM : brickM, H1 = 3.5, H = L.f === 2 ? 6.4 : H1, wk = 1.9, fd = Math.min(d, 8.5);
          // 洋樓立面（日治初期改建）：紅磚亭仔腳兩柱、二樓兩扇拱窗、白色腰帶與簷口、女兒牆＋中央小山頭；後面仍是兩坡瓦頂
          if (L.west) {
            const HW = 6.6;
            bx(baseM, -hw + .02, hw - .02, 0, .18, 0, wk); bx(baseM, -hw + .1, hw - .1, 0, .3, wk, fd);
            for (const e of [-1, 1]) bx(redM, e < 0 ? -hw + .02 : hw - .5, e < 0 ? -hw + .5 : hw - .02, 0, H1, 0, .48);
            bx(wallM, -hw + .02, -hw + .26, .3, HW, .48, fd); bx(wallM, hw - .26, hw - .02, .3, HW, .48, fd);
            bx(wallM, -hw + .26, hw - .26, .3, HW, fd - .24, fd, false);
            bx(redM, -hw + .5, hw - .5, H1 - .45, H1, 0, .3);
            bx(baseM, -hw + .26, hw - .26, H1 - .12, H1, .3, wk);
            bx(redM, -hw + .02, hw - .02, H1, HW, 0, .3, false);
            bx(trimM, -hw - .04, hw + .04, H1 - .06, H1 + .14, -.1, .34); bx(trimM, -hw - .1, hw + .1, HW - .08, HW + .14, -.16, .4);
            bx(redM, -hw + .02, hw - .02, HW + .14, HW + .95, .02, .3); bx(trimM, -hw - .04, hw + .04, HW + .95, HW + 1.07, -.04, .36);
            const pw = Math.min(w * .36, 1.8); tri(trimM, [-pw, HW + 1.07, -.02], [pw, HW + 1.07, -.02], [0, HW + 1.75, -.02], [0, 0, 1, 0, .5, 1]);
            for (const e of [-1, 1]) bx(trimM, e * (hw - .25) - .2, e * (hw - .25) + .2, HW + .95, HW + 1.45, -.02, .34);
            const ww = Math.min(w * .3, 1.2);
            for (const e of [-1, 1]) { const cx = e * w * .22; quad(frontM, [cx - ww / 2, H1 + .55, -.01], [cx + ww / 2, H1 + .55, -.01], [cx + ww / 2, H1 + 2.1, -.01], [cx - ww / 2, H1 + 2.1, -.01], atlasUV(L.open ? R.blind : R.win));
              bx(trimM, cx - ww / 2 - .12, cx + ww / 2 + .12, H1 + 2.1, H1 + 2.4, -.08, .04); bx(trimM, cx - ww / 2 - .08, cx + ww / 2 + .08, H1 + .45, H1 + .55, -.12, .04); }
            bx(woodM, -hw + .5, hw - .5, 2.95, 3.05, wk, wk + .2);
            quad(frontM, [-hw + .5, .3, wk - .01], [hw - .5, .3, wk - .01], [hw - .5, 2.95, wk - .01], [-hw + .5, 2.95, wk - .01], atlasUV(L.open ? R.shop : R.door));
            bx(wallM, -hw + .26, hw - .26, 2.95, H1 - .12, wk, wk + .24, false);
            if (L.sign >= 0) { const sw = Math.min(w * .62, 2.6); quad(frontM, [-sw / 2, H1 + 2.55, -.17], [sw / 2, H1 + 2.55, -.17], [sw / 2, H1 + 2.95, -.17], [-sw / 2, H1 + 2.95, -.17], signUV(L.sign)); }
            if (L.goods === 'tea') for (let i = 0; i < 3; i++) bx(teaM, -hw + .7 + i * .75, -hw + 1.35 + i * .75, .18, .82 + (i % 2) * .5, wk - .95, wk - .25);
            roof(-hw, hw, .6, fd + .45, HW - .3, 1.9, wallM);
            if (d >= 16) { const z0 = fd + 3.5, H2 = 3.4; bx(pitM, -hw + .3, hw - .3, 0, .08, fd, z0, true); bx(wallM, hw - 1.9, hw - .02, .3, 3, fd, z0); roof(hw - 1.9, hw - .02, fd - .2, z0 + .2, 3, .5, wallM);
              bx(wallM, -hw + .02, -hw + .26, .3, 2.6, fd, z0); bx(wallM, -hw + .02, hw - .02, .3, H2, z0, d); roof(-hw, hw, z0 - .45, d + .4, H2 + .05, 2.1, wallM); }
            continue;
          }
          // 前落
          bx(baseM, -hw + .1, hw - .1, 0, .3, wk, fd);
          bx(wallM, -hw + .02, -hw + .26, .3, H, L.f === 2 ? 0 : wk, fd); bx(wallM, hw - .26, hw - .02, .3, H, L.f === 2 ? 0 : wk, fd);
          bx(wallM, -hw + .26, hw - .26, .3, H, fd - .24, fd, false);
          // 店面：木板門或開門店內＋門楣上的店號匾
          bx(woodM, -hw + .26, hw - .26, 2.95, 3.25, wk, wk + .2);
          bx(wallM, -hw + .26, hw - .26, 3.25, H1, wk, wk + .24, false);
          quad(frontM, [-hw + .26, .3, wk - .01], [hw - .26, .3, wk - .01], [hw - .26, 2.95, wk - .01], [-hw + .26, 2.95, wk - .01], atlasUV(L.open ? R.shop : R.door));
          if (L.sign >= 0) { const sw = Math.min(w * .62, 2.6); bx(woodM, -sw / 2 - .05, sw / 2 + .05, 3.0, 3.66, wk - .14, wk - .04); quad(frontM, [-sw / 2, 3.04, wk - .15], [sw / 2, 3.04, wk - .15], [sw / 2, 3.62, wk - .15], [-sw / 2, 3.62, wk - .15], signUV(L.sign)); }
          // 簷廊：兩支木柱，一層的出簷蓋住走廊；兩層的二樓牆面壓在木樑上
          for (const px of [-hw + .3, hw - .3]) bx(woodM, px - .12, px + .12, .3, L.f === 2 ? H1 : 2.75, .12, .36);
          bx(baseM, -hw + .02, hw - .02, 0, .18, 0, wk);
          if (L.f === 2) {
            bx(woodM, -hw + .02, hw - .02, H1 - .3, H1, 0, .4);
            bx(wallM, -hw + .02, hw - .02, H1, H, 0, .24, false);
            const ww = Math.min(w * .55, 2.4); quad(frontM, [-ww / 2, H1 + .7, -.01], [ww / 2, H1 + .7, -.01], [ww / 2, H1 + 2.2, -.01], [-ww / 2, H1 + 2.2, -.01], atlasUV(L.open ? R.blind : R.win));
            bx(woodM, -ww / 2 - .1, ww / 2 + .1, H1 + .62, H1 + .72, -.2, .02);
            roof(-hw, hw, -.55, fd + .45, H + .1, 2.3, wallM);
          } else {
            // 一層：前坡壓低成出簷
            roof(-hw, hw, -.6, fd + .45, 2.95, 2.5, wallM);
          }
          // 燈籠、貨
          if (L.sign >= 0) for (const lx of [-hw * .55, hw * .55]) lantern(lx, 2.2, .7);
          if (L.goods === 'tea') for (let i = 0; i < 3; i++) bx(teaM, -hw + .5 + i * .75, -hw + 1.15 + i * .75, .18, .82 + (i % 2) * .5, wk - .95, wk - .25);
          if (L.goods === 'sack') for (let i = 0; i < 2; i++) bx(sackM, hw - 1.6 + i * .7, hw - .95 + i * .7, .18, .72, wk - .9, wk - .3);
          // 後落：天井（3.5 m）＋一側過水廊＋後落屋
          if (d >= 16) {
            const z0 = fd + 3.5, side = L.swallow ? -1 : 1;
            bx(pitM, -hw + .3, hw - .3, 0, .08, fd, z0, true);
            const cx0 = side > 0 ? hw - 1.9 : -hw + .02, cx1 = side > 0 ? hw - .02 : -hw + 1.9;
            bx(wallM, cx0, cx1, .3, 3, fd, z0); roof(cx0, cx1, fd - .2, z0 + .2, 3, .5, wallM);
            bx(wallM, side > 0 ? -hw + .02 : hw - .26, side > 0 ? -hw + .26 : hw - .02, .3, 2.6, fd, z0);
            const H2 = L.f === 2 && d > 22 ? 6 : 3.4;
            bx(wallM, -hw + .02, hw - .02, .3, H2, z0, d);
            quad(frontM, [-hw * .4, .3, z0 - .01], [hw * .4, .3, z0 - .01], [hw * .4, 2.6, z0 - .01], [-hw * .4, 2.6, z0 - .01], atlasUV(R.door));
            roof(-hw, hw, z0 - .45, d + .4, H2 + .05, 2.1, wallM);
          }
        }
        for (const [m, b] of buf) {
          const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(b.u, 2)); geo.computeVertexNormals();
          const o = new T.Mesh(geo, m); o.castShadow = o.receiveShadow = true; o.name = 'eraQingShops'; g.add(o);
        }
      },
      // 攤販：at、yaw、size [寬, 深]、canvas 帆布色；四根竹竿、木桌、斜搭的帆布頂
      stall(g, it) {
        const [x, z] = it.at, [w, d] = it.size || [2.6, 1.8], o = new T.Group(); o.position.set(x, 0, z); o.rotation.y = it.yaw || 0; g.add(o);
        const pole = mat('#7a6446'), wood = mat('#6b5238'), cloth = mat({ color: it.canvas || '#d9ccad', roughness: .95, double: true });
        for (const [sx, sz, h] of [[-1, -1, 2.5], [1, -1, 2.5], [-1, 1, 2.1], [1, 1, 2.1]]) cyl(o, pole, sx * w / 2, h / 2, sz * d / 2, .04, h);
        box(o, wood, 0, .78, 0, w * .9, .08, d * .7); box(o, wood, 0, .4, 0, w * .86, .7, .08);
        const c = box(o, cloth, 0, 2.38, 0, w + .5, .03, d + .5); c.rotation.x = .2;
        if (it.goods !== false) for (let i = 0; i < 3; i++) box(o, mat(['#b88a4a', '#8a6a3a', '#c9b07a'][i]), (i - 1) * w * .28, .9, 0, w * .22, .18, d * .4);
      },
      // 電線桿：沿 points 每 step 公尺一根（木桿＋橫擔），桿間拉三條電線（細長方塊）
      poles(g, it) {
        const P = it.points, step = it.step ?? 30, h = it.h ?? 8, pm = mat('#5a4a3a'), wm = mat('#2b2b2b'), spots = [];
        for (let i = 0; i < P.length - 1; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], l = Math.hypot(bx - ax, bz - az); for (let t = (i ? 0 : 2); t < l; t += step) spots.push([ax + (bx - ax) * t / l, az + (bz - az) * t / l, Math.atan2(-(bz - az), bx - ax)]); }
        spots.forEach(([x, z, yaw], k) => {
          cyl(g, pm, x, h / 2, z, .13, h); box(g, pm, x, h - .5, z, .14, .12, 1.8, yaw);
          const n = spots[k + 1]; if (!n) return;
          const L = Math.hypot(n[0] - x, n[1] - z), ya = Math.atan2(-(n[1] - z), n[0] - x);
          for (const o of [-.75, 0, .75]) { const ox = -Math.sin(ya) * o, oz = -Math.cos(ya) * o; box(g, wm, (x + n[0]) / 2 + ox, h - .4, (z + n[1]) / 2 + oz, L, .025, .025, ya); }
        });
      },
      // 燈籠串：lines 每條 [[x,z],[x,z]] 跨街拉一條繩，間隔 step 掛一個燈籠（略下垂）；colors 輪流。InstancedMesh 一次繪製
      lanterns(g, it) {
        const h = it.h ?? 6, step = it.step ?? 1.6, sag = it.sag ?? .6, spots = [], wm = mat('#3a3028');
        for (const [[ax, az], [bx, bz]] of it.lines) {
          const L = Math.hypot(bx - ax, bz - az), ya = Math.atan2(-(bz - az), bx - ax), n = Math.max(1, Math.floor(L / step));
          box(g, wm, (ax + bx) / 2, h - sag * .5, (az + bz) / 2, L, .03, .03, ya);
          for (let k = 1; k < n; k++) { const t = k / n; spots.push([ax + (bx - ax) * t, h - sag * 4 * t * (1 - t) - .35, az + (bz - az) * t]); }
        }
        if (!spots.length) return;
        const cols = it.colors || ['#c8302a', '#d9a43a'], c = new T.Color(), o = new T.Object3D();
        geos.lantern ||= new T.SphereGeometry(1, 8, 6);
        const im = new T.InstancedMesh(geos.lantern, new T.MeshStandardMaterial({ roughness: .6, emissive: '#5a1a0a', emissiveIntensity: .6 }), spots.length);
        spots.forEach(([x, y, z], i) => { o.position.set(x, y, z); o.scale.set(.26, .34, .26); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.set(cols[i % cols.length])); });
        im.castShadow = true; g.add(im);
      },
      // 煙柱：at 起點往上 h 公尺，一串越往上越大、越淡的灰球（略隨風飄 drift [dx,dz]）；InstancedMesh 半透明
      smoke(g, it) {
        const [x0, z0] = it.at, h = it.h ?? 40, n = it.n ?? 14, [dx, dz] = it.drift || [6, -3], o = new T.Object3D();
        let seed = it.seed ?? 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        const im = new T.InstancedMesh(geos.ball, new T.MeshStandardMaterial({ color: it.color || '#4a4744', roughness: 1, transparent: true, opacity: it.opacity ?? .55, depthWrite: false }), n);
        for (let i = 0; i < n; i++) { const t = i / (n - 1), r = (it.r ?? 2.5) * (1 + t * 2.6); o.position.set(x0 + dx * t * t + (rnd() - .5) * r * 1.4, (it.y ?? 2) + t * h + (rnd() - .5) * r, z0 + dz * t * t + (rnd() - .5) * r * 1.4); o.scale.setScalar(r); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }
        g.add(im);
      },
      // 合併：items 裡的圖項先蓋在暫存群組，再依材質合併成一個網格（攤販、電線桿這類很多小方塊的東西，省 draw call）
      // 挑夫、船夫等積木小人：用 merged 蓋，但品質檢查把整組當人群（小人身上的扁擔、竹簍本來就互相穿過）
      porters(g, it) { B.merged(g, it); },
      merged(g, it) {
        const tmp = new T.Group(); for (const sub of it.items) add(tmp, sub); tmp.updateMatrixWorld(true);
        const by = new Map(), keep = [];
        tmp.traverse(o => { if (!o.isMesh) return; if (o.isInstancedMesh || Array.isArray(o.material)) { keep.push(o); return; } if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(o); });
        for (const [m, list] of by) {
          const pos = [], nor = [];
          for (const o of list) {
            const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, P = geo.attributes.position, N = geo.attributes.normal, nm = new T.Matrix3().getNormalMatrix(o.matrixWorld), v = new T.Vector3();
            for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); pos.push(v.x, v.y, v.z); if (N) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); } }
            if (geo !== o.geometry) geo.dispose();
          }
          const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
          if (nor.length === pos.length) geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); else geo.computeVertexNormals();
          const mesh = new T.Mesh(geo, m); mesh.castShadow = mesh.receiveShadow = true; mesh.name = 'eraMerged'; g.add(mesh);
        }
        for (const o of keep) { o.updateMatrixWorld(true); o.matrix.copy(o.matrixWorld); o.matrix.decompose(o.position, o.quaternion, o.scale); g.add(o); }
      },
      // 重複：offsets（[[dx, dz], …]）或 step＋count 沿直線、ring 沿橢圓排列，item 可為單一圖項或陣列
      repeat(g, it) {
        const offs = it.offsets || (it.ring ? Array.from({ length: it.ring.count }, (_, i) => { const a = (it.ring.start || 0) + i * (it.ring.step ?? Math.PI * 2 / it.ring.count); return [it.ring.at[0] + Math.cos(a) * it.ring.r[0], it.ring.at[1] + Math.sin(a) * it.ring.r[1]]; })
          : Array.from({ length: it.count }, (_, i) => [it.step[0] * i, it.step[1] * i]));
        for (const [dx, dz] of offs) for (const sub of [].concat(it.item)) add(g, shift(sub, dx, dz));
      },
    };
    const shiftPt = (p, dx, dz) => [p[0] + dx, p[1] + dz];
    function shift(it, dx, dz) {
      // 巢狀 repeat：位移要加到裡面每一件（offsets／step 是相對位移，不能只複製）。2026-12-04 場景品質關卡抓到臺中驛 2015 的四座拱門全疊在站房中心
      if (it.type === 'repeat') return { ...it, item: [].concat(it.item).map(s => shift(s, dx, dz)) };
      const o = { ...it };
      if (o.at) o.at = shiftPt(o.at, dx, dz);
      if (o.points && typeof o.points !== 'string') o.points = o.points.map(p => shiftPt(p, dx, dz));
      if (o.rect) o.rect = { ...o.rect, at: shiftPt(o.rect.at, dx, dz) };
      if (o.ring) o.ring = { ...o.ring, at: shiftPt(o.ring.at, dx, dz) };
      if (o.min) { o.min = shiftPt(o.min, dx, dz); o.max = shiftPt(o.max, dx, dz); }
      return o;
    }
    function add(g, it) { const f = B[it.type]; if (!f) { console.warn('年代場景：未知圖項', it.type); return; } f(g, it); }
    return { add, B };
  }

  /** model.js 呼叫：在世界（昔 0／今 1）加上這張地圖的年代群組。回傳 { 群組名: Group } 或 null */
  window.addEraScene = function (T, world, modern, geo) {
    const entry = INDEX.find(e => window[e.geo] === geo); if (!entry) return null;
    const def = load(entry); if (!def) return null;
    for (const other of INDEX) if (other !== entry && window[other.geo] === geo) load(other);   // 同地圖其他時間軸（只有年代）
    const w = modern ? 1 : 0, f = def.frame || { x: 0, y: 0, z: 0, yaw: 0 }, K = kit(T, def), groups = {};
    for (const [name, gd] of Object.entries(def.groups || {})) {
      if ((gd.world ?? 0) !== w) continue;
      const root = new T.Group(); root.name = `${def.title || def.id} ${name}`;
      // adopt：把這個世界原本就有的物件（依名稱；'$station' 是 model.js 的站房）收進群組，讓它能隨年代收起
      for (const n of gd.adopt || []) {
        const o = n === '$station' ? world.userData.stationObject : world.getObjectByName(n);
        if (o) {
          // 不是世界直屬的物件（例：站房底下的騎樓攤店）先換算成相對世界的位置，收進群組後才不會跑位
          if (o.parent && o.parent !== world) {
            world.updateMatrixWorld(true);
            new T.Matrix4().copy(world.matrixWorld).invert().multiply(o.matrixWorld).decompose(o.position, o.quaternion, o.scale);
          }
          o.parent?.remove(o); root.add(o);
        } else console.warn('年代場景：找不到要收進群組的物件', n);
      }
      if (gd.items?.length) {
        const L = new T.Group(); L.rotation.y = f.yaw || 0; L.position.set(f.x || 0, f.y || 0, f.z || 0); root.add(L);
        for (const it of gd.items) K.add(L, it);
      }
      root.visible = false; world.add(root); groups[name] = root;
    }
    world.userData.eraGroups = groups; world.userData.eraDef = def;
    return groups;
  };
  window.eraSceneKit = kit;
})();
