// 建物檢視器（buildings.html）
//   清單：左欄依城市、類型、年代、現況篩選；格狀卡片顯示等角縮圖、名稱、城市、年代、尺寸（像建物型錄）。
//   單棟（?id=…&v=…）：360° 旋轉、切換年代、白模、比例人、夜晚；考證出處、品質檢核；一鍵進街景、帶進片場、今昔對照、年代記。
// 資料：建物身分表 public/data/buildings.json ＋ 片場建物庫 src/studio/catalog.js（模型只有這一份）。
// 縮圖：?thumbs=1 逐棟算出等角圖（tools/buildings/thumbs.mjs 用它產生 public/thumbs/buildings/）。
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ASSETS, assetById, paramsOf, centerOnGround } from '../studio/catalog.js';
import { loadLegacy } from '../studio/legacy.js';
import { mountSiteNav } from '../shared/site-nav.js';
import { mountZukanTabs, markSeen } from '../shared/zukan.js';
import { validate, filterBuildings, sortBuildings, SORTS, facets, linksFor, sizeText, qualityCheck, passed, GRADES } from './library.js';
import { mountShortcuts } from '../shared/shortcuts.js';
import { objectSolids, findFloatSink, describe } from '../shared/scene-qa.js';
import { mountAnatomy } from './anatomy.js';
mountShortcuts('buildings');

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const q0 = new URLSearchParams(location.search);
const THUMB_MODE = q0.get('thumbs') === '1';

mountSiteNav({ current: 'zukan' });
mountZukanTabs('buildings');
const [data, periods, thumbIndex, chronScenes, buildLogIds] = await Promise.all([
  fetch('./data/buildings.json').then(r => r.json()),
  fetch('./data/scene-registry.json').then(r => r.json()).then(r => r.taxonomy.periods).catch(() => []),
  fetch('./thumbs/buildings/index.json').then(r => r.ok ? r.json() : {}).catch(() => ({})),
  // 年代記有這個景點的故事才給連結
  fetch('./data/chronicle.json').then(r => r.text()).then(t => new Set([...t.matchAll(/"scene":\s*"([a-z0-9-]+)"/g)].map(m => m[1]))).catch(() => new Set()),
  // 建造日誌有這棟的升級紀錄才給連結（建物 id → 日誌 id）
  fetch('./data/build-log.json').then(r => r.json()).then(l => new Map(l.landmarks.filter(x => x.building).map(x => [x.building, x.id]))).catch(() => new Map()),
]);
const problems = validate(data, id => !!assetById[id]);
if (problems.length) console.warn('buildings.json：', problems);
const ALL = data.buildings;
const byId = Object.fromEntries(ALL.map(b => [b.id, b]));
const sizeOf = b => thumbIndex[b.id]?.size;
$('nAssets').textContent = ` ${ASSETS.length}`;

