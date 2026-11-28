/* 臺中驛六時代：在「臺中驛」場景（app.js）的昔、今兩個世界上，加 1950、1960、2015、2017 的年代差異。
   座標為站房本地公尺（與 forecourt.js 相同）：+Z 朝站前廣場、+X 朝西南，原點在 1917 站房中心。
   1930 = 原本的昔世界；2025 = 原本的今世界。其餘年代只放「與相鄰年代不同的東西」，切換時從地面長出或沉下。
   參考：使用者提供的六張站前鳥瞰圖（多張疑為生成或上色，只當構圖參考）；1960 圓環與復興大飯店依留存彩色照片。 */
window.TAICHUNG_ERAS = [
  { id: '1930', year: '1930', world: 0, name: '臺中驛', short: '泥土站前廣場',
    story: '1917 年落成的紅磚站房，正面整排門廊、中央山牆高窗與屋脊小塔；站前是沒有鋪面的泥土廣場，人力車在門廊前等客。',
    evidence: [['站房立面、門廊、山牆與小塔', 'A', '約 1931 年〈臺中驛前的人力車〉，國家文化記憶庫，PDM'], ['站房外框與方位', 'A', 'OpenStreetMap 建物外框'], ['屋架斷面、樓高', 'B', '照片比例推估'], ['騎樓街屋、商號', 'C', '示意']] },
  { id: '1950', year: '1950', world: 0, name: '臺中車站', short: '戰後鋪上柏油',
    story: '戰後改名臺中車站，站房沿用原貌。廣場鋪上柏油、畫出停車格，客運站在廣場東側營業，汽車、公車與三輪車多了起來。',
    evidence: [['站房沿用', 'A', '第二代站房使用到 2016 年高架新站啟用'], ['柏油廣場、停車格', 'C', '依使用者提供的 1950 參考圖構圖（疑為生成或上色）'], ['客運站位置與外形', 'C', '示意，實際建物與啟用年待查'], ['車輛', 'C', '示意']] },
  { id: '1960', year: '1960', world: 0, name: '站前圓環', short: '圓環銅像噴水池',
    story: '1960 年代站前廣場中央是一座圓環：草地上立著銅像，旁邊幾座六角形噴水池；右前方是掛直立招牌的復興大飯店，左前方是弧形立面的商業大樓。',
    evidence: [['圓環、銅像、六角噴水池', 'B', '1960 年代彩色照片（使用者提供，構圖與留存照片一致）；興建與拆除年份待查'], ['銅像人物', 'C', '照片看不清，未考證'], ['復興大飯店', 'B', '照片招牌「復興大飯店 FUHSING HOTEL」可辨；位置、樓高依照片推估（C）'], ['弧形商業大樓、客運站', 'C', '依照片構圖示意']] },
  { id: '2015', year: '2015', world: 1, name: '紅磚廣場', short: '紅磚廣場與拱門',
    story: '高架化工程進行中，旅客仍從 1917 年的老站房進出，月臺還在地面。站前廣場鋪成紅磚，四組磚柱拱門排成方陣，中間立著公共藝術。',
    evidence: [['紅磚廣場、拱門', 'B', '使用者提供的 2015 參考圖；拱門數量、間距為示意'], ['公共藝術', 'C', '依照片位置示意，作品名稱待查'], ['地面月臺', 'B', '高架化前的月臺配置，沿用昔世界月臺模型'], ['周邊大樓', 'B', 'OpenStreetMap 現況（2015 年後新建者未剔除）']] },
  { id: '2017', year: '2017', world: 1, name: '高架新站', short: '新站啟用・二期施工',
    story: '2016 年 10 月 16 日高架新站啟用，鐵道升上高架，老站房退下第一線。大鋼棚下還圍著鷹架，第二期工程持續進行。',
    evidence: [['新站啟用日', 'A', '2016-10-16 臺中車站高架新站啟用'], ['新站外形', 'A', '沿用當代模型（現地照片、鐵道局工程資料、OSM）'], ['鷹架範圍', 'C', '依使用者提供的 2017 參考圖示意']] },
  { id: '2025', year: '當代', world: 1, name: '臺中車站', short: '新站與開闊廣場',
    story: '2016 年高架新站啟用，大跨距鋼棚伸向廣場；紅磚舊站保留在原址，可比較兩個屋頂的方向與廣場開口。',
    evidence: [['高架站外形與位置', 'A', '2024 年現地照片（Wikimedia Commons）、鐵道局工程資料、OSM'], ['月臺、軌道與廣場', 'A', '現況圖資對位'], ['屋架斷面', 'B', '照片推估'], ['行人與車輛', 'C', '示意']] },
];

window.addTaichungEras = function (T, world, modern) {
  const tex = (name, rx, ry) => { const t = window.streetTexture(name).clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return t; };
  const mats = new Map();
  const mat = (color, o = {}) => { const k = color + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new T.MeshStandardMaterial({ color, roughness: .85, metalness: .03, ...o })); return mats.get(k); };
  const local = () => { const g = new T.Group(); g.rotation.y = -2.73; g.position.set(66.7, .12, 209.2); return g; };
  const geos = { box: new T.BoxGeometry(1, 1, 1), ball: new T.SphereGeometry(1, 12, 9), cyl: new T.CylinderGeometry(1, 1, 1, 14) };
  function box(g, m, x, y, z, w, h, d, yaw = 0) { const o = new T.Mesh(geos.box, m); o.position.set(x, y, z); o.scale.set(w, h, d); o.rotation.y = yaw; o.castShadow = o.receiveShadow = true; g.add(o); return o; }
  function cyl(g, m, x, y, z, r, h) { const o = new T.Mesh(geos.cyl, m); o.position.set(x, y, z); o.scale.set(r, h, r); o.castShadow = o.receiveShadow = true; g.add(o); return o; }
  // 貼地面：points 為 [x, z]，period 為貼圖一格幾公尺
  function surface(g, pts, y, m, period = 4) {
    const ids = T.ShapeUtils.triangulateShape(pts.map(p => new T.Vector2(...p)), []), pos = [], uv = [];
    for (const t of ids) for (const i of [t[2], t[1], t[0]]) { pos.push(pts[i][0], y, pts[i][1]); uv.push(pts[i][0] / period, pts[i][1] / period); }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
    const o = new T.Mesh(geo, m); o.receiveShadow = true; g.add(o); return o;
  }
  const ring = (cx, cz, rx, rz, n = 48, ph = 0) => Array.from({ length: n }, (_, i) => { const a = ph + i / n * Math.PI * 2; return [cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]; });
  // 牆面窗格（每層 3.3 m、每開間 3.6 m）
  const facades = new Map();
  function facade(wall, kind) {
    const k = wall + kind; if (facades.has(k)) return facades.get(k);
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    x.fillStyle = wall; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 900; i++) { x.fillStyle = Math.random() > .5 ? '#00000010' : '#ffffff14'; x.fillRect(Math.random() * 128, Math.random() * 128, 3, 2); }
    if (kind === 'glass') { x.fillStyle = '#3d5257'; x.fillRect(0, 22, 128, 84); x.fillStyle = '#c9cfc9'; for (let i = 0; i < 128; i += 32) x.fillRect(i, 22, 3, 84); x.fillRect(0, 104, 128, 6); }
    else { x.fillStyle = '#e9e2d0'; x.fillRect(26, 26, 76, 66); x.fillStyle = '#3e4647'; x.fillRect(31, 31, 66, 56); x.fillStyle = '#d8d2c2'; x.fillRect(62, 31, 4, 56); x.fillStyle = '#ffffff30'; x.fillRect(31, 31, 30, 10); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4;
    const m = new T.MeshStandardMaterial({ map: t, roughness: .8 }); facades.set(k, m); return m;
  }
  function building(g, x, z, w, d, h, o = {}) {
    const geo = new T.BoxGeometry(w, h, d), uv = geo.attributes.uv, span = [d, d, w, w, w, w], tall = [h, h, d, d, h, h];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * span[f] / 3.6, uv.getY(i) * tall[f] / 3.3); }
    const wm = facade(o.wall || '#d6d0c2', o.kind || 'win'), rm = mat(o.roof || '#77746c');
    const b = new T.Mesh(geo, [wm, wm, rm, rm, wm, wm]); b.position.set(x, h / 2 + .05, z); b.rotation.y = o.yaw || 0; b.castShadow = b.receiveShadow = true; g.add(b);
    box(g, mat('#e2dccd'), x, h + .2, z, w + .5, .4, d + .5, o.yaw || 0);
    return b;
  }
  // 直立招牌（canvas 文字）
  function sign(g, text, x, y, z, h, yaw = 0, color = '#1f2422') {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64 * text.length; const k = c.getContext('2d');
    k.fillStyle = color; k.fillRect(0, 0, c.width, c.height); k.fillStyle = '#f3ecd8'; k.font = 'bold 48px "Noto Serif TC",serif'; k.textAlign = 'center'; k.textBaseline = 'middle';
    [...text].forEach((ch, i) => k.fillText(ch, 32, 32 + i * 64));
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    const o = new T.Mesh(new T.BoxGeometry(1.3, h, .3), [mat(color), mat(color), mat(color), mat(color), new T.MeshStandardMaterial({ map: t }), new T.MeshStandardMaterial({ map: t })]);
    o.position.set(x, y, z); o.rotation.y = yaw; o.castShadow = true; g.add(o);
  }
  function car(g, x, z, yaw, color, bus = false) {
    const L = bus ? 10 : 4.3, W = bus ? 2.5 : 1.75;
    box(g, mat(color, { roughness: .4, metalness: .25 }), x, bus ? 1.6 : .62, z, W, bus ? 2.6 : .62, L, yaw);
    const cab = box(g, mat(bus ? '#e9e4d6' : '#2c3438', { roughness: .3, metalness: .2 }), x, bus ? 3.05 : 1.15, z, W * .94, bus ? .35 : .5, bus ? L * .98 : L * .52, yaw);
    if (!bus) cab.position.add(new T.Vector3(Math.sin(yaw) * -.2, 0, Math.cos(yaw) * -.2));
    for (const s of [-1, 1]) for (const f of [-1, 1]) { const w = new T.Mesh(geos.cyl, mat('#1d1d1d')); w.scale.set(.34, .22, .34); w.rotation.z = Math.PI / 2; w.position.set(x + Math.cos(yaw) * s * W * .48 + Math.sin(yaw) * f * L * .32, .34, z - Math.sin(yaw) * s * W * .48 + Math.cos(yaw) * f * L * .32); g.add(w); }
  }
  function tree(g, x, z, s = 1, palm = false) {
    cyl(g, mat('#6d5d47'), x, (palm ? 3.5 : 1.8) * s, z, .16 * s, (palm ? 7 : 3.6) * s);
    const leaf = new T.MeshLambertMaterial({ map: window.streetTexture('leaves'), alphaTest: .37, color: palm ? '#9fb07a' : '#d6e0c2', side: T.DoubleSide });
    for (let i = 0; i < (palm ? 8 : 14); i++) { const a = i * 2.4, r = palm ? 1.6 * s : Math.sqrt((i + .5) / 14) * 1.9 * s, p = new T.Mesh(new T.PlaneGeometry(2.6 * s, 2.4 * s), leaf); p.position.set(x + Math.cos(a) * r, (palm ? 7 : 4.4 + Math.sin(i) * .6) * s, z + Math.sin(a) * r); p.rotation.set(palm ? -.7 : 0, a, 0); p.castShadow = true; g.add(p); }
  }
  function statue(g, x, z, h = 7, bronze = '#3b3a35', base = '#e5e0d4') {
    box(g, mat(base), x, .45, z, 3.2, .9, 3.2); box(g, mat(base), x, .9 + h * .26, z, 1.7, h * .52, 1.7);
    const b = mat(bronze, { roughness: .45, metalness: .5 });
    cyl(g, b, x, .9 + h * .52 + h * .17, z, .42, h * .34); const head = new T.Mesh(geos.ball, b); head.scale.setScalar(.32); head.position.set(x, .9 + h * .9, z); head.castShadow = true; g.add(head);
  }

  // ── 共用：柏油廣場範圍（1950、1960）──
  const PLAZA = [[72, 14], [-78, 14], [-78, 58], [-52, 74], [-16, 82], [20, 82], [50, 72], [68, 50]];
  const roots = {};

  if (!modern) {
    // ── 1950：柏油廣場、停車格、客運站、汽車公車 ──
    const g50 = local(); g50.name = '臺中車站 1950'; roots['1950'] = g50;
    const asphalt = new T.MeshStandardMaterial({ color: '#8d8c88', map: tex('asphalt', 1, 1), roughness: .92 });
    surface(g50, PLAZA, .16, asphalt, 6);
    for (let x = -60; x <= 60; x += 3) surface(g50, [[x - .06, 20], [x + .06, 20], [x + .06, 25], [x - .06, 25]], .18, mat('#ece6d4'));
    building(g50, -112, 42, 30, 14, 8, { wall: '#e0d9c8', yaw: 0 });
    sign(g50, '公路局', -96.6, 5.2, 42, 3.6, Math.PI / 2, '#8a2f26');
    car(g50, 50, 22, 0, '#2f3a40'); car(g50, 44, 22, 0, '#5d6a5a'); car(g50, -40, 23, 0, '#24282c'); car(g50, -46, 23, 0, '#7a6f5c');
    car(g50, 40, 34, Math.PI / 2, '#d8d0b8', true); car(g50, -70, 58, .3, '#c8c0a8', true); car(g50, -40, 60, 1.2, '#3c3a36');
    for (const [x, z] of [[-70, 20], [66, 20], [-72, 56], [62, 52]]) tree(g50, x, z, .9);
    // 國旗桿
    cyl(g50, mat('#e6e2d8'), 0, 6, 30, .09, 12); box(g50, mat('#b23a2e'), .95, 11.3, 30, 1.8, 1.1, .04);

    // ── 1960：圓環、銅像、六角噴水池、復興大飯店、弧形商業大樓 ──
    const g60 = local(); g60.name = '臺中車站 1960'; roots['1960'] = g60;
    surface(g60, PLAZA, .16, asphalt, 6);
    surface(g60, ring(8, 40, 22, 19), .2, new T.MeshStandardMaterial({ color: '#c9c3b4', map: tex('concrete', 1, 1), roughness: .9 }), 3);
    surface(g60, ring(8, 40, 19.5, 16.5), .24, new T.MeshStandardMaterial({ color: '#7f9a5c', map: tex('gravel', 1, 1), roughness: 1 }), 2);
    const water = mat('#6fa4b4', { roughness: .08, metalness: .1 }), rim = mat('#ece7dc');
    for (const [dx, dz] of [[0, 0], [-6.2, 0], [-12.4, 0], [-3.1, -5.4], [-9.3, -5.4]]) {
      const hx = 4 + dx, hz = 42 + dz;
      const rimShape = new T.Shape(ring(hx, hz, 3.9, 3.9, 6, Math.PI / 6).map(p => new T.Vector2(p[0], -p[1])));
      const rg = new T.ExtrudeGeometry(rimShape, { depth: .45, bevelEnabled: false }); rg.rotateX(-Math.PI / 2);
      const r = new T.Mesh(rg, rim); r.position.y = .24; r.castShadow = r.receiveShadow = true; g60.add(r);
      surface(g60, ring(hx, hz, 3.4, 3.4, 6, Math.PI / 6), .71, water, 2);
      cyl(g60, mat('#e9f2f2', { transparent: true, opacity: .55 }), hx, 1.4, hz, .12, 1.5);
    }
    statue(g60, 17, 40, 7);
    for (const [x, z] of [[22, 30], [22, 50], [-6, 52], [-6, 30], [10, 55], [12, 26]]) tree(g60, x, z, .55);
    // 圓環外的車道標線
    for (let a = 0; a < Math.PI * 2; a += .26) { const x = 8 + Math.cos(a) * 27, z = 40 + Math.sin(a) * 24; surface(g60, [[x - .8, z - .1], [x + .8, z - .1], [x + .8, z + .1], [x - .8, z + .1]], .18, mat('#ece6d4')); }
    // 復興大飯店（右前方，直立招牌）、弧形立面商業大樓（左前方）、客運站
    building(g60, 78, 114, 22, 18, 30, { wall: '#c9c3b6' });
    sign(g60, '復興大飯店', 66.4, 18, 104, 10, 0, '#1e2422');
    const curve = new T.Group(); g60.add(curve);
    for (let i = 0; i < 7; i++) { const a = -.5 + i * .16, R = 60; building(curve, -48 + Math.sin(a) * R * .2 - i * 6.4, 112 + (1 - Math.cos(a)) * R * .35, 6.6, 16, 11, { wall: '#d4cdbd', kind: 'glass', yaw: a * .6 }); }
    building(g60, -112, 42, 30, 14, 12, { wall: '#e0d9c8' }); sign(g60, '客運', -96.6, 8, 42, 3, Math.PI / 2, '#8a2f26');
    car(g60, 0, 22, Math.PI / 2, '#d8d0b8', true); car(g60, 34, 36, -1.0, '#2f4a5c'); car(g60, -36, 62, 2.2, '#7a9a8a'); car(g60, 38, 66, 2.6, '#8a3a30');
    car(g60, -44, 30, .9, '#3b3f44'); car(g60, 52, 22, 0, '#cfc9b8'); car(g60, 58, 22, 0, '#2f3a40'); car(g60, -58, 40, Math.PI / 2, '#e2dccb', true);
  } else {
    // ── 2015：紅磚廣場、四組磚柱拱門、公共藝術；新站還沒蓋（用沒有高架站的站房）──
    const g15 = new T.Group(); g15.name = '臺中車站 2015'; roots['2015'] = g15;
    const old = window.makeStation(T, true, { elevated: false }); old.position.set(66.7, .12, 209.2); old.rotation.y = -2.73; g15.add(old);
    const L = local(); g15.add(L);
    const brick = new T.MeshStandardMaterial({ color: '#c99a84', map: tex('brick', 1, 1), roughness: .9 });
    surface(L, PLAZA, .2, brick, 3);
    surface(L, [[56, 26], [-60, 26], [-60, 70], [56, 70]], .23, new T.MeshStandardMaterial({ color: '#d9b49c', map: tex('pavers', 1, 1), roughness: .9 }), 4);
    const pier = new T.MeshStandardMaterial({ color: '#b4705a', map: tex('brick', .4, 1.4), roughness: .9 }), beamM = mat('#ece2cf');
    for (const [cx, cz] of [[34, 36], [-38, 36], [34, 60], [-38, 60]]) {
      for (const dx of [-8, -4, 0, 4, 8]) { box(L, pier, cx + dx, 2.25, cz, 1.1, 4.3, 1.1); box(L, beamM, cx + dx, 4.45, cz, 1.4, .25, 1.4); }
      box(L, beamM, cx, 4.8, cz, 17.6, .6, 1.5);
    }
    box(L, mat('#2c2a28'), 0, .8, 30, 2.4, 1.6, 2.4); box(L, mat('#8c2c22', { roughness: .5, metalness: .3 }), 0, 4.6, 30, 1.2, 6, .8);
    for (const [x, z] of [[54, 28], [54, 48], [54, 68], [-58, 28], [-58, 48], [-58, 68], [14, 48], [-18, 48]]) tree(L, x, z, .75, true);
    for (let i = 0; i < 5; i++) car(L, -20 - i * 5.5, 17.5, Math.PI / 2, '#e4b53a');
    // ── 2017：鷹架（掛在新站群組，只在 2017 顯示）──
    const sc = new T.Group(); sc.name = '臺中車站 2017 鷹架'; roots.scaffold = sc;
    const pos = [], add = (a, b) => pos.push(...a, ...b);
    const X0 = -215, X1 = -85, Z0 = -35, Z1 = 15, H = 26;
    for (let y = 0; y <= H; y += 2.4) { add([X0, y, Z0], [X1, y, Z0]); add([X0, y, Z1], [X1, y, Z1]); add([X0, y, Z0], [X0, y, Z1]); add([X1, y, Z0], [X1, y, Z1]); }
    for (let x = X0; x <= X1; x += 3) for (const z of [Z0, Z1]) add([x, 0, z], [x, H, z]);
    for (let z = Z0; z <= Z1; z += 3) for (const x of [X0, X1]) add([x, 0, z], [x, H, z]);
    for (let x = X0; x < X1; x += 6) for (const z of [Z0, Z1]) add([x, 0, z], [x + 6, H * .5, z]);
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    const lines = new T.LineSegments(lg, new T.LineBasicMaterial({ color: '#c9cdca', transparent: true, opacity: .8 }));
    const S = local(); S.add(lines);
    const netM = new T.MeshStandardMaterial({ color: '#6f8a7a', transparent: true, opacity: .5, side: T.DoubleSide, depthWrite: false });
    for (const [w, x, z, ry] of [[X1 - X0, (X0 + X1) / 2, Z1 + .1, 0], [X1 - X0, (X0 + X1) / 2, Z0 - .1, 0], [Z1 - Z0, X0 - .1, (Z0 + Z1) / 2, Math.PI / 2], [Z1 - Z0, X1 + .1, (Z0 + Z1) / 2, Math.PI / 2]]) {
      const net = new T.Mesh(new T.PlaneGeometry(w, H * .62), netM); net.position.set(x, H * .31, z); net.rotation.y = ry; S.add(net);
    }
    box(S, mat('#e4e1d6'), -60, 1.2, 15, 50, 2.4, .2); // 施工圍籬
    sc.add(S);
  }
  for (const r of Object.values(roots)) { r.visible = false; world.add(r); }
  world.userData.tcRoots = roots;
  return roots;
};