// ── 3D：一個渲染器給單棟檢視與縮圖共用 ──
let R = null;
function three() {
  if (R) return R;
  const canvas = $('view');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: THUMB_MODE });
  renderer.setPixelRatio(THUMB_MODE ? 1 : Math.min(2, devicePixelRatio));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.outputColorSpace = T.SRGBColorSpace;
  const scene = new T.Scene();
  const pmrem = new T.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55;
  const hemi = new T.HemisphereLight('#f4f1ea', '#9c968a', 1.1); scene.add(hemi);
  const sun = new T.DirectionalLight('#fff3e2', 2.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; scene.add(sun, sun.target);
  const ground = new T.Mesh(new T.CircleGeometry(1, 96), new T.ShadowMaterial({ opacity: 0.22 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const ring = new T.Mesh(new T.RingGeometry(0.995, 1, 128), new T.MeshBasicMaterial({ color: '#b9b4a6', transparent: true, opacity: 0.6 })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; scene.add(ring);
  const camera = new T.PerspectiveCamera(24, 4 / 3, 0.5, 8000);
  const controls = new OrbitControls(camera, canvas); controls.enableDamping = true; controls.autoRotate = true; controls.autoRotateSpeed = 1.1; controls.maxPolarAngle = Math.PI * 0.49; controls.enabled = !THUMB_MODE;
  const holder = new T.Group(); scene.add(holder);
  const person = makePerson(); scene.add(person);
  const kit = window.eraSceneKit ? window.eraSceneKit(T, { materials: {} }) : null;
  R = { renderer, scene, camera, controls, sun, hemi, ground, ring, holder, person, kit, ctx: { kit }, fitR: 30, night: false, clay: false };
  return R;
}
function makePerson() {
  const g = new T.Group(), m = new T.MeshStandardMaterial({ color: '#3b4a45', roughness: 0.8 });
  const body = new T.Mesh(new T.CapsuleGeometry(0.21, 0.95, 4, 10), m); body.position.y = 0.21 + 0.475 + 0.08; g.add(body);
  const head = new T.Mesh(new T.SphereGeometry(0.13, 14, 10), m); head.position.y = 1.57; g.add(head);
  for (const s of [-1, 1]) { const leg = new T.Mesh(new T.CapsuleGeometry(0.08, 0.6, 3, 8), m); leg.position.set(s * 0.1, 0.38, 0); g.add(leg); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); g.name = '比例人 170 cm';
  return g;
}

const glbCache = new Map(), loader = new GLTFLoader();
const loadGLB = url => { if (!glbCache.has(url)) glbCache.set(url, new Promise((res, rej) => loader.load(url, g => res(g.scene), undefined, rej))); return glbCache.get(url); };
const bytesCache = new Map();
const glbBytes = url => { if (!bytesCache.has(url)) bytesCache.set(url, fetch(url, { method: 'HEAD' }).then(r => Number(r.headers.get('content-length')) || null).catch(() => null)); return bytesCache.get(url); };

/** 蓋出某棟建物的某個版本 → { obj, stats } */
async function buildVersion(b, vi) {
  const v = b.versions[vi], a = assetById[v.asset];
  if (!a) throw new Error('建物庫沒有 ' + v.asset);
  let obj;
  if (a.glb) obj = centerOnGround(T, (await loadGLB(a.glb)).clone(true));
  else { await loadLegacy(); const r = three(); if (!r.kit && window.eraSceneKit) { r.kit = window.eraSceneKit(T, { materials: {} }); r.ctx.kit = r.kit; } obj = a.build(T, paramsOf(a, v.params || {}), r.ctx); }
  obj.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  obj.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(obj), size = box.getSize(new T.Vector3());
  let tris = 0; obj.traverse(o => { if (o.isMesh && o.geometry) { const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); } });
  // 零件浮空／陷入：零件彼此碰到就連成一團，整團離地才算浮空（掛在牆上的招牌、架在柱上的屋頂都不算）。src/shared/scene-qa.js
  const parts = objectSolids(obj, T, { label: b.name }), floats = findFloatSink(parts, { sink: 0.3 }).map(describe);
  const stats = { size: [size.x, size.z, size.y], minY: box.min.y, tris: Math.round(tris), bytes: a.glb ? await glbBytes(a.glb) : null, parts: parts.length, floats };
  return { obj, stats, box };
}

function frame(r, box, { iso = true } = {}) {
  const size = box.getSize(new T.Vector3()), c = box.getCenter(new T.Vector3());
  const rad = Math.max(4, size.length() / 2); r.fitR = rad;
  // 距離：把外框八個角投影到畫面，迭代到最寬的一邊佔畫面 fill（球形外框對長條建物太鬆）
  const dir = new T.Vector3(0.78, 0.6, 1).normalize(), fill = THUMB_MODE ? 0.84 : r.camera.aspect < 1 ? 0.82 : 0.62;
  let dist = rad / Math.sin(T.MathUtils.degToRad(r.camera.fov / 2));
  const corners = []; for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) corners.push(new T.Vector3(x, y, z));
  const look = c.clone();
  if (iso) for (let k = 0; k < 5; k++) {
    r.camera.position.copy(look).addScaledVector(dir, dist); r.camera.lookAt(look); r.camera.updateMatrixWorld(); r.camera.updateProjectionMatrix();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of corners) { const n = p.clone().project(r.camera); x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); }
    // 外框投影的中心移到畫面中央，再依寬或高縮放距離
    const hh = dist * Math.tan(T.MathUtils.degToRad(r.camera.fov / 2)), hw = hh * r.camera.aspect;
    const right = new T.Vector3().setFromMatrixColumn(r.camera.matrixWorld, 0), up = new T.Vector3().setFromMatrixColumn(r.camera.matrixWorld, 1);
    look.addScaledVector(right, (x0 + x1) / 2 * hw).addScaledVector(up, (y0 + y1) / 2 * hh);
    dist *= Math.max((x1 - x0) / 2, (y1 - y0) / 2) / fill;
  } else dist = r.camera.position.distanceTo(r.controls.target);
  if (iso) { r.camera.position.copy(look).addScaledVector(dir, dist); r.controls.target.copy(look); }
  r.camera.near = dist / 50; r.camera.far = dist * 20; r.camera.updateProjectionMatrix();
  r.controls.minDistance = rad * 0.6; r.controls.maxDistance = dist * 3;
  const gr = Math.max(size.x, size.z) * 0.85 + 6; r.ground.scale.setScalar(gr); r.ring.scale.setScalar(gr);
  r.sun.position.set(c.x - rad * 1.2, rad * 2.4, c.z + rad * 1.6); r.sun.target.position.copy(c);
  const sc = r.sun.shadow.camera; sc.left = sc.bottom = -rad * 1.3; sc.right = sc.top = rad * 1.3; sc.near = 1; sc.far = rad * 6; sc.updateProjectionMatrix();
  r.person.position.set(box.min.x - 1.8, 0, box.max.z - 1);
}

// ── 白模、夜晚 ──
const CLAY = new T.MeshStandardMaterial({ color: '#e4e0d6', roughness: 0.9 });
function applyClay(obj, on) { obj.traverse(o => { if (!o.isMesh) return; if (on) { o.userData.mat ??= o.material; o.material = CLAY; } else if (o.userData.mat) o.material = o.userData.mat; }); }
function applyNight(r, on) {
  r.scene.background = new T.Color(on ? '#1b2633' : (THUMB_MODE ? '#e9e8e3' : '#efede7'));
  r.hemi.intensity = on ? 0.25 : 1.1; r.sun.intensity = on ? 0.35 : 2.4; r.sun.color.set(on ? '#9fb4d8' : '#fff3e2'); r.scene.environmentIntensity = on ? 0.12 : 0.55;
  r.holder.traverse(o => { if (!o.isMesh) return; for (const m of [].concat(o.material)) if (m.emissiveMap) m.emissiveIntensity = on ? 1 : 0; });
  for (const l of r.holder.userData.lights || []) l.visible = on;
}

// ── 清單 ──
const ERA_FILTERS = periods.filter(p => p.id !== 'future').map(p => ({ id: p.id, label: p.label, from: p.from, to: p.to }));
const state = { city: '', type: '', status: '', era: '', q: '', sort: 'featured' };
function initList() {
  $('sort').innerHTML = Object.entries(SORTS).map(([k, [label]]) => `<option value="${k}">${label}</option>`).join('');
  $('sort').value = state.sort;
  $('sort').onchange = () => { state.sort = $('sort').value; renderList(); };
  $('q').oninput = () => { state.q = $('q').value; renderList(); };
  addEventListener('keydown', e => { if (e.key === '/' && document.activeElement !== $('q') && !$('listView').hidden) { e.preventDefault(); $('q').focus(); } });
}
function facetButtons(el, key, entries) {
  el.innerHTML = entries.map(([v, n, label]) => `<button data-v="${esc(v)}" aria-pressed="${state[key] === v}">${esc(label || v || '全部')}<span>${n}</span></button>`).join('');
  el.onclick = e => { const btn = e.target.closest('button'); if (!btn) return; state[key] = state[key] === btn.dataset.v ? '' : btn.dataset.v; renderList(); };
}
function renderList() {
  const era = ERA_FILTERS.find(e => e.id === state.era);
  const base = { city: state.city, type: state.type, status: state.status, era, q: state.q };
  const list = sortBuildings(filterBuildings(ALL, base), state.sort, sizeOf, data.featured);
  // 各分面的數字＝套用其他條件後的筆數
  const f = k => facets(filterBuildings(ALL, { ...base, [k]: '' }))[k];
  $('fAll').innerHTML = `<button aria-pressed="${!state.city && !state.type && !state.status && !state.era}" id="clearAll">全部<span>${ALL.length}</span></button>`;
  $('clearAll').onclick = () => { Object.assign(state, { city: '', type: '', status: '', era: '', q: '' }); $('q').value = ''; renderList(); };
  facetButtons($('fCity'), 'city', f('city'));
  facetButtons($('fType'), 'type', f('type'));
  facetButtons($('fStatus'), 'status', f('status'));
  facetButtons($('fEra'), 'era', ERA_FILTERS.map(e => [e.id, filterBuildings(ALL, { ...base, era: e }).length, e.label]).filter(x => x[1]));
  $('count').textContent = list.length;
  $('grid').innerHTML = list.length ? list.map(card).join('') : '<p class="bv-empty">沒有符合的建物。換個條件試試。</p>';
  $('foot').textContent = `${ALL.length} 棟建物、${ALL.reduce((n, b) => n + b.versions.length, 0)} 個年代版本，模型與片場建物庫同一份。資料表：public/data/buildings.json`;
}
function yearsLabel(b) { const ys = b.versions.map(v => v.year); return ys.length > 1 ? `${ys[0]}–${ys[ys.length - 1]}・${ys.length} 個年代` : String(ys[0]); }
function card(b) {
  const t = thumbIndex[b.id];
  return `<a class="bv-card" href="${linksFor(b).self}" data-id="${b.id}">
    <span class="bv-thumb">${t ? `<img src="./thumbs/buildings/${b.id}.jpg?v=${t.v || 1}" alt="" loading="lazy">` : `<span class="bv-ph">${esc(b.name.slice(0, 2))}</span>`}
      ${b.status === '已拆除' ? '<span class="bv-tag gone">已拆除</span>' : ''}${b.versions.length > 1 ? `<span class="bv-tag">${b.versions.length} 個年代</span>` : ''}</span>
    <b>${esc(b.name)}</b><span class="bv-sub">${esc(b.city)}${b.district ? '・' + esc(b.district) : ''}</span>
    <span class="bv-dim">${esc(yearsLabel(b))}${t ? '・' + sizeText(t.size) : ''}</span></a>`;
}
$('grid').addEventListener('click', e => { const a = e.target.closest('a.bv-card'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); history.pushState(null, '', a.href); route(); });
$('backList').onclick = e => { e.preventDefault(); history.pushState(null, '', './buildings.html'); route(); };

// ── 單棟 ──
let cur = { b: null, vi: 0, token: 0, stats: null };
function route() {
  const q = new URLSearchParams(location.search), b = byId[q.get('id')];
  document.querySelector('.bv-main').classList.toggle('is-detail', !!b);
  if (!b) { anat?.dispose(); anat = null; $('detailView').hidden = true; $('listView').hidden = false; document.title = '建物檢視器｜今昔街影'; stopLoop(); renderList(); return; }
  $('listView').hidden = true; $('detailView').hidden = false;
  const vi = Math.max(0, Math.min(b.versions.length - 1, Number(q.get('v')) || 0));
  openBuilding(b, vi);
}
function openBuilding(b, vi) {
  const first = cur.b !== b; cur.b = b; cur.vi = vi; markSeen('buildings', b.id);
  document.title = `${b.name}｜建物檢視器｜今昔街影`;
  $('dCity').textContent = b.city; $('dName').textContent = b.name; $('dTitle').textContent = b.name; $('dEn').textContent = (b.nameEn || '').toUpperCase();
  $('dMeta').innerHTML = `${esc(b.city)}${b.district ? '・' + esc(b.district) : ''}<span>${esc(b.type)}</span><span class="st-${esc(b.status)}">${esc(b.status)}</span><span class="grade g${b.grade}" title="${esc(GRADES[b.grade])}">可信度 ${b.grade}</span>`;
  $('dSummary').textContent = b.summary;
  $('years').innerHTML = b.versions.map((v, i) => `<button role="tab" data-i="${i}" aria-selected="${i === vi}"><b>${v.year}</b><span>${esc(v.label)}</span></button>`).join('');
  $('years').hidden = b.versions.length < 2;
  $('years').onclick = e => { const btn = e.target.closest('button'); if (!btn) return; const i = +btn.dataset.i; history.replaceState(null, '', linksFor(b, i).self); openBuilding(b, i); };
  $('dSources').innerHTML = b.sources.map(s => `<li>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)} ↗</a>` : esc(s.label)}</li>`).join('') + (b.todo ? `<li class="todo">待補：${esc(b.todo)}</li>` : '');
  $('dLicense').textContent = data.license;
  renderLinks(); renderQc(); if (first) mountGame(b);
  for (const btn of $('years').children) btn.setAttribute('aria-selected', String(+btn.dataset.i === vi));
  showModel(b, vi, first);
}
// 遊戲邀請（遊戲台 src/game/invites.js）：這棟建物附近有時光走讀的鬼或關卡，就在連結列下方放一顆；沒有就不放
let gameSeq = 0;
function mountGame(b) {
  const host = $('dGame'), seq = ++gameSeq; host.replaceChildren();
  const box = document.createElement('div');
  import('../game/invites.js').then(m => m.mountInvite(box, { building: b.id }))
    .then(x => { if (x && seq === gameSeq) host.append(box); }).catch(err => console.warn('遊戲邀請', err));
}
function renderLinks() {
  const { b, vi } = cur, L = linksFor(b, vi), v = b.versions[vi];
  const a = (href, label, cls = '') => href ? `<a class="${cls}" href="${href}">${label}</a>` : '';
  const modernOnly = /place=osm/.test(L.street || ''); // 還沒有年代場景：先開現址的全臺街景
  $('dLinks').innerHTML = a(L.street, modernOnly ? '看現址 3D 街景（現代）' : `進 3D 街景・${v.year}`, 'primary') + a(L.studio, '帶進片場') + a(L.compare, '今昔對照')
    + a(chronScenes.has(b.scene) ? L.chronicle : null, '年代記') + a(L.map, '在島嶼全景上')
    + a(buildLogIds.has(b.id) ? './buildlog.html?id=' + encodeURIComponent(buildLogIds.get(b.id)) : null, '建造日誌（升級歷程）');
  const asset = assetById[v.asset];
  $('dNote').textContent = (asset?.note || '') + (v.params ? `（片場參數：${Object.entries(v.params).map(([k, x]) => `${asset?.params?.[k]?.label || k} ${x}`).join('、')}）` : '');
}
function renderQc() {
  const checks = qualityCheck(cur.b, cur.stats);
  $('dQc').innerHTML = checks.map(c => `<li class="${c.ok === true ? 'ok' : c.ok === 'warn' ? 'warn' : 'bad'}"><b>${esc(c.label)}</b><span>${esc(c.detail)}</span></li>`).join('')
    + `<li class="sum ${passed(checks) ? 'ok' : 'bad'}"><b>${passed(checks) ? '可以進街景' : '還不能進街景'}</b><span>${cur.stats ? '' : '量測中…'}</span></li>`;
}

let raf = 0, grow = null, anat = null;
function stopLoop() { cancelAnimationFrame(raf); raf = 0; }
async function showModel(b, vi, first) {
  const r = three(), token = ++cur.token;
  $('loading').hidden = false; $('loading').textContent = '模型載入中…';
  resize(); applyNight(r, r.night); startLoop();
  try {
    const { obj, stats, box } = await buildVersion(b, vi);
    if (token !== cur.token) return;
    applyClay(obj, r.clay);
    r.holder.clear(); r.holder.add(obj); applyNight(r, r.night);
    anat?.dispose(); anat = b.anatomy ? mountAnatomy({ T, model: obj.children[0] || obj, spec: b.versions[vi].labels === false ? { ...b.anatomy, labels: [] } : b.anatomy, stage: $('stage'), camera: r.camera }) : null;
    frame(r, box, { iso: first || !r.framed }); r.framed = true;
    cur.stats = stats; renderQc();
    obj.scale.y = 0.02; grow = { obj, t0: performance.now() }; // 年代切換：建物從地面長出來
    $('loading').hidden = true;
  } catch (e) { console.error(e); $('loading').textContent = '模型載入失敗：' + e.message; }
}
function startLoop() {
  if (raf) return;
  const r = three();
  const tick = now => {
    raf = requestAnimationFrame(tick);
    if (grow) { const k = Math.min(1, (now - grow.t0) / 650); grow.obj.scale.y = 0.02 + 0.98 * (1 - Math.pow(1 - k, 3)); if (k >= 1) grow = null; }
    r.controls.update(); r.renderer.render(r.scene, r.camera); anat?.update();
  };
  raf = requestAnimationFrame(tick);
}
function resize() {
  const r = three(), el = $('stage'), w = el.clientWidth, h = el.clientHeight;
  if (!w || !h) return; r.renderer.setSize(w, h, false); r.camera.aspect = w / h; r.camera.updateProjectionMatrix();
}
if (!THUMB_MODE) {
  new ResizeObserver(() => { if (!$('detailView').hidden) resize(); }).observe($('stage'));
  const toggle = (id, fn) => { $(id).onclick = () => { const on = $(id).getAttribute('aria-pressed') !== 'true'; $(id).setAttribute('aria-pressed', String(on)); fn(on); }; };
  toggle('tSpin', on => { three().controls.autoRotate = on; });
  toggle('tClay', on => { const r = three(); r.clay = on; applyClay(r.holder, on); });
  toggle('tPerson', on => { three().person.visible = on; });
  toggle('tNight', on => { const r = three(); r.night = on; applyNight(r, on); });
  $('tReset').onclick = () => { const r = three(); const box = new T.Box3().setFromObject(r.holder); if (!box.isEmpty()) frame(r, box); };
  three().controls.addEventListener('start', () => { const r = three(); if (r.controls.autoRotate) { r.controls.autoRotate = false; $('tSpin').setAttribute('aria-pressed', 'false'); } });
  addEventListener('keydown', e => {
    if ($('detailView').hidden || e.target.closest?.('input,select,textarea')) return;
    if (e.key === ' ') { e.preventDefault(); $('tSpin').click(); }
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && cur.b?.versions.length > 1) {
      const i = Math.max(0, Math.min(cur.b.versions.length - 1, cur.vi + (e.key === 'ArrowRight' ? 1 : -1)));
      if (i !== cur.vi) { history.replaceState(null, '', linksFor(cur.b, i).self); openBuilding(cur.b, i); }
    }
    if (e.key === 'Escape') $('backList').click();
  });
}

// ── 縮圖模式：逐棟算等角圖，給 tools/buildings/thumbs.mjs 收 ──
if (THUMB_MODE) {
  $('listView').hidden = true; $('detailView').hidden = false;
  const canvas = $('view'); canvas.style.width = '640px'; canvas.style.height = '480px';
  await loadLegacy(); const r = three(); r.renderer.setSize(640, 480, false); r.camera.aspect = 4 / 3; r.controls.autoRotate = false; applyNight(r, false);
  r.ring.visible = false;
  const out = [];
  for (const b of ALL) {
    const vi = Math.min(b.versions.length - 1, b.cover ?? 0);
    try {
      const { obj, stats, box } = await buildVersion(b, vi);
      r.holder.clear(); r.holder.add(obj); frame(r, box); r.person.visible = false; r.controls.update();
      r.renderer.render(r.scene, r.camera);
      out.push({ id: b.id, url: r.renderer.domElement.toDataURL('image/jpeg', 0.86), stats });
    } catch (e) { console.error(b.id, e); out.push({ id: b.id, error: String(e) }); }
  }
  window.__thumbs = out;
} else if (q0.get('qa') === 'parts') {
  // tools/qa/buildings-parts.mjs：逐棟逐年代量零件浮空／陷入，結果放 window.__partsQa
  await loadLegacy(); three();
  const out = [];
  for (const b of ALL) for (let vi = 0; vi < b.versions.length; vi++) {
    try { const { stats } = await buildVersion(b, vi); out.push({ id: b.id, v: b.versions[vi].year, asset: b.versions[vi].asset, parts: stats.parts, floats: stats.floats }); }
    catch (e) { out.push({ id: b.id, v: b.versions[vi].year, error: String(e) }); }
  }
  window.__partsQa = out;
} else {
  initList();
  route();
  addEventListener('popstate', route);
}
