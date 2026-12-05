// 今昔片場：獨立的搭景工具＋虛擬攝影棚。
//   左：建物庫（catalog.js）→ 點選或拖進畫面擺放
//   中：編輯視角（環繞、移動旋轉物件）／鏡頭視角（透過攝影機看，可直接操控）；右下小窗永遠顯示 CAM A
//   下：鏡頭時間軸（關鍵影格、播放、拖曳預覽）
//   右：物件參數、鏡頭（焦距、畫幅、光圈、滾轉、運鏡範本）、環境（時刻、天氣、調色）、輸出（錄影、拍照、GLB、鏡頭軌跡）
// 場景存成一份 JSON（doc.js），自動存在這個瀏覽器，也能下載、開啟、分享。
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadLegacy } from './legacy.js';
import { ASSETS, CATS, ERAS, assetById, paramsOf, filterAssets, centerOnGround } from './catalog.js';
import { emptyDoc, normalize, serialize, history, snap, newId, WEATHERS, encodeShare, decodeShare, bindDoc, newShot, lookOf, MAX_SHOTS } from './doc.js';
import { autoStreet } from './adjacency.js';
import { ASPECTS, aspectOf, LENSES, MOVES, MOVE_GROUPS, lapseEnd, DRONES, focalToVFov, sampleShot, shotLength, pathPoints, makeMove, makeDrone, flightPath, sortKeys, shotSize } from './shot.js';
import { listPlaces, openSceneFrame, bakeIn, erasOf, cacheGet, cachePut, setKey } from './set-scene.js';
import { TEMPLATES } from './templates.js';
import { TRANSITIONS, SUB_STYLES, timeline, locate, subsAt, clipRange, keySpan, normalizeSub, toSRT, fromSRT, MAX_SUBS, matchKeys } from './edit.js';
import { createComposer, drawSafeZones, setForcedMark } from './compose.js';
import { TIERS, resAllowed, clampRes, filmLimit, canDownload, DOWNLOADS } from './tier.js';
import { currentTier, onTierChange, revalidate, mountSupporterBox, requireSupporter } from '../shared/supporter.js';
import { shotPrompt, filmPrompts, vocabJSON, CAMERA_MOVES, eraOf as shotEra } from './camera-vocab.js';
import { parseLeadRef, leadRecipe, leadChoices, isPast } from '../shared/cast.js';
import { VARIANTS, REFRAME, SAFE_ZONES, variantShots, normalizeBrand, SITE_URL } from './reel.js';
import { studioParams, fromShotJSON, cameraPath, zipStore, matchEra, replyTarget, replyMessage, isAck } from './shot-package.js';
import { soundPlan, renderSoundtrack, BEDS, HITS, MUSIC_DEFAULT, musicPut, musicGet } from './audio.js';
import { parseCommand, applyOps, speechSupported, registerNoun } from './director.js';
import { aiSupported, aiReady, loadAI, aiRewrite, AI_SIZE } from './director-ai.js';
import { createEnv, createPost } from './env.js';
import { LUTS } from '../shared/look.js';
import { pickMime } from '../shared/clip.js';
import { canFrameRender, virtualClock, openEncoder, frameCount, probeClip } from '../shared/frame-render.js';
import { mountSiteNav } from '../shared/site-nav.js';
import { stampCredits, stampGLB, creditLine } from '../shared/credits.js';
import { mountRecipe, presetPersona } from './recipe.js';
import { recipe as personaRecipe } from '../shared/wardrobe.js';
import { createEraGrow } from '../shared/era-grow.js';
import { shareLinks, isWatch, shareText, shareTargets, linkCheck, watchInfo } from './share.js';
import { makeShareCard, deliverCard } from '../shared/share-card.js';
import { buildProgress, buildSchedule, countAt, buildHits, fiveActs, pacingCheck, PIXEL_LEVELS } from './build.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const STORE = 'tw-studio-v1';
const toast = (msg, ms = 2600) => { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), ms); };

mountSiteNav({ current: 'studio' });
// 建物身分表（public/data/buildings.json）：圖項 → 建物檢視器的哪一棟、第幾個年代
const buildingOf = {};
fetch('./data/buildings.json').then(r => r.json()).then(d => { for (const b of d.buildings) b.versions.forEach((v, i) => { buildingOf[v.asset] ??= { id: b.id, v: i }; }); }).catch(() => { });
await loadLegacy();
const kit = window.eraSceneKit(T, { materials: {} });
const ctx = { kit, year: () => shotEra(doc, doc.shot).year };   // year：年代換裝人物（固定主角 3D、依年代行人）用

// ── 渲染器與場景 ──
const canvas = $('view'), stage = $('stage');
const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false });
renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.toneMapping = T.ACESFilmicToneMapping; renderer.outputColorSpace = T.SRGBColorSpace;
const scene = new T.Scene();
const env = createEnv(scene, renderer);
const itemsRoot = new T.Group(); itemsRoot.name = '片場物件'; scene.add(itemsRoot);
const setRoot = new T.Group(); setRoot.name = '場景底景'; scene.add(setRoot);
// 底景沒有自己的燈：夜裡補一盞月光＋街燈散射的環境光，免得整片黑掉（片場物件的路燈照樣會亮）
const setFill = new T.HemisphereLight('#8ea2c8', '#4a3f33', 0); scene.add(setFill);
const editorGroup = new T.Group(); editorGroup.name = '編輯輔助'; scene.add(editorGroup);
const grid = new T.GridHelper(400, 80, '#5d6a60', '#5d6a60'); grid.material.transparent = true; grid.material.opacity = 0.16; grid.position.y = 0.04; editorGroup.add(grid);

const editorCam = new T.PerspectiveCamera(50, 1, 0.3, 6000); editorCam.position.set(60, 55, 90);
const shotCam = new T.PerspectiveCamera(30, 2.39, 0.15, 6000); shotCam.name = 'CAM A';
const editCtl = new OrbitControls(editorCam, canvas); editCtl.target.set(0, 4, 0); editCtl.enableDamping = true; editCtl.maxPolarAngle = Math.PI * 0.495;
const shotCtl = new OrbitControls(shotCam, canvas); shotCtl.enabled = false; shotCtl.rotateSpeed = 0.45; shotCtl.zoomSpeed = 0.6; shotCtl.maxPolarAngle = Math.PI * 0.53;
const tc = new TransformControls(editorCam, canvas); tc.setTranslationSnap(0.5); tc.setRotationSnap(rad(15)); tc.showY = false;
const tcHelper = tc.getHelper(); editorGroup.add(tcHelper);
// 攝影機模型：機身＋短視錐（不畫到遠平面）
const proxy = new T.PerspectiveCamera(30, 2.39, 0.2, 5);
const camHelper = new T.CameraHelper(proxy); editorGroup.add(camHelper);
const camBody = new T.Group(), camMat = new T.MeshBasicMaterial({ color: '#d1ab68' });
camBody.add(new T.Mesh(new T.BoxGeometry(0.5, 0.42, 0.8), new T.MeshBasicMaterial({ color: '#2a2a28' })));
const lens = new T.Mesh(new T.CylinderGeometry(0.14, 0.18, 0.35, 12), camMat); lens.rotation.x = Math.PI / 2; lens.position.z = -0.55; camBody.add(lens);
editorGroup.add(camBody);
const pathLine = new T.Line(new T.BufferGeometry(), new T.LineBasicMaterial({ color: '#d1ab68', depthTest: false, transparent: true })); pathLine.renderOrder = 5; editorGroup.add(pathLine);
const keyDots = new T.Group(); editorGroup.add(keyDots);
const selBox = new T.Box3Helper(new T.Box3(), '#d1ab68'); selBox.visible = false; editorGroup.add(selBox);

// ── 狀態 ──
let seq = false; // 全片播放中（照剪輯時間軸，一鏡接一鏡）
const film = { on: false, t: 0, fx: null }; // 全片模式：畫面疊上轉場與字幕，時間是全片時間
// 副版（reel.js）：同一份剪輯換畫幅輸出。套用時 doc.shots 暫時換成重新構圖的複本，saved 是主版；副版期間的修改不存檔
const variant = { key: 'main', saved: null, safe: true };
const composer = createComposer();
// 輸出分級（tier.js）：免費 720p＋浮水印＋60 秒；支持者通行證解鎖（src/shared/supporter.js）
let tier = currentTier();
const applyTier = t => { tier = t; setForcedMark(!!TIERS[tier].markLocked); if ($('tab-out')?.childElementCount && !recorder) renderOutPanel(); };
setForcedMark(!!TIERS[tier].markLocked);
/** 下載關卡：免費只有影片，其餘跳出支持者解鎖（tier.js DOWNLOADS） */
const allow = k => canDownload(k, tier) || requireSupporter(DOWNLOADS[k][0]);
const lockTag = k => canDownload(k, tier) ? '' : ' <small class="st-lock">★</small>';
onTierChange(applyTier); revalidate().then(t => { if (t !== tier) applyTier(t); });
let doc = emptyDoc(), selected = null, mode = 'edit', tool = 'translate', playing = false, playT = 0, previewing = false, recorder = null;
const built = new Map(); // id → { holder, sig }
const hist = history();
const params = new URLSearchParams(location.search);
// 片場直連：從劇本工具「在片場開這一鏡」開的分頁，拍好可直接「傳回劇本」（shot-package.js replyTarget）
const reply = replyTarget(params);
// 觀看模式（作品分享頁 studio.html?watch=1#s=…）：只看片，不改、不存到這台電腦的片場
const watching = isWatch(location.search);
if (watching) document.body.classList.add('st-watch');
const persist = str => { if (!watching) try { localStorage.setItem(STORE, str); } catch { } };

// ── 物件建構 ──
const glbCache = new Map(), loader = new GLTFLoader();
function loadGLB(url) {
  if (!glbCache.has(url)) glbCache.set(url, new Promise((res, rej) => loader.load(url, g => res(g.scene), undefined, rej)));
  return glbCache.get(url);
}
function prepare(obj) { obj.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); return obj; }
function buildAsset(asset, p) {
  if (asset.glb) {
    const holder = new T.Group();
    loadGLB(asset.glb).then(src => { holder.add(prepare(centerOnGround(T, src.clone(true)))); refreshSelection(); queueAuto(); }).catch(err => { console.warn(err); toast('模型載入失敗：' + asset.name); });
    return holder;
  }
  try { return prepare(asset.build(T, p, ctx)); } catch (err) { console.error(asset.id, err); toast('建物蓋不出來：' + asset.name); return new T.Group(); }
}
function sync() {
  const live = new Set();
  // 自動街景：相鄰街屋的騎樓統一深度（src/studio/adjacency.js）
  const arcadeOf = doc.env.autoStreet !== false ? autoStreet(doc.items).arcade : new Map();
  for (const it of doc.items) {
    const asset = assetById[it.asset]; if (!asset) continue;
    live.add(it.id);
    const p = paramsOf(asset, it.params); if (arcadeOf.has(it.id)) p.arcade = arcadeOf.get(it.id);
    const sig = it.asset + JSON.stringify(p);
    let b = built.get(it.id);
    if (!b || b.sig !== sig) {
      if (b) disposeHolder(b.holder);
      const holder = new T.Group(); holder.userData.itemId = it.id; holder.add(buildAsset(asset, p));
      itemsRoot.add(holder); b = { holder, sig }; built.set(it.id, b);
      if (selected === it.id) tc.attach(holder);
    }
    b.holder.position.set(it.at[0], it.y || 0, it.at[1]); b.holder.rotation.set(0, rad(it.yaw || 0), 0); b.holder.scale.setScalar(it.scale || 1);
  }
  for (const [id, b] of built) if (!live.has(id)) { disposeHolder(b.holder); built.delete(id); }
  if (selected && !live.has(selected)) select(null);
  syncAuto();
  env.apply(doc.env);
  refreshSelection();
}
function disposeHolder(h) {
  if (tc.object === h) tc.detach();
  h.traverse(o => { if (o.userData?.releaseSurface) { try { window.disposeShopHouse(o); } catch { } } if (o.isLight) o.dispose?.(); });
  h.removeFromParent();
}
const itemOf = id => doc.items.find(i => i.id === id);

// ── 自動街景：依鄰接補上的物件（人行道緣石、路燈、站前廣場、椰子樹）。不能選取，關掉「自動街景」就消失 ──
const autoBuilt = new Map();   // key → { holder, sig }
function sizeOf(it) {
  const b = built.get(it.id); if (!b) return null; if (b.size) return b.size;
  const h = b.holder, r = h.rotation.y, sc = h.scale.x; h.rotation.y = 0; h.scale.setScalar(1); h.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(h); h.rotation.y = r; h.scale.setScalar(sc); h.updateMatrixWorld(true);
  if (box.isEmpty()) return null;
  const v = box.getSize(new T.Vector3()); b.size = [v.x * sc, v.z * sc]; return b.size;
}
let autoTimer = 0;
function queueAuto() { clearTimeout(autoTimer); autoTimer = setTimeout(syncAuto, 60); }
function syncAuto() {
  const extras = doc.env.autoStreet !== false ? autoStreet(doc.items, sizeOf).extras : [];
  const keep = new Set();
  extras.forEach((x, k) => {
    const asset = assetById[x.asset]; if (!asset) return;
    const key = x.auto + k, sig = JSON.stringify(x); keep.add(key);
    let a = autoBuilt.get(key);
    if (a?.sig === sig) return;
    if (a) disposeHolder(a.holder);
    const holder = new T.Group(); holder.userData.auto = x.auto; holder.add(buildAsset(asset, paramsOf(asset, x.params)));
    holder.position.set(x.at[0], 0, x.at[1]); holder.rotation.y = rad(x.yaw || 0);
    itemsRoot.add(holder); autoBuilt.set(key, { holder, sig });
  });
  for (const [key, a] of autoBuilt) if (!keep.has(key)) { disposeHolder(a.holder); autoBuilt.delete(key); }
  env.apply(doc.env);
}

// ── 場景底景：整個 3D 景點（某年代、節日換裝）當拍攝場地（set-scene.js） ──
let setLoaded = '', setBusy = null, setMats = [], setNightAt = -1, setGot = null;
function clearSet() {
  if (grow.active) grow.finish(); buildCache = null;
  setRoot.traverse(o => { if (o.isMesh) o.geometry?.dispose(); });
  setRoot.clear(); setLoaded = ''; setMats = []; setNightAt = -1; setGot = null;
  env.ground.visible = true; grid.visible = true;
}
function setBusyNote(t) { const n = $('setBusy'); if (!n) return; n.hidden = !t; n.textContent = t || ''; }
async function fetchSet(s, onStatus) {
  const key = setKey(s), hit = await cacheGet(key);
  if (hit?.glb) return hit;
  const fr = openSceneFrame(s.src, { theme: s.theme, onStatus });
  try {
    const ctx = await fr.ready;
    const { glb, meta } = await bakeIn(ctx, { era: s.era, year: s.year, theme: s.theme }, onStatus);
    const got = { glb, meta, eras: erasOf(ctx.api) };
    await cachePut(key, got); return got;
  } finally { fr.close(); }
}
// 搬進來的模型：拿掉光源、開陰影；會發光的材質（窗、招牌）改成跟著片場的日夜
function prepareSet(root) {
  const lights = [];
  root.traverse(o => {
    if (o.isLight) { lights.push(o); return; }
    if (!o.isMesh) return;
    if (o.isSkinnedMesh) o.frustumCulled = false;
    o.receiveShadow = true;
    const g = o.geometry; g.computeBoundingBox?.(); const b = g.boundingBox;
    o.castShadow = !(b && b.max.y - b.min.y < 0.3 && Math.max(b.max.x - b.min.x, b.max.z - b.min.z) > 60);   // 大片地面不投影
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || !m.emissive) continue;
      if (m.emissive.r + m.emissive.g + m.emissive.b > 0.02 || m.emissiveMap) { setMats.push({ m, base: m.emissiveIntensity || 1 }); m.emissiveIntensity = 0; }
    }
  });
  lights.forEach(l => l.removeFromParent());
}
function syncSetNight() {
  syncSetFill();
  if (!setMats.length) return;
  const on = doc.env.lights !== false ? env.night : 0; if (Math.abs(on - setNightAt) < 0.01) return;
  setNightAt = on; for (const x of setMats) x.m.emissiveIntensity = x.base * on;
}
function syncSetFill() { const v = setLoaded ? 1.6 * env.night : 0; if (Math.abs(setFill.intensity - v) > 0.005) setFill.intensity = v; }
// 沿用景點當時的鏡位、時刻、天氣
const mmOfFov = fov => Math.round(Math.min(200, Math.max(14, 12 / Math.tan(rad(fov || 40) / 2))));
function adoptSetView(meta) {
  const c = meta?.cam;
  if (c?.pos && c?.target) {
    live.pos.fromArray(c.pos); live.target.fromArray(c.target); live.focal = mmOfFov(c.fov); live.roll = 0; shotCtl.target.copy(live.target); liveToDoc();
    const back = live.pos.clone().sub(live.target).setY(0); if (back.lengthSq() < 1) back.set(0, 0, 1);
    editCtl.target.copy(live.target); editorCam.position.copy(live.pos).addScaledVector(back.normalize(), 30).add(new T.Vector3(0, 22, 0));
  }
  if (Number.isFinite(meta?.hour)) doc.env.hour = meta.hour;
  if (meta?.weather && WEATHERS[meta.weather]) doc.env.weather = meta.weather;
}
async function applySet({ adopt = false } = {}) {
  const s = doc.set;
  if (!s) { if (setLoaded) { clearSet(); renderEnvPanel(); } return; }
  const key = setKey(s); if (key === setLoaded) return;
  const my = {}; setBusy = my;
  setBusyNote(`正在把「${s.name}${s.year ? ' ' + s.year : ''}」搬進片場…`);
  try {
    const got = await fetchSet(s, t => { if (setBusy === my) setBusyNote(t); });
    if (setBusy !== my) return;
    setBusyNote('組裝模型…');
    const gltf = await loader.parseAsync(got.glb, './');
    if (setBusy !== my) return;
    clearSet(); prepareSet(gltf.scene); setRoot.add(gltf.scene); setLoaded = key; setGot = got;
    env.ground.visible = false; grid.visible = false;
    // 記下年代清單與出處（下次不用開景點頁就能列出年代）
    const m = got.meta || {};
    s.eras = (got.eras || []).filter(e => !e.goto).map(e => ({ id: e.id, year: e.year, name: e.name }));
    if (m.era) { s.era = String(m.era.id); s.year = String(m.era.year || ''); s.eraName = m.era.name || ''; }
    s.credits = (m.credits || []).slice(0, 6);
    if (adopt) { adoptSetView(m); applyShotCam(); }
    if (doc.title === s.name && s.year) { doc.title = `${s.name} ${s.year}`; $('title').value = doc.title; }
    env.apply(doc.env); setNightAt = -1; syncSetNight();
    commit({ rebuild: false }); renderAllPanels();
    toast(`底景：${s.name}${s.year ? ' · ' + s.year : ''}（可在上面繼續擺建物、拍攝）`, 4200);
  } catch (err) { console.error(err); if (setBusy === my) toast('底景載入失敗：' + (err?.message || err), 5000); }
  finally { if (setBusy === my) { setBusy = null; setBusyNote(''); } }
}
function useSet(set, { fresh = false, adopt = true } = {}) {
  if (fresh) { const d = emptyDoc(`${set.name}${set.year ? ' ' + set.year : ''}`); d.items = []; d.shot.keys = []; d.env = { ...d.env, ground: 'studio' }; d.set = set; doc = d; $('title').value = doc.title; select(null); sync(); setShotFromDoc(); playT = 0; thumbsOf.clear(); renderAllPanels(); renderStrip(); drawPath(); drawKeyMarks(); }
  else doc.set = set;
  commit({ rebuild: false });
  return applySet({ adopt });
}

// ── 存檔、復原 ──
let saveTimer = 0;
function commit({ rebuild = true } = {}) {
  if (rebuild) sync();
  if (variant.saved) { drawPath(); drawKeyMarks(); return; } // 副版預覽中：不進復原、不存檔
  hist.push(doc); $('undo').disabled = !hist.canUndo; $('redo').disabled = !hist.canRedo;
  clearTimeout(saveTimer); saveTimer = setTimeout(() => persist(serialize(doc)), 500);
  drawPath(); drawKeyMarks(); queueStrip();
}
function load(raw, msg) {
  const { doc: d, dropped } = normalize(raw, id => !!assetById[id]);
  variant.saved = null; variant.key = 'main';
  doc = d; select(null); $('title').value = doc.title; sync(); commit({ rebuild: false });
  setShotFromDoc(); playT = 0; previewing = false; thumbsOf.clear(); film.t = 0; composer.clear(); renderAllPanels(); renderStrip(); renderEditBar(); applySet(); resize();
  if (dropped.length) toast(`有 ${dropped.length} 個物件不在建物庫裡，已略過`); else if (msg) toast(msg);
}

// ── 選取與變形 ──
function select(id) {
  selected = id; const b = id && built.get(id);
  if (b && mode === 'edit') tc.attach(b.holder); else tc.detach();
  refreshSelection(); renderObjPanel();
}
function refreshSelection() {
  const b = selected && built.get(selected);
  if (!b) { selBox.visible = false; return; }
  selBox.box.setFromObject(b.holder); selBox.visible = !selBox.box.isEmpty();
}
tc.addEventListener('dragging-changed', e => { editCtl.enabled = !e.value; });
tc.addEventListener('objectChange', () => {
  const it = itemOf(selected), h = tc.object; if (!it || !h) return;
  const s = $('snap').checked;
  it.at = [s ? snap(h.position.x, 0.5) : +h.position.x.toFixed(2), s ? snap(h.position.z, 0.5) : +h.position.z.toFixed(2)];
  it.y = +Math.max(0, h.position.y).toFixed(2); it.yaw = +deg(h.rotation.y).toFixed(1);
  h.position.set(it.at[0], it.y, it.at[1]); refreshSelection(); updateObjFields();
});
tc.addEventListener('mouseUp', () => commit({ rebuild: false }));
function setTool(t) { tool = t; tc.setMode(t); tc.showX = tc.showZ = t === 'translate'; tc.showY = t === 'rotate'; $('toolMove').setAttribute('aria-pressed', t === 'translate'); $('toolRotate').setAttribute('aria-pressed', t === 'rotate'); }
setTool('translate');
$('toolMove').onclick = () => setTool('translate'); $('toolRotate').onclick = () => setTool('rotate');
$('snap').onchange = () => { tc.setTranslationSnap($('snap').checked ? 0.5 : null); tc.setRotationSnap($('snap').checked ? rad(15) : null); };

// 點選：只在沒拖曳時算點擊
const ray = new T.Raycaster(), ndc = new T.Vector2(), groundPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);
let down = null;
canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('contextmenu', e => { if (plan) { e.preventDefault(); plan.pts.pop(); renderPlan(); } });
canvas.addEventListener('pointerup', e => {
  if (plan && down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) <= 4 && e.button === 0) {
    const p = planPick(e); if (!p) return;
    if (plan.pickTarget) { plan.target = [p.x, p.y + 2, p.z]; plan.pickTarget = false; } else plan.pts.push([+p.x.toFixed(2), +p.z.toFixed(2)]);
    renderPlan(); return;
  }
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4 || mode !== 'edit' || tc.dragging || e.button !== 0) return;
  setNdc(e); ray.setFromCamera(ndc, editorCam);
  const hit = ray.intersectObjects(itemsRoot.children, true).find(h => h.object.visible && !h.object.isSprite);
  let o = hit?.object; while (o && !o.userData.itemId) o = o.parent;
  select(o ? o.userData.itemId : null);
});
function setNdc(e) { const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); }
function groundAt(e) { setNdc(e); ray.setFromCamera(ndc, mode === 'edit' ? editorCam : shotCam); const p = new T.Vector3(); return ray.ray.intersectPlane(groundPlane, p) ? p : null; }

function addItem(assetId, at, yaw = 0, raw = {}) {
  const asset = assetById[assetId]; if (!asset) return;
  const p = paramsOf(asset, raw);
  const it = { id: newId(), asset: assetId, at: [snap(at[0], 0.5), snap(at[1], 0.5)], y: 0, yaw, scale: 1, params: p };
  doc.items.push(it); commit(); select(it.id); toast('已放入：' + asset.name);
}
function removeSelected() { if (!selected) return; doc.items = doc.items.filter(i => i.id !== selected); select(null); commit(); }
function duplicateSelected() {
  const it = itemOf(selected); if (!it) return;
  const c = structuredClone(it); c.id = newId(); const a = rad(it.yaw || 0); c.at = [it.at[0] + Math.cos(a) * 6, it.at[1] - Math.sin(a) * 6];
  doc.items.push(c); commit(); select(c.id);
}

// ── 鏡頭 ──
const live = { pos: new T.Vector3(), target: new T.Vector3(), focal: 35, roll: 0 };
function setShotFromDoc() { const c = doc.shot.cam; live.pos.fromArray(c.pos); live.target.fromArray(c.target); live.focal = c.focal; live.roll = c.roll; shotCtl.target.copy(live.target); }
function liveToDoc() { doc.shot.cam = { pos: live.pos.toArray().map(v => +v.toFixed(3)), target: live.target.toArray().map(v => +v.toFixed(3)), focal: +live.focal.toFixed(1), roll: +live.roll.toFixed(1) }; }
function applyShotCam() {
  const A = aspectOf(doc.shot.aspect);
  shotCam.position.copy(live.pos); shotCam.up.set(0, 1, 0); shotCam.lookAt(live.target); shotCam.rotateZ(rad(live.roll));
  shotCam.fov = focalToVFov(live.focal, A); shotCam.aspect = A; shotCam.updateProjectionMatrix();
  proxy.position.copy(shotCam.position); proxy.quaternion.copy(shotCam.quaternion); proxy.fov = shotCam.fov; proxy.aspect = A; proxy.far = 4 + live.focal / 25; proxy.updateProjectionMatrix(); proxy.updateMatrixWorld(); camHelper.update();
  camBody.position.copy(shotCam.position); camBody.quaternion.copy(shotCam.quaternion);
}
shotCtl.addEventListener('start', () => { stopPlay(); previewing = false; });
shotCtl.addEventListener('change', () => { live.pos.copy(shotCam.position); live.target.copy(shotCtl.target); });
shotCtl.addEventListener('end', () => { liveToDoc(); commit({ rebuild: false }); updateCamReadouts(); });
function copyEditorToShot() { stopPlay(); previewing = false; live.pos.copy(editorCam.position); live.target.copy(editCtl.target); shotCtl.target.copy(live.target); liveToDoc(); commit({ rebuild: false }); toast('攝影機已移到目前的編輯視角'); }
function previewAt(t) {
  const s = sampleShot(doc.shot.keys, t, doc.shot.ease); if (!s) return;
  previewing = true; live.pos.fromArray(s.pos); live.target.fromArray(s.target); live.focal = s.focal; live.roll = s.roll; shotCtl.target.copy(live.target);
}
const duration = () => Math.max(shotLength(doc.shot.keys), doc.shot.keys.length ? 0.5 : 0);
function hourAt(t) { const L = doc.shot.lapseTo, D = duration(); return L == null || !D ? doc.env.hour : doc.env.hour + (L - doc.env.hour) * Math.min(1, t / D); }
function play() { setFilm(false); if (doc.shot.keys.length < 2) { toast('先加兩個以上的關鍵影格，或在「鏡頭」套用運鏡範本'); return; } if (playT >= duration() - 0.01) playT = 0; playing = true; $('play').textContent = '❚❚'; }
function stopPlay() { if (!playing) return; stopFilmAudio(); playing = false; seq = false; $('play').textContent = '▶'; $('playAll').textContent = '▶▶ 全片'; env.apply(doc.env); renderStrip(); renderEditBar(); }
$('play').onclick = () => playing ? stopPlay() : play();
$('scrub').oninput = e => { stopPlay(); playT = +e.target.value; previewAt(playT); env.apply({ ...doc.env, hour: hourAt(playT) }); updateTime(); };
function addKeyAt(t) {
  stopPlay(); const keys = doc.shot.keys.filter(k => Math.abs(k.t - t) > 0.05);
  keys.push({ t: +t.toFixed(2), pos: live.pos.toArray().map(v => +v.toFixed(3)), target: live.target.toArray().map(v => +v.toFixed(3)), focal: +live.focal.toFixed(1), roll: +live.roll.toFixed(1) });
  doc.shot.keys = sortKeys(keys); liveToDoc(); commit({ rebuild: false }); renderCamPanel(); toast(`已記下 ${t.toFixed(1)} 秒的鏡位`);
}
$('addKey').onclick = () => { const D = duration(); addKeyAt(doc.shot.keys.length && Math.abs(playT - D) < 0.05 && !previewing ? D + 3 : playT); };
function drawPath() {
  const pts = pathPoints(doc.shot.keys);
  pathLine.geometry.dispose(); pathLine.geometry = new T.BufferGeometry().setFromPoints(pts.map(p => new T.Vector3(...p))); pathLine.visible = pts.length > 1;
  keyDots.clear(); for (const k of sortKeys(doc.shot.keys)) { const d = new T.Mesh(new T.SphereGeometry(0.35, 10, 8), camMat); d.position.fromArray(k.pos); keyDots.add(d); }
}
function drawKeyMarks() {
  const D = Math.max(duration(), 1); $('scrub').max = D.toFixed(2);
  $('keyMarks').innerHTML = sortKeys(doc.shot.keys).map((k, i) => `<button style="left:${k.t / D * 100}%" data-k="${i}" title="第 ${i + 1} 格 · ${k.t.toFixed(1)} 秒 · ${k.focal}mm">◆</button>`).join('');
  $('keyMarks').querySelectorAll('button').forEach(b => b.onclick = () => gotoKey(+b.dataset.k));
  updateTime();
}
function gotoKey(i) { const k = sortKeys(doc.shot.keys)[i]; if (!k) return; stopPlay(); playT = k.t; previewAt(k.t); updateTime(); }
function updateTime() { $('scrub').value = playT; $('timeOut').textContent = `${playT.toFixed(1)} / ${duration().toFixed(1)} 秒`; }
$('loop').checked = false;

// ── 視角切換與畫面大小 ──
function setMode(m) {
  mode = m; $('editView').setAttribute('aria-pressed', m === 'edit'); $('shotView').setAttribute('aria-pressed', m === 'shot');
  editCtl.enabled = m === 'edit'; shotCtl.enabled = m === 'shot'; stage.classList.toggle('shot', m === 'shot');
  if (m === 'shot') { tc.detach(); shotCtl.target.copy(live.target); } else if (selected) select(selected);
  $('frame').hidden = m !== 'shot'; $('pip').hidden = m === 'shot'; $('filmFx').hidden = !(film.on && m === 'shot'); resize();
}
$('editView').onclick = () => { setFilm(false); setMode('edit'); }; $('shotView').onclick = () => setMode('shot');
let post = null, box = { x: 0, y: 0, w: 1, h: 1 };
function resize() {
  const W = stage.clientWidth, H = stage.clientHeight; if (!W || !H) return;
  if (recorder) return;
  if (mode === 'shot') {
    const A = aspectOf(doc.shot.aspect), w = W / H > A ? H * A : W, h = w / A;
    box = { x: (W - w) / 2, y: (H - h) / 2, w, h };
  } else box = { x: 0, y: 0, w: W, h: H };
  Object.assign(canvas.style, { left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px' });
  renderer.setSize(box.w, box.h, false); post?.setSize(box.w, box.h);
  editorCam.aspect = box.w / box.h; editorCam.updateProjectionMatrix();
  Object.assign($('frame').style, { left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px' });
  layoutPip();
}
function layoutPip() {
  const A = aspectOf(doc.shot.aspect), W = stage.clientWidth, H = stage.clientHeight;
  let w = Math.min(W * 0.3, 360), h = w / A; if (h > H * 0.42) { h = H * 0.42; w = h * A; }
  Object.assign($('pip').style, { width: w + 'px', height: h + 'px' });
}
new ResizeObserver(resize).observe(stage);
post = createPost(renderer, scene, shotCam);

// ── 拖放、建物庫 ──
stage.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
stage.addEventListener('drop', e => { e.preventDefault(); const id = e.dataTransfer.getData('text/x-asset'); const p = groundAt(e); if (id && p) addItem(id, [p.x, p.z], defaultYaw()); });
const defaultYaw = () => { const c = mode === 'edit' ? editorCam : shotCam, d = new T.Vector3(); c.getWorldDirection(d); return Math.round(deg(Math.atan2(-d.x, -d.z)) / 15) * 15; };
let libState = { q: '', cat: '', era: '' };
function renderLibrary() {
  $('libCats').innerHTML = [['', '全部'], ...Object.entries(CATS)].map(([k, n]) => `<button data-cat="${k}" aria-pressed="${libState.cat === k}">${n}</button>`).join('');
  $('libEras').innerHTML = [['', '所有年代'], ...Object.entries(ERAS).filter(([k]) => k !== 'any')].map(([k, n]) => `<button data-era="${k}" aria-pressed="${libState.era === k}">${n}</button>`).join('');
  $('libCats').querySelectorAll('button').forEach(b => b.onclick = () => { libState.cat = b.dataset.cat; renderLibrary(); });
  $('libEras').querySelectorAll('button').forEach(b => b.onclick = () => { libState.era = b.dataset.era; renderLibrary(); });
  const list = filterAssets(ASSETS, libState);
  $('libList').innerHTML = list.length ? list.map(a => `<button class="st-card" draggable="true" data-id="${a.id}" title="${esc(a.note)}"><span class="thumb" data-thumb="${a.id}" style="${thumbs.has(a.id) ? `background-image:url(${thumbs.get(a.id)})` : ''}"></span><span class="meta"><strong>${esc(a.name)}</strong><small>${esc(CATS[a.cat])}${a.year ? '・' + esc(a.year) : ''}</small><em>${a.era.filter(e => e !== 'any').map(e => ERAS[e]).join('・') || '通用'}</em></span></button>`).join('') : '<p class="st-empty">找不到符合的建物。</p>';
  $('libList').querySelectorAll('.st-card').forEach(c => {
    c.onclick = () => { const t = mode === 'edit' ? editCtl.target : live.target; addItem(c.dataset.id, [t.x, t.z], defaultYaw()); };
    c.ondragstart = e => { e.dataTransfer.setData('text/x-asset', c.dataset.id); e.dataTransfer.effectAllowed = 'copy'; };
  });
  queueThumbs(list);
}
$('libSearch').oninput = e => { libState.q = e.target.value; renderLibrary(); };

// 建物縮圖：另開一個小渲染器逐一拍，拍完就關掉
const thumbs = new Map(); let thumbQ = [], thumbR = null, thumbBusy = false;
function queueThumbs(list) { for (const a of list) if (!thumbs.has(a.id) && !thumbQ.includes(a)) thumbQ.push(a); pumpThumbs(); }
async function pumpThumbs() {
  if (thumbBusy) return; thumbBusy = true;
  while (thumbQ.length) {
    const a = thumbQ.shift(); if (thumbs.has(a.id)) continue;
    try { thumbs.set(a.id, await shootThumb(a)); const el = document.querySelector(`[data-thumb="${a.id}"]`); if (el) el.style.backgroundImage = `url(${thumbs.get(a.id)})`; } catch (err) { console.warn('縮圖', a.id, err); thumbs.set(a.id, ''); }
    await new Promise(r => setTimeout(r, 30));
  }
  thumbBusy = false; if (thumbR) { thumbR.dispose(); thumbR.forceContextLoss(); thumbR = null; }
}
async function shootThumb(a) {
  if (!thumbR) { thumbR = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); thumbR.setSize(176, 128, false); thumbR.toneMapping = T.ACESFilmicToneMapping; thumbR.toneMappingExposure = 0.95; thumbR.outputColorSpace = T.SRGBColorSpace; }
  const s = new T.Scene(); s.background = new T.Color('#e6e3d6');
  s.add(new T.HemisphereLight('#ffffff', '#9a8f78', 2.2)); const d = new T.DirectionalLight('#fff4e0', 2.6); d.position.set(-40, 70, 60); s.add(d);
  const p = paramsOf(a, {}); let o;
  if (a.glb) o = centerOnGround(T, (await loadGLB(a.glb)).clone(true)); else o = a.build(T, p, ctx);
  o.traverse(x => { if (x.isSprite) x.visible = false; }); s.add(o);
  const b = new T.Box3().setFromObject(o), sph = b.getBoundingSphere(new T.Sphere()), cam = new T.PerspectiveCamera(30, 176 / 128, 0.1, 5000);
  const r = Math.max(0.8, sph.radius) / Math.sin(rad(15)) * 0.82; cam.position.copy(sph.center).add(new T.Vector3(0.55, 0.42, 0.72).normalize().multiplyScalar(r)); cam.lookAt(sph.center);
  thumbR.render(s, cam); const url = thumbR.domElement.toDataURL('image/jpeg', 0.82);
  s.remove(o); return url;
}

// ── 右側面板 ──
document.querySelectorAll('.st-tabs [role=tab]').forEach(b => b.onclick = () => showTab(b.dataset.tab));
function showTab(k) { document.querySelectorAll('.st-tabs [role=tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === k)); for (const n of ['obj', 'cam', 'env', 'out']) $('tab-' + n).hidden = n !== k; if (k === 'out' && !recorder) renderOutPanel(); }
const field = (d, k, v) => {
  const id = 'p_' + k;
  if (d.type === 'range') return `<label class="st-f range" for="${id}"><span>${esc(d.label)}</span><output id="${id}_o">${v}${d.unit || ''}</output><input id="${id}" data-k="${k}" type="range" min="${d.min}" max="${d.max}" step="${d.step}" value="${v}"></label>`;
  if (d.type === 'select') return `<label class="st-f" for="${id}"><span>${esc(d.label)}</span><select id="${id}" data-k="${k}">${d.options.map(([o, n]) => `<option value="${o}" ${o === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  if (d.type === 'bool') return `<label class="st-f check" for="${id}"><span>${esc(d.label)}</span><input id="${id}" data-k="${k}" type="checkbox" ${v ? 'checked' : ''}></label>`;
  if (d.type === 'color') return `<label class="st-f" for="${id}"><span>${esc(d.label)}</span><input id="${id}" data-k="${k}" type="color" value="${v}"></label>`;
  return `<label class="st-f" for="${id}"><span>${esc(d.label)}</span><input id="${id}" data-k="${k}" type="text" maxlength="${d.max || 12}" value="${esc(v)}"></label>`;
};
function renderObjPanel() {
  const host = $('tab-obj'), it = itemOf(selected), a = it && assetById[it.asset];
  if (!it || !a) {
    host.innerHTML = `<div class="st-sec"><span class="kicker">SET DRESSING</span><h3>物件</h3><p class="st-note">在畫面上點一個物件來調整，或從左邊建物庫放新的進來。</p>
      <p class="st-note">場景裡有 <b>${doc.items.length}</b> 個物件。</p><ul class="st-items">${doc.items.map(i => `<li><button data-sel="${i.id}">${esc(i.name || assetById[i.asset]?.name || i.asset)}</button></li>`).join('')}</ul></div>`;
    host.querySelectorAll('[data-sel]').forEach(b => b.onclick = () => { select(b.dataset.sel); focusSelected(); });
    return;
  }
  const p = paramsOf(a, it.params);
  host.innerHTML = `<div class="st-sec"><span class="kicker">${esc(CATS[a.cat])}${a.year ? ' · ' + esc(a.year) : ''}</span><h3>${esc(a.name)}</h3><p class="st-note">${esc(a.note)}</p>
    ${a.origin ? `<a class="st-origin" href="${a.origin.href}" target="_blank" rel="noopener">在 3D 場景看原址：${esc(a.origin.label)} ↗</a>` : ''}
    ${buildingOf[a.id] ? `<a class="st-origin" href="./buildings.html?id=${encodeURIComponent(buildingOf[a.id].id)}&v=${buildingOf[a.id].v}" target="_blank" rel="noopener">建物檢視器：考證、出處、各年代 ↗</a>` : ''}</div>
    <div class="st-sec"><h4>位置</h4><div class="st-xyz">
      <label>東西 X<input type="number" step="0.5" id="o_x" value="${it.at[0]}"></label><label>南北 Z<input type="number" step="0.5" id="o_z" value="${it.at[1]}"></label>
      <label>離地 Y<input type="number" step="0.5" min="0" id="o_y" value="${it.y || 0}"></label><label>朝向°<input type="number" step="15" id="o_yaw" value="${it.yaw || 0}"></label>
      <label>縮放<input type="number" step="0.1" min="0.05" id="o_s" value="${it.scale || 1}"></label></div>
      <div class="st-row"><button id="o_dup" title="Ctrl＋D">複製</button><button id="o_focus" title="F">置中檢視</button><button id="o_aim">鏡頭對準它</button><button id="o_del" class="danger" title="Delete">刪除</button></div></div>
    ${Object.keys(a.params || {}).length ? `<div class="st-sec"><h4>參數</h4>${Object.entries(a.params).map(([k, d]) => field(d, k, p[k])).join('')}</div>` : ''}`;
  for (const [id, f] of [['o_x', v => it.at[0] = v], ['o_z', v => it.at[1] = v], ['o_y', v => it.y = Math.max(0, v)], ['o_yaw', v => it.yaw = v], ['o_s', v => it.scale = Math.max(0.05, v)]])
    $(id).onchange = e => { const v = +e.target.value; if (Number.isFinite(v)) { f(v); commit(); } };
  $('o_dup').onclick = duplicateSelected; $('o_del').onclick = removeSelected; $('o_focus').onclick = focusSelected; $('o_aim').onclick = aimAtSelected;
  let t = 0;
  host.querySelectorAll('[data-k]').forEach(inp => {
    const k = inp.dataset.k, d = a.params[k];
    const val = () => d.type === 'range' ? +inp.value : d.type === 'bool' ? inp.checked : inp.value;
    inp.oninput = () => { it.params = { ...it.params, [k]: val() }; if (d.type === 'range') $(`p_${k}_o`).textContent = inp.value + (d.unit || ''); clearTimeout(t); t = setTimeout(() => sync(), d.type === 'text' ? 300 : 90); };
    inp.onchange = () => { it.params = { ...it.params, [k]: val() }; clearTimeout(t); commit(); };
  });
}
function updateObjFields() { const it = itemOf(selected); if (!it || !$('o_x')) return; $('o_x').value = it.at[0]; $('o_z').value = it.at[1]; $('o_y').value = it.y; $('o_yaw').value = it.yaw; }
function focusSelected() { const b = selected && built.get(selected); if (!b) return; const bb = new T.Box3().setFromObject(b.holder), c = bb.getCenter(new T.Vector3()), r = Math.max(4, bb.getSize(new T.Vector3()).length()); const off = editorCam.position.clone().sub(editCtl.target).setLength(r * 1.2); editCtl.target.copy(c); editorCam.position.copy(c).add(off); }
function aimAtSelected() { const b = selected && built.get(selected); if (!b) return; const bb = new T.Box3().setFromObject(b.holder), c = bb.getCenter(new T.Vector3()); c.y = Math.min(c.y, bb.min.y + 1.6 + (bb.max.y - bb.min.y) * 0.3); stopPlay(); previewing = false; live.target.copy(c); shotCtl.target.copy(c); if (doc.shot.focus > 0) doc.shot.focus = +live.pos.distanceTo(c).toFixed(1); liveToDoc(); commit({ rebuild: false }); renderCamPanel(); toast('鏡頭已對準 ' + (assetById[itemOf(selected).asset]?.name || '')); }

// ── 一鍵運鏡（空拍＋地面）：主體、距離、高度自動估 ──
const moveOpt = { subj: 'target', dist: null, h: null, sec: 12 };
function subjectCenter() {
  if (moveOpt.subj === 'sel') { const b = selected && built.get(selected); if (b) { const bb = new T.Box3().setFromObject(b.holder); const c = bb.getCenter(new T.Vector3()); c.y = bb.min.y + (bb.max.y - bb.min.y) * 0.4; return { c, size: bb.getSize(new T.Vector3()) }; } }
  if (moveOpt.subj === 'view') return { c: editCtl.target.clone() };
  return { c: live.target.clone() };
}
function autoMoveSize() {
  const { c, size } = subjectCenter();
  const flat = Math.hypot(live.pos.x - c.x, live.pos.z - c.z);
  let dist = size ? Math.max(size.x, size.z) * 1.6 + 10 : flat;
  dist = Math.round(Math.min(400, Math.max(15, dist || 60)));
  return { dist, h: Math.round(Math.min(300, Math.max(10, dist * 0.6))), sec: 12 };
}
function applyMove({ drone, move, sec: secIn = null, autoplay = true }) {
  stopPlay(); previewing = false;
  const auto = autoMoveSize(), dist = moveOpt.dist ?? auto.dist, h = moveOpt.h ?? auto.h, sec = secIn ?? moveOpt.sec ?? 12;
  if (drone) {
    const { c } = subjectCenter();
    doc.shot.keys = makeDrone(drone, { center: c.toArray(), from: live.pos.toArray(), focal: Math.min(live.focal, 35), roll: 0 }, { seconds: sec, radius: dist, height: h });
    doc.shot.ease = 'linear';
  } else {
    doc.shot.keys = makeMove(move, { pos: live.pos.toArray(), target: live.target.toArray(), focal: live.focal, roll: live.roll }, { seconds: sec, dist: Math.max(4, Math.round(dist / 4)) });
    doc.shot.ease = move === 'dollyzoom' || move === 'handheld' ? 'linear' : 'smooth';
  }
  // 記下運鏡代號（AI 提示詞、劇本工具用）；縮時自動設結束時刻，換掉縮時就關掉
  if (move === 'timelapse') doc.shot.lapseTo = lapseEnd(doc.env.hour); else if (doc.shot.move === 'timelapse') doc.shot.lapseTo = null;
  doc.shot.move = drone || move;
  commit({ rebuild: false }); renderCamPanel(); renderStrip(); renderEditBar(); playT = 0; previewAt(0); if (!autoplay) return;
  play();
  toast(`運鏡：${drone ? DRONES[drone][0] : MOVES[move]}・${sec} 秒（拖下方時間軸可預覽，按 K 可再補影格）`);
}

// ── 空拍航線規劃：俯視圖上點航點 → flightPath() 等速飛行 ──
let plan = null;
const planGroup = new T.Group(); planGroup.name = '航線'; editorGroup.add(planGroup);
const planMat = new T.MeshBasicMaterial({ color: '#e4572e', depthTest: false, transparent: true }), planLine = new T.LineBasicMaterial({ color: '#e4572e', depthTest: false, transparent: true });
function startPlan() {
  stopPlay(); setMode('edit'); select(null);
  const { c } = subjectCenter(), auto = autoMoveSize();
  plan = { pts: [], target: null, pickTarget: false, height: moveOpt.h ?? auto.h, speed: 10, look: 'ahead', rise: false, saved: { pos: editorCam.position.clone(), target: editCtl.target.clone() } };
  const H = Math.max(120, auto.dist * 3);
  editCtl.target.set(c.x, 0, c.z); editorCam.position.set(c.x, H, c.z + 0.01); editCtl.update();
  renderPlan(); toast('在畫面上點出航點（至少 2 點）');
}
function endPlan(apply) {
  if (!plan) return;
  const p = plan; plan = null; planGroup.clear(); $('planBar')?.remove();
  if (!apply) { editorCam.position.copy(p.saved.pos); editCtl.target.copy(p.saved.target); return; }
  const keys = flightPath(p.pts, { height: p.height, speed: p.speed, look: p.look, target: p.target, rise: p.rise, focal: Math.min(live.focal, 28) });
  if (keys.length < 2) { toast('航點不夠，至少要 2 點'); return; }
  doc.shot.keys = keys; doc.shot.ease = 'linear';
  live.pos.fromArray(keys[0].pos); live.target.fromArray(keys[0].target); live.focal = keys[0].focal; shotCtl.target.copy(live.target); liveToDoc();
  commit({ rebuild: false }); renderCamPanel(); playT = 0; setMode('shot'); play();
  toast(`空拍航線：${p.pts.length} 個航點、${shotLength(keys).toFixed(1)} 秒`);
}
function renderPlan() {
  if (!plan) return;
  planGroup.clear();
  const y = plan.height, P = plan.pts;
  P.forEach(([x, z], i) => {
    const d = new T.Mesh(new T.SphereGeometry(Math.max(0.8, y / 40), 12, 8), planMat); d.position.set(x, y, z); d.renderOrder = 6; planGroup.add(d);
    const g = new T.BufferGeometry().setFromPoints([new T.Vector3(x, 0, z), new T.Vector3(x, y, z)]); const l = new T.Line(g, planLine); l.renderOrder = 6; planGroup.add(l);
    const lab = labelSprite(String(i + 1)); lab.position.set(x, y + Math.max(2, y / 15), z); lab.scale.setScalar(Math.max(3, y / 8)); planGroup.add(lab);
  });
  if (plan.target) { const t = new T.Mesh(new T.OctahedronGeometry(Math.max(1, y / 30)), new T.MeshBasicMaterial({ color: '#2e86e4', depthTest: false })); t.position.fromArray(plan.target); t.renderOrder = 6; planGroup.add(t); }
  if (P.length > 1) {
    const keys = flightPath(P, { height: plan.height, speed: plan.speed, look: plan.look, target: plan.target, rise: plan.rise });
    const pts = pathPoints(keys, 160).map(p => new T.Vector3(...p)); const l = new T.Line(new T.BufferGeometry().setFromPoints(pts), planLine); l.renderOrder = 6; planGroup.add(l);
    plan.secs = shotLength(keys);
  } else plan.secs = 0;
  let bar = $('planBar');
  if (!bar) { bar = document.createElement('div'); bar.id = 'planBar'; bar.className = 'st-plan'; stage.append(bar); }
  bar.innerHTML = `<b>✈ 空拍航線</b><span>${plan.pickTarget ? '在畫面上點一下「一直看著的目標」' : P.length < 2 ? `點畫面放航點（已 ${P.length} 點，至少 2 點）` : `${P.length} 個航點・約 ${plan.secs.toFixed(1)} 秒`}</span>
    <label>高度<input type="range" id="pl_h" min="5" max="300" step="1" value="${plan.height}"><output>${plan.height} m</output></label>
    <label>速度<input type="range" id="pl_v" min="2" max="40" step="1" value="${plan.speed}"><output>${plan.speed} m/s</output></label>
    <label>鏡頭<select id="pl_look"><option value="ahead">看前進方向</option><option value="target">一直看著目標</option><option value="down">垂直俯拍</option></select></label>
    <label class="chk"><input type="checkbox" id="pl_rise" ${plan.rise ? 'checked' : ''}>從地面起飛</label>
    <button id="pl_undo" ${P.length ? '' : 'disabled'} title="Backspace 或右鍵">刪最後一點</button><button id="pl_cancel">取消</button><button id="pl_ok" class="primary" ${P.length < 2 ? 'disabled' : ''}>完成並播放</button>`;
  bar.querySelector('#pl_look').value = plan.look;
  bar.querySelector('#pl_h').oninput = e => { plan.height = +e.target.value; renderPlan(); };
  bar.querySelector('#pl_v').oninput = e => { plan.speed = +e.target.value; renderPlan(); };
  bar.querySelector('#pl_look').onchange = e => { plan.look = e.target.value; if (plan.look === 'target') { if (!plan.target) plan.target = subjectCenter().c.toArray(); plan.pickTarget = true; } renderPlan(); };
  bar.querySelector('#pl_rise').onchange = e => { plan.rise = e.target.checked; renderPlan(); };
  bar.querySelector('#pl_undo').onclick = () => { plan.pts.pop(); renderPlan(); };
  bar.querySelector('#pl_cancel').onclick = () => endPlan(false);
  bar.querySelector('#pl_ok').onclick = () => endPlan(true);
}
function labelSprite(text) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#e4572e'; g.beginPath(); g.arc(32, 32, 28, 0, Math.PI * 2); g.fill(); g.fillStyle = '#fff'; g.font = '700 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 32, 34);
  const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), depthTest: false, transparent: true })); s.renderOrder = 7; return s;
}
// 航點落在哪：先打底景與物件（屋頂、廣場），打不到就用地面
function planPick(e) {
  setNdc(e); ray.setFromCamera(ndc, editorCam);
  const hit = ray.intersectObjects([setRoot, itemsRoot], true).find(h => h.object.visible && !h.object.isSprite);
  if (hit) return hit.point;
  const p = new T.Vector3(); return ray.ray.intersectPlane(groundPlane, p) ? p : null;
}

function renderCamPanel() {
  const s = doc.shot, host = $('tab-cam'), K = sortKeys(s.keys);
  host.innerHTML = `<div class="st-sec"><span class="kicker">VIRTUAL CAMERA・第 ${doc.active + 1} / ${doc.shots.length} 鏡</span><h3>CAM A</h3>
    <label class="st-f"><span>鏡頭名稱</span><input id="c_name" type="text" maxlength="30" value="${esc(s.name)}"></label>
    <label class="st-f"><span>分鏡說明</span><textarea id="c_note" rows="2" maxlength="200" placeholder="這一鏡要拍什麼（給自己看，也會寫進分鏡表與 AI 提示詞）">${esc(s.note || '')}</textarea></label>
    <label class="st-f check"><span>建造鏡（建物從地面長出來＋計數器）</span><input type="checkbox" id="c_build" ${s.build ? 'checked' : ''}></label>
    <label class="st-f"><span>這一鏡的人物</span><select id="c_cast"><option value="">不指定</option>${castOptions(s.cast?.[0])}</select></label>
    <div class="st-row"><button id="c_prompt" title="依這一鏡的地點、年代、時刻天氣、運鏡、焦距寫好中英文提示詞，貼到可靈、Veo 等 AI 影片工具">✦ 複製 AI 影片提示詞</button></div>
    <div class="st-row st-trim"><label class="st-f"><span>入點（秒）</span><input id="c_in" type="number" step="0.1" min="0" value="${clipRange(s)[0]}"></label><label class="st-f"><span>出點（秒）</span><input id="c_out" type="number" step="0.1" min="0" value="${clipRange(s)[1]}"></label><button id="c_tr" title="從上一鏡切進來的方式">轉場：${s.trans ? esc(TRANSITIONS[s.trans.kind][0]) : '硬切'}</button></div>
    <label class="st-f"><span>畫幅（全片一致）</span><select id="c_aspect">${Object.entries(ASPECTS).map(([k, [n]]) => `<option value="${k}" ${k === s.aspect ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="st-f range"><span>焦距</span><output id="c_focal_o">${Math.round(live.focal)} mm</output><input id="c_focal" type="range" min="12" max="200" step="1" value="${Math.round(live.focal)}"></label>
    <div class="st-lenses">${LENSES.map(f => `<button data-lens="${f}">${f}</button>`).join('')}</div>
    <label class="st-f range"><span>滾轉（荷蘭角）</span><output id="c_roll_o">${live.roll.toFixed(0)}°</output><input id="c_roll" type="range" min="-30" max="30" step="1" value="${live.roll}"></label>
    <label class="st-f"><span>光圈（景深）</span><select id="c_fstop">${[[0, '關閉（全清楚）'], [1.4, 'f/1.4'], [2, 'f/2'], [2.8, 'f/2.8'], [4, 'f/4'], [5.6, 'f/5.6'], [8, 'f/8'], [16, 'f/16']].map(([v, n]) => `<option value="${v}" ${+v === +s.fstop ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="st-f range"><span>對焦距離</span><output id="c_focus_o">${s.focus ? s.focus + ' m' : '自動（注視點）'}</output><input id="c_focus" type="range" min="0" max="150" step="0.5" value="${s.focus}"></label>
    <div class="st-row"><button id="c_fromEdit" title="把攝影機放到編輯視角目前的位置">攝影機移到編輯視角</button><button id="c_look">透過鏡頭看</button></div>
    <p class="st-note" id="c_read"></p></div>
    <div class="st-sec"><h4>建造短片 <small>五幕模板</small></h4><p class="st-note">一鍵排好五鏡：俯視＋標題 → 建物一棟棟長出來、計數器爬升 → 縮時點燈 → 空拍俯衝 → 結尾真數字。用目前的場景底景與物件，會取代現有分鏡（可復原）。</p>
    <button id="c_acts" class="primary">✦ 用這個場景排五幕建造短片</button></div>
    <div class="st-sec"><h4>一鍵運鏡</h4><p class="st-note">點一下就繞著「主體」算出整段鏡頭並播放（會取代現有影格）。</p>
    <label class="st-f"><span>主體</span><select id="m_subj">${[['target', '鏡頭注視點'], ['sel', '選取的物件'], ['view', '編輯視角中心']].map(([k, n]) => `<option value="${k}" ${k === moveOpt.subj ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <p class="st-group">空拍</p><div class="st-movegrid">${Object.entries(DRONES).map(([k, [n, d]]) => `<button data-drone="${k}" title="${esc(d)}"><i class="mv-${k}" aria-hidden="true"></i>${esc(n)}</button>`).join('')}</div>
    ${MOVE_GROUPS.map(([g, ids]) => `<p class="st-group">${g}</p><div class="st-movegrid ground">${ids.map(k => `<button data-move="${k}" title="${esc(MOVES[k])}" aria-pressed="${doc.shot.move === k}"><i class="mv-${k}" aria-hidden="true"></i>${esc(MOVES[k].replace(/（.*）/, ''))}</button>`).join('')}</div>`).join('')}
    <label class="st-f range"><span>距離</span><output id="m_dist_o"></output><input id="m_dist" type="range" min="5" max="400" step="1" title="空拍：與主體的水平距離；地面：移動的距離是它的四分之一"></label>
    <label class="st-f range"><span>高度</span><output id="m_h_o"></output><input id="m_h" type="range" min="4" max="300" step="1"></label>
    <label class="st-f range"><span>長度</span><output id="m_sec_o"></output><input id="m_sec" type="range" min="3" max="40" step="1"></label>
    <button id="fp_start" class="primary" title="切到俯視圖，在地圖上點出航點，自動算出等速飛行的鏡頭">✈ 規劃空拍航線（在地圖上點）</button></div>
    <div class="st-sec"><h4>關鍵影格 <small>${K.length} 格・${duration().toFixed(1)} 秒</small></h4>
    <label class="st-f"><span>速度曲線</span><select id="c_ease"><option value="smooth" ${s.ease === 'smooth' ? 'selected' : ''}>每格緩進緩出</option><option value="linear" ${s.ease === 'linear' ? 'selected' : ''}>等速</option></select></label>
    <ol class="st-keys">${K.map((k, i) => `<li><button data-go="${i}" title="前往">◆ ${i + 1}</button><input type="number" step="0.1" min="0" data-kt="${i}" value="${k.t}" aria-label="第 ${i + 1} 格秒數"><span>秒・${k.focal}mm</span><button data-del="${i}" class="danger" title="刪除">×</button></li>`).join('') || '<li class="st-note">還沒有影格。調好鏡頭按「＋ 關鍵影格」。</li>'}</ol>
    ${K.length ? '<button id="c_clear" class="danger">清除全部影格</button>' : ''}</div>`;
  $('c_aspect').onchange = e => { for (const sh of doc.shots) sh.aspect = e.target.value; thumbsOf.clear(); resize(); commit({ rebuild: false }); renderStrip(); };
  $('c_in').onchange = e => { doc.shot.in = Math.max(0, +e.target.value || 0); commit({ rebuild: false }); renderEditBar(); renderStrip(); };
  $('c_out').onchange = e => { const v = +e.target.value, span = keySpan(doc.shot); doc.shot.out = !v || v >= span ? null : v; commit({ rebuild: false }); renderEditBar(); renderStrip(); };
  $('c_tr').onclick = () => editTrans(doc.active);
  $('c_name').onchange = e => { doc.shot.name = e.target.value.trim().slice(0, 30) || `鏡頭 ${doc.active + 1}`; commit({ rebuild: false }); renderStrip(); };
  $('c_note').onchange = e => { doc.shot.note = e.target.value.slice(0, 200); commit({ rebuild: false }); };
  $('c_prompt').onclick = () => openPrompt(doc.active);
  $('c_build').onchange = e => { doc.shot.build = e.target.checked; buildCache = null; commit({ rebuild: false }); renderStrip(); if (e.target.checked) { setMode('shot'); playT = 0; if (doc.shot.keys.length >= 2) play(); else toast('建造鏡要有運鏡：先套一個「一鍵運鏡」'); } };
  $('c_cast').onchange = e => { doc.shot.cast = e.target.value ? [e.target.value] : []; commit({ rebuild: false }); };
  if (!wardrobe) loadWardrobe().then(() => { if ($('c_cast')) $('c_cast').innerHTML = '<option value="">不指定</option>' + castOptions(doc.shot.cast?.[0]); });
  $('c_acts').onclick = makeFiveActs;
  $('c_focal').oninput = e => { live.focal = +e.target.value; $('c_focal_o').textContent = live.focal + ' mm'; updateCamReadouts(); };
  $('c_focal').onchange = () => { liveToDoc(); commit({ rebuild: false }); };
  host.querySelectorAll('[data-lens]').forEach(b => b.onclick = () => { live.focal = +b.dataset.lens; $('c_focal').value = live.focal; $('c_focal_o').textContent = live.focal + ' mm'; liveToDoc(); commit({ rebuild: false }); updateCamReadouts(); });
  $('c_roll').oninput = e => { live.roll = +e.target.value; $('c_roll_o').textContent = live.roll + '°'; };
  $('c_roll').onchange = () => { liveToDoc(); commit({ rebuild: false }); };
  $('c_fstop').onchange = e => { doc.shot.fstop = +e.target.value; commit({ rebuild: false }); };
  $('c_focus').oninput = e => { doc.shot.focus = +e.target.value; $('c_focus_o').textContent = doc.shot.focus ? doc.shot.focus + ' m' : '自動（注視點）'; };
  $('c_focus').onchange = () => commit({ rebuild: false });
  $('c_fromEdit').onclick = copyEditorToShot; $('c_look').onclick = () => setMode('shot');
  const auto = autoMoveSize();
  for (const [k, u, key] of [['m_dist', ' m', 'dist'], ['m_h', ' m', 'h'], ['m_sec', ' 秒', 'sec']]) {
    const v = moveOpt[key] ?? auto[key]; $(k).value = v; $(k + '_o').textContent = v + u + (moveOpt[key] == null && key !== 'sec' ? '（自動）' : '');
    $(k).oninput = e => { moveOpt[key] = +e.target.value; $(k + '_o').textContent = e.target.value + u; };
  }
  $('m_subj').onchange = e => { moveOpt.subj = e.target.value; moveOpt.dist = moveOpt.h = null; renderCamPanel(); };
  host.querySelectorAll('[data-drone]').forEach(b => b.onclick = () => applyMove({ drone: b.dataset.drone }));
  host.querySelectorAll('[data-move]').forEach(b => b.onclick = () => applyMove({ move: b.dataset.move }));
  $('fp_start').onclick = startPlan;
  $('c_ease').onchange = e => { doc.shot.ease = e.target.value; commit({ rebuild: false }); };
  host.querySelectorAll('[data-go]').forEach(b => b.onclick = () => gotoKey(+b.dataset.go));
  host.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { const k = K[+b.dataset.del]; doc.shot.keys = doc.shot.keys.filter(x => x !== k); commit({ rebuild: false }); renderCamPanel(); });
  host.querySelectorAll('[data-kt]').forEach(inp => inp.onchange = () => { const k = K[+inp.dataset.kt]; k.t = Math.max(0, +inp.value || 0); doc.shot.keys = sortKeys(doc.shot.keys); commit({ rebuild: false }); renderCamPanel(); });
  if ($('c_clear')) $('c_clear').onclick = () => { doc.shot.keys = []; commit({ rebuild: false }); renderCamPanel(); };
  updateCamReadouts();
}
function updateCamReadouts() {
  const A = aspectOf(doc.shot.aspect), dist = live.pos.distanceTo(live.target);
  const txt = `機高 ${live.pos.y.toFixed(1)} m・距注視點 ${dist.toFixed(1)} m・${shotSize(dist, live.focal, A)}・垂直視角 ${focalToVFov(live.focal, A).toFixed(1)}°`;
  if ($('c_read')) $('c_read').textContent = txt;
}

function renderEnvPanel() {
  const e = doc.env, s = doc.shot, host = $('tab-env');
  const hh = h => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`;
  const S = doc.set;
  host.innerHTML = `<div class="st-sec st-setsec"><span class="kicker">LOCATION SET</span><h3>場景底景</h3>
    ${S ? `<p class="st-note"><b>${esc(S.name)}</b>${S.year ? '・' + esc(S.year) + ' ' + esc(S.eraName || '') : ''}${S.theme ? '・節日換裝' : ''}</p>
      ${S.eras?.length > 1 ? `<div class="st-chips" id="setEras">${S.eras.map(x => `<button data-era="${esc(x.id)}" aria-pressed="${x.id === S.era}" title="${esc(x.name)}">${esc(x.year)}</button>`).join('')}</div>` : ''}
      <div class="st-row"><button id="setPick2">換景點…</button><button id="setOff" class="danger">移除底景</button></div>`
    : `<p class="st-note">把網站上的 3D 景點（臺中驛、臺南驛前、安平、臺北車站、全臺各地全臺街景…）整個搬進來當拍攝場地。</p><button id="setPick2" class="primary">選一個 3D 景點…</button>`}</div>
    <div class="st-sec"><span class="kicker">LIGHT & WEATHER</span><h3>環境</h3>
    <label class="st-f range"><span>時刻</span><output id="e_hour_o">${hh(e.hour)}</output><input id="e_hour" type="range" min="0" max="24" step="0.05" value="${e.hour}"></label>
    <div class="st-lenses">${[[6.3, '清晨'], [9, '上午'], [12, '正午'], [16.3, '斜陽'], [17.9, '黃昏'], [18.6, '藍調'], [21, '夜']].map(([h, n]) => `<button data-hour="${h}">${n}</button>`).join('')}</div>
    <div class="st-chips weather">${Object.entries(WEATHERS).map(([k, n]) => `<button data-w="${k}" aria-pressed="${e.weather === k}">${n}</button>`).join('')}</div>
    <label class="st-f range"><span>霧氣</span><output id="e_fog_o">${Math.round(e.fog * 100)}%</output><input id="e_fog" type="range" min="0" max="1" step="0.01" value="${e.fog}"></label>
    <label class="st-f check"><span>夜間點亮路燈</span><input type="checkbox" id="e_lights" ${e.lights !== false ? 'checked' : ''}></label>
    <label class="st-f check" title="街屋並排時騎樓自動接成同一個深度，門前長出人行道與路燈；車站前面空著就自動鋪站前廣場"><span>自動街景（依鄰接）</span><input type="checkbox" id="e_auto" ${e.autoStreet !== false ? 'checked' : ''}></label>
    <label class="st-f"><span>地面</span><select id="e_ground">${[['dirt', '泥土'], ['grass', '草地'], ['asphalt', '柏油'], ['pavers', '石板'], ['concrete', '水泥'], ['studio', '攝影棚灰']].map(([k, n]) => `<option value="${k}" ${k === e.ground ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="st-f range"><span>地面範圍</span><output id="e_gs_o">${e.groundSize} m</output><input id="e_gs" type="range" min="60" max="1200" step="20" value="${e.groundSize}"></label></div>
    <div class="st-sec"><h4>縮時（鏡頭播放時時刻推移）</h4>
    <label class="st-f check"><span>開啟縮時</span><input type="checkbox" id="e_lapse" ${s.lapseTo != null ? 'checked' : ''}></label>
    <label class="st-f range"><span>鏡頭結束時刻</span><output id="e_to_o">${hh(s.lapseTo ?? Math.min(24, e.hour + 3))}</output><input id="e_to" type="range" min="0" max="24" step="0.05" value="${s.lapseTo ?? Math.min(24, e.hour + 3)}" ${s.lapseTo == null ? 'disabled' : ''}></label></div>
    <div class="st-sec"><h4>畫面調色（只套用在鏡頭）</h4>
    <label class="st-f"><span>年代調色</span><select id="e_lut">${Object.entries(LUTS).map(([k, l]) => `<option value="${k}" ${k === e.lut ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>
    <label class="st-f range"><span>調色強度</span><output id="e_la_o">${Math.round(e.lutAmt * 100)}%</output><input id="e_la" type="range" min="0" max="1" step="0.05" value="${e.lutAmt}"></label>
    <label class="st-f range"><span>暗角</span><output id="e_vig_o">${Math.round(e.vignette * 100)}%</output><input id="e_vig" type="range" min="0" max="1" step="0.05" value="${e.vignette}"></label>
    <label class="st-f range"><span>底片顆粒</span><output id="e_gr_o">${Math.round(e.grain * 100)}%</output><input id="e_gr" type="range" min="0" max="1" step="0.05" value="${e.grain}"></label></div>`;
  const live = (id, key, fmt, target = doc.env) => { $(id).oninput = ev => { target[key] = +ev.target.value; $(id + '_o').textContent = fmt(target[key]); env.apply(doc.env); }; $(id).onchange = () => commit({ rebuild: false }); };
  live('e_hour', 'hour', hh); live('e_fog', 'fog', v => Math.round(v * 100) + '%'); live('e_gs', 'groundSize', v => v + ' m');
  live('e_la', 'lutAmt', v => Math.round(v * 100) + '%'); live('e_vig', 'vignette', v => Math.round(v * 100) + '%'); live('e_gr', 'grain', v => Math.round(v * 100) + '%');
  live('e_to', 'lapseTo', hh, doc.shot);
  host.querySelectorAll('[data-hour]').forEach(b => b.onclick = () => { doc.env.hour = +b.dataset.hour; commit(); renderEnvPanel(); });
  host.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { doc.env.weather = b.dataset.w; commit(); renderEnvPanel(); });
  $('e_lights').onchange = ev => { doc.env.lights = ev.target.checked; commit(); };
  $('e_auto').onchange = ev => { doc.env.autoStreet = ev.target.checked; commit(); toast(ev.target.checked ? '自動街景：相鄰街屋接騎樓、站前鋪廣場' : '已關閉自動街景'); };
  $('e_ground').onchange = ev => { doc.env.ground = ev.target.value; commit(); };
  $('setPick2').onclick = openSetPicker;
  if ($('setOff')) $('setOff').onclick = () => { doc.set = null; commit({ rebuild: false }); applySet(); toast('已移除底景，回到空地片場（按復原可找回）'); };
  $('setEras')?.querySelectorAll('button').forEach(b => b.onclick = () => { const x = doc.set.eras.find(e => e.id === b.dataset.era); if (!x || x.id === doc.set.era) return; if (doc.set.year && doc.title === `${doc.set.name} ${doc.set.year}`) { doc.title = `${doc.set.name} ${x.year}`; $('title').value = doc.title; } doc.set = { ...doc.set, era: x.id, year: x.year, eraName: x.name }; commit({ rebuild: false }); renderEnvPanel(); applySet(); });
  $('e_lut').onchange = ev => { doc.env.lut = ev.target.value; commit({ rebuild: false }); };
  $('e_lapse').onchange = ev => { doc.shot.lapseTo = ev.target.checked ? +$('e_to').value : null; commit({ rebuild: false }); renderEnvPanel(); };
}

// ── 輸出：錄影、拍照、GLB、鏡頭軌跡 ──
const RES = { '540': 960, '720': 1280, '1080': 1920, '1440': 2560, '2160': 3840 };
function outSize(key) { const L = RES[clampRes(key, tier)] || 1280, A = aspectOf(doc.shot.aspect); const even = v => Math.round(v / 2) * 2; return A >= 1 ? [L, even(L / A)] : [even(L * A), L]; }
function credits() { const c = new Set(doc.set?.credits || []); for (const it of doc.items) { const a = assetById[it.asset]; if (a?.credit) c.add(a.credit); } c.add('今昔時空 TWtimes 片場'); return [...c]; }
let advOpen = false;
function renderOutPanel() {
  const exactOk = canFrameRender(), ok = exactOk || !!(globalThis.MediaRecorder && HTMLCanvasElement.prototype.captureStream && pickMime()), host = $('tab-out');
  const free = tier !== 'supporter', TL0 = timeline(doc), lim0 = filmLimit(TL0.total, tier);
  host.innerHTML = `<div class="st-sec st-quick"><span class="kicker">OUTPUT</span><h3>輸出</h3>
    <button id="r_rec" class="primary st-big" ${ok ? '' : 'disabled title="這個瀏覽器不支援錄影"'}>⬇ 下載影片</button>
    <p class="st-note st-quick-note">${TL0.total ? `全片 ${TL0.segs.length} 鏡、${lim0.sec.toFixed(0)} 秒${lim0.cut ? `（免費版只錄前 ${lim0.max} 秒）` : ''}，` : '先在鏡頭分頁加兩個以上關鍵影格，'}${free ? '720p、左上角帶網址浮水印。' : '★ 支持者：最高 4K、浮水印可在進階設定關掉。'}</p>
    <button id="r_shot" class="st-big2">📷 拍一張照片${lockTag('photo')}</button>
    <div id="r_tier"></div></div>
    <details class="st-adv" id="r_adv" ${advOpen ? 'open' : ''}><summary>進階設定<small>解析度、錄影方式、直式版、片頭片尾、封面、3D 模型、AI 提示詞</small></summary>
    <div class="st-sec"><h4>影片設定</h4>
    <label class="st-f"><span>解析度（長邊）</span><select id="r_res">${Object.entries(RES).map(([k, v]) => `<option value="${k}" ${k === clampRes('1080', tier) ? 'selected' : ''} ${resAllowed(k, tier) ? '' : 'disabled'}>${v} px${k === '540' ? '（草稿：先快速看節奏）' : ''}${resAllowed(k, tier) ? '' : '　★ 支持者'}</option>`).join('')}</select></label>
    <p class="st-note" id="r_size"></p>
    <label class="st-f check"><span>畫面蓋上出處</span><input type="checkbox" id="r_credit" checked></label>
    <label class="st-f check"><span>錄進聲音（全片）</span><input type="checkbox" id="r_audio" ${doc.audio.on ? 'checked' : ''}></label>
    <label class="st-f"><span>錄哪些鏡頭</span><select id="r_which"><option value="all">全片（照剪輯：${timeline(doc).segs.length} 鏡、${timeline(doc).total.toFixed(1)} 秒，含轉場與字幕）</option><option value="one">只錄目前這一鏡（第 ${doc.active + 1} 鏡原始鏡頭）</option></select></label>
    ${exactOk ? `<label class="st-f"><span>錄影方式</span><select id="r_mode"><option value="30">逐格算圖 30 fps（不掉格）</option><option value="24">逐格算圖 24 fps（電影）</option><option value="60">逐格算圖 60 fps</option><option value="rt">即時錄影</option></select></label>` : ''}
    <div class="st-row"><button id="r_pace" title="開頭、每 3 秒、計數器、結尾數字">拍前節奏檢查</button></div>
    <p class="st-note">全片會照下方剪輯時間軸：各鏡裁好的片段、轉場、字幕，各鏡用自己的時刻、天氣、年代；沒有兩格以上影格的鏡頭會跳過。錄影會從第 0 秒播到最後一格，錄下 CAM A 的畫面（含調色、景深）。逐格算圖是一格一格算好再編成 MP4，電腦慢也不掉格，只是要等比較久；即時錄影則是電腦越快越順。</p></div>
    <div class="st-sec"><h4>版本：主版＋副版</h4>
    <label class="st-f"><span>輸出哪個版本</span><select id="r_var">${Object.entries(VARIANTS).map(([k, [n]]) => `<option value="${k}" ${k === variant.key ? 'selected' : ''}>${k === 'main' ? `主版 ${esc((variant.saved || doc.shots)[0]?.aspect || '')}（網站、FB 貼文、YouTube）` : n}</option>`).join('')}</select></label>
    <label class="st-f"><span>副版構圖</span><select id="r_ref">${Object.entries(REFRAME).map(([k, [n]]) => `<option value="${k}" ${k === doc.brand.reframe ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="st-f"><span>直式安全區</span><select id="r_safe">${Object.entries(SAFE_ZONES).map(([k, [n]]) => `<option value="${k}" ${k === doc.brand.safe ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="st-f check"><span>預覽時標出安全區</span><input type="checkbox" id="r_safeOn" ${variant.safe ? 'checked' : ''}></label>
    <p class="st-note">${variant.saved ? '<b>正在預覽副版</b>：每鏡自動重新構圖（看的目標不動、焦距重算），字幕、片頭片尾、浮水印會避開安全區。這時候改鏡頭不會存檔，要改請先切回主版。' : '同一份剪輯不必重剪：切到副版，片場會把每一鏡自動改成直式或方形構圖，直接預覽、錄影。'}</p></div>
    <div class="st-sec"><h4>片頭片尾、浮水印</h4>
    <label class="st-f"><span>片頭標題</span><input id="b_title" maxlength="40" placeholder="例：臺南驛 1936 ↔ 2025" value="${esc(doc.brand.title)}"></label>
    <label class="st-f"><span>片頭副標</span><input id="b_sub" maxlength="60" placeholder="例：一百年前的車站前" value="${esc(doc.brand.sub)}"></label>
    <label class="st-f"><span>片尾字</span><input id="b_end" maxlength="40" placeholder="例：你家門口一百年前長什麼樣？" value="${esc(doc.brand.end)}"></label>
    <label class="st-f"><span>片尾小字</span><input id="b_endSub" maxlength="60" value="${esc(doc.brand.endSub)}"></label>
    <label class="st-f"><span>像素風</span><select id="b_pixel">${Object.entries(PIXEL_LEVELS).map(([k, n]) => `<option value="${k}" ${+k === doc.brand.pixel ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="st-f check"><span>左上角浮水印（今昔時空網址）${TIERS[tier].markLocked ? '<small>　免費版固定蓋上，★ 支持者可關</small>' : ''}</span><input type="checkbox" id="b_mark" ${doc.brand.mark || TIERS[tier].markLocked ? 'checked' : ''} ${TIERS[tier].markLocked ? 'disabled' : ''}></label>
    <div class="st-row"><button id="r_cover" title="目前全片時間的畫面＋片頭標題，給 YouTube／FB 封面">封面圖（PNG）${lockTag('cover')}</button></div>
    <p class="st-note">片頭標題在開頭 ${doc.brand.titleSec} 秒、片尾卡在最後 ${doc.brand.endSec} 秒，疊在畫面上，不加長影片。沒填字就不出現。封面圖用目前剪輯列上的時間點，主版、副版各拍一張。</p></div>
    <div class="st-sec"><h4>帶去其他軟體</h4>
    <div class="st-row"><button id="r_glb">場景 GLB${lockTag('glb')}</button><button id="r_chan">鏡頭軌跡 .chan</button><button id="r_json">鏡頭軌跡 JSON</button></div>
    <p class="st-note">GLB：整個片場的 3D 模型（Blender、Unreal、Unity 可開）。.chan：每格攝影機位置、旋轉與視角（24 fps），Blender（Import Nuke chan）、Nuke、After Effects 可匯入，跟 GLB 座標一致。</p></div>
    <div class="st-sec"><h4>給 AI 影片</h4>
    <div class="st-row"><button id="r_prompt" title="這一鏡的中英文提示詞">這一鏡提示詞${lockTag('prompt')}</button><button id="r_prompts" title="每一鏡的提示詞，照剪輯順序">全片提示詞 .txt${lockTag('prompt')}</button><button id="r_vocab" title="運鏡詞表（代號、中英名稱、AI 句子），劇本工具共用">運鏡詞表 JSON</button></div>
    <p class="st-note">3D 片場當 AI 影片的分鏡預覽：每一鏡依地點、年代、時刻天氣、運鏡、焦距、畫幅與秒數寫成提示詞，可再搭配「鏡頭包」的首幀圖做圖生影片。</p></div>
    <div class="st-sec"><h4>給劇本工具（鏡頭包）</h4>
    ${reply ? `<div class="st-row"><button id="r_reply" class="primary" title="首幀、深度圖、姿勢圖、運鏡路徑直接送回開這個片場的劇本分頁，不必下載再匯入">↩ 傳回劇本（${esc(reply.code || pkgCode())}）</button></div>` : ''}
    <div class="st-row"><button id="r_pkg" title="這一鏡的首幀、深度圖、姿勢圖、運鏡路徑">匯出這一鏡的鏡頭包素材 .zip${lockTag('package')}</button><button id="r_pkgIn" title="劇本工具下載的 shot.json，可一次選多個">匯入劇本鏡頭</button></div>
    <p class="st-note">匯出 <code>${esc(pkgCode())}/set/</code>：first-frame.png（首幀，給圖生影片）、depth.png（深度圖，給 ControlNet）、pose.png、camera-path.json（每格鏡位）。解壓後把 set 資料夾放進劇本工具的鏡頭包。匯入：開劇本工具下載的 shot.json，每個變成分鏡表的一鏡（鏡號、運鏡、秒數、時刻天氣、年代）。</p></div>
    </details>
    <div class="st-sec"><h4>出處</h4><p class="st-note">${esc(creditLine(credits()))}</p></div>`;
  const upd = () => { const [w, h] = outSize($('r_res').value); $('r_size').textContent = `${variant.saved ? VARIANTS[variant.key][0].split('（')[0] + '　' : ''}${doc.shot.aspect} → ${w} × ${h}`; };
  $('r_adv').ontoggle = e => { advOpen = e.target.open; };
  $('r_var').onchange = e => setVariant(e.target.value);
  $('r_ref').onchange = e => { doc.brand.reframe = e.target.value; saveBrand(); if (variant.saved) setVariant(variant.key, true); };
  $('r_safe').onchange = e => { doc.brand.safe = e.target.value; saveBrand(); drawNow(); };
  $('r_safeOn').onchange = e => { variant.safe = e.target.checked; drawNow(); };
  for (const k of ['title', 'sub', 'end', 'endSub']) $('b_' + k).oninput = e => { doc.brand[k] = e.target.value; saveBrand(); drawNow(); };
  $('b_pixel').onchange = e => { doc.brand.pixel = +e.target.value; saveBrand(); if (doc.brand.pixel && !film.on) { setFilm(true); filmSeek(film.t); } drawNow(); };
  $('r_pace').onclick = openPacing;
  $('b_mark').onchange = e => { doc.brand.mark = e.target.checked; saveBrand(); drawNow(); };
  $('r_cover').onclick = exportCover;
  $('r_res').onchange = upd; upd();
  mountSupporterBox($('r_tier'), { compact: true, onChange: applyTier });
  $('r_shot').onclick = () => snapshot(); $('r_rec').onclick = () => recorder ? recorder.stop() : record();
  $('r_prompt').onclick = () => openPrompt(doc.active);
  $('r_prompts').onclick = async () => { if (!allow('prompt')) return; await loadWardrobe(); const order = timeline(doc).segs.map(g => g.k); download(new Blob([filmPrompts(doc, order.length ? order : null, castOf)], { type: 'text/plain;charset=utf-8' }), fileBase() + '-AI提示詞.txt'); toast('全片提示詞已下載'); };
  $('r_vocab').onclick = () => allow('vocab') && download(new Blob([JSON.stringify(vocabJSON(), null, 1)], { type: 'application/json' }), 'twtimes-camera-vocab.json');
  $('r_glb').onclick = exportGLB; $('r_pkg').onclick = exportShotPackage; if (reply) $('r_reply').onclick = sendToScript; $('r_pkgIn').onclick = () => $('fileInput').click(); $('r_chan').onclick = () => exportTrack('chan'); $('r_json').onclick = () => exportTrack('json');
  // 角色配方（影片固定主角＋臺灣年代衣櫥）：目前鏡頭的景別、焦段、比例＋人物服裝 → AI 影片提示詞
  mountRecipe(host, () => { const A = aspectOf(doc.shot.aspect); return { size: shotSize(live.pos.distanceTo(live.target), live.focal, A), focal: live.focal, aspect: doc.shot.aspect, year: shotEra(doc, doc.shot).year }; }, toast);
}
/** 片頭片尾設定改了：主版副版共用，副版預覽中也要存（直接寫進存檔，不動鏡頭） */
function saveBrand() {
  doc.brand = normalizeBrand(doc.brand);
  clearTimeout(saveTimer); saveTimer = setTimeout(() => persist(serialize(mainDoc())), 500);
}
/** 存檔、分享用的主版（副版預覽中也拿原本的鏡頭） */
const mainDoc = () => variant.saved ? { ...doc, shots: variant.saved, shot: variant.saved[doc.active] } : doc;
const drawNow = () => { if (film.on && mode === 'shot' && !recorder) { renderFrame(clock.elapsedTime, true); } };
const variantTag = () => variant.saved ? (variant.key === 'vertical' ? '-直式' : '-方形') : '';
/** 切換主版／副版：副版把每一鏡換成重新構圖的複本（reel.js variantShots），主版放回原本的鏡頭 */
function setVariant(key, force = false) {
  if (!VARIANTS[key] || (key === variant.key && !force) || recorder) return;
  stopPlay();
  if (variant.saved) { doc.shots = variant.saved; variant.saved = null; }
  variant.key = key;
  if (VARIANTS[key][1]) { const main = doc.shots; doc.shots = variantShots(doc, key); variant.saved = main; }
  doc.shot = doc.shots[doc.active];
  thumbsOf.clear(); setShotFromDoc(); resize();
  if (VARIANTS[key][1]) { setFilm(true); filmSeek(film.t); } else if (film.on) filmSeek(film.t); else if (doc.shot.keys.length) previewAt(playT);
  renderStrip(); renderEditBar(); renderAllPanels();
  toast(VARIANTS[key][1] ? `預覽${VARIANTS[key][0].split('（')[0]}：每鏡已自動重新構圖` : '回到主版');
}
/** 封面圖：目前全片時間的畫面＋片頭標題（沒標題就只有畫面與浮水印） */
async function exportCover() {
  if (!allow('cover')) return;
  if (!film.on) setFilm(true);
  const t = film.t; await filmSeek(t);
  withOutputSize((W, H, restore) => {
    const pos = locate(timeline(doc), t); playT = pos?.shotT ?? playT; previewAt(playT);
    renderFrame(clock.elapsedTime, true);
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    composer.frame(out.getContext('2d'), W, H, canvas, { brand: { ...doc.brand, end: '', endSub: '', titleSec: 99 }, t: 0, total: 999, credits: $('r_credit')?.checked !== false ? () => stampCredits(out, credits()) : null });
    restore();
    out.toBlob(b => { download(b, `${fileBase()}${variantTag()}-封面-${W}x${H}.png`); toast(`封面圖已下載（${W} × ${H}）`); window.lastCover = { W, H }; }, 'image/png');
  });
}
// ── 建造鏡（build.js＋era-grow.js）：底景與物件照波紋從地面長出來；計數器、落地聲讀同一份時間表 ──
const grow = createEraGrow(T);
let buildCache = null, buildState = { on: false, count: 0, total: 0 };
/** 建造鏡的建物清單與時間表（依場景、物件、鏡頭注視點、長度快取） */
function buildInfo(sh = doc.shot) {
  const K = sortKeys(sh.keys || []), tg = (K[0] || sh.cam).target, [a, b] = clipRange(sh), len = b - a;
  const key = [setLoaded, doc.items.length, tg.map(v => Math.round(v)).join(','), len].join('|');
  if (buildCache?.key === key) return buildCache;
  const roots = [setRoot, itemsRoot].filter(r => r.children.length), grows = [], center = new T.Vector3(tg[0], 0, tg[2]), pts = [], box = new T.Box3(), tmp = new T.Box3(), m4 = new T.Matrix4(), v = new T.Vector3();
  for (const r of roots) { r.updateMatrixWorld(true); box.expandByObject(r); r.traverse(o => {
    if (!o.isMesh || !o.visible || !o.geometry) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (o.isInstancedMesh) { grows.push(o); const hy = o.geometry.boundingBox.max.y - o.geometry.boundingBox.min.y; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); m4.premultiply(o.matrixWorld); v.setFromMatrixScale(m4); if (hy * v.y < 2.5) continue; v.setFromMatrixPosition(m4); pts.push([v.x, v.z]); } return; }
    tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); const sz = tmp.getSize(v);
    const area = sz.x * sz.z;
    if (sz.y < 0.5 && tmp.min.y < 0.5) return; // 貼地的地面、道路：不跟著長，一直都在
    grows.push(o); // 合併成一大塊的街屋（一層一塊）也跟著長（著色器逐點算），但只把單棟算進計數
    if (sz.y >= 2.5 && area <= 6000 && sz.y <= 400) pts.push([(tmp.min.x + tmp.max.x) / 2, (tmp.min.z + tmp.max.z) / 2]); // 太矮的小物件跟著長，但不算一棟
  }); }
  const R = box.isEmpty() ? 300 : Math.max(60, Math.min(600, 0.5 * Math.max(...[[box.min.x, box.min.z], [box.max.x, box.min.z], [box.min.x, box.max.z], [box.max.x, box.max.z]].map(([x, z]) => Math.hypot(x - center.x, z - center.z)))));
  const schedule = buildSchedule(pts.map(([x, z]) => Math.hypot(x - center.x, z - center.z)), R, len);
  return (buildCache = { key, roots: grows, center, R, schedule, in: a, len });
}
function applyBuild(active) {
  const on = active && doc.shot.build && doc.shot.keys.length >= 2;
  if (!on) { if (grow.active) grow.finish(); buildState = { on: false, count: 0, total: 0 }; return; }
  const B = buildInfo(); if (!B.roots.length) return;
  const local = Math.max(0, playT - B.in), k = buildProgress(local, B.len);
  grow.scrub(null, B.roots, B.center, k, { radius: B.R, ground: 0, seconds: 1 });
  buildState = { on: true, count: countAt(B.schedule, local), total: B.schedule.length };
}
const counterNow = () => buildState.on && buildState.total ? { value: buildState.count, label: '件建物' } : null;
/** 全片音軌：每個建造鏡的落地聲（全片時間） */
function buildSoundHits(TL) {
  const out = [];
  for (const g of TL.segs) { const sh = doc.shots[g.k]; if (!sh.build) continue; const B = buildInfo(sh); for (const h of buildHits(B.schedule)) out.push({ kind: 'drop', t: g.start + h.t, gain: h.gain }); }
  return out;
}
function pacingRows() {
  const TL = timeline(doc), schedules = {};
  for (const g of TL.segs) if (doc.shots[g.k].build) schedules[g.k] = buildInfo(doc.shots[g.k]).schedule;
  const moving = sh => { const K = sh.keys || []; if (K.length < 2) return false; const a = K[0], b = K[K.length - 1]; return Math.hypot(...[0, 1, 2].map(i => b.pos[i] - a.pos[i])) > 0.3 || Math.abs((b.focal || 35) - (a.focal || 35)) > 2 || sh.lapseTo != null || Math.hypot(...[0, 1, 2].map(i => b.target[i] - a.target[i])) > 0.5; };
  return pacingCheck(doc, TL, { schedules, moving });
}
function openPacing() {
  const rows = pacingRows();
  openDialog('拍前節奏檢查', `<div class="st-prose"><ul class="st-check">${rows.map(r => `<li class="${r.pass === true ? 'ok' : r.pass === false ? 'bad' : 'info'}">${r.pass === true ? '✓' : r.pass === false ? '✗' : 'ⓘ'} ${esc(r.text)}</li>`).join('') || '<li class="info">還沒有可以播的鏡頭</li>'}</ul><p class="st-note">規則借鏡 manifest：開頭 1.5 秒內要有動作、大約每 3 秒要有新東西、計數器不要停太久、結尾數字要是真資料。</p></div>`);
  window.lastPacing = rows;
}
/** 五幕建造短片：用目前底景與物件排好五鏡、片頭片尾、字幕 */
async function makeFiveActs() {
  if (!setRoot.children.length && !doc.items.length) { toast('先放物件或選一個場景底景'); return; }
  stopPlay(); setFilm(false); if (variant.saved) setVariant('main');
  const { c } = subjectCenter(), box = new T.Box3(); for (const r of [setRoot, itemsRoot]) if (r.children.length) box.expandByObject(r);
  const size = box.isEmpty() ? new T.Vector3(120, 20, 120) : box.getSize(new T.Vector3()), radius = Math.round(Math.min(220, Math.max(40, Math.max(size.x, size.z) * 0.35)));
  const yr = doc.set ? (doc.set.eras?.find(e => e.id === doc.set.era)?.year || doc.set.year) : '';
  // 先用一個假的建造鏡量出真的建物數
  const probe = { keys: makeDrone('orbitRise', { center: c.toArray(), focal: 24 }, { seconds: 8, radius, height: radius * 0.55 }), in: 0, out: null, cam: doc.shot.cam };
  buildCache = null; const count = buildInfo(probe).schedule.length; buildCache = null;
  const plan = fiveActs({ place: doc.set?.name || doc.title, year: yr, count, hour: doc.env.hour, now: 2025 });
  const base = doc.shot, aspect = base.aspect, era = doc.set?.era ?? null;
  doc.shots = plan.shots.map((a, i) => {
    const sh = newShot({ ...base, keys: [], lapseTo: a.lapseTo ?? null, move: a.drone || a.move, build: a.build, cast: [], trans: a.trans, fstop: 0 }, i + 1);
    sh.name = a.name; sh.note = a.note; sh.aspect = aspect; sh.in = 0; sh.out = null; sh.trans = a.trans;
    sh.look = { ...lookOf(doc.env, doc.set), ...a.look, era };
    sh.keys = a.drone ? makeDrone(a.drone, { center: c.toArray(), from: live.pos.toArray(), focal: 24 }, { seconds: a.sec, radius: a.drone === 'dive' ? radius * 0.9 : radius, height: radius * 0.55 })
      : makeMove(a.move, { pos: [c.x + radius * 0.55, c.y + 6, c.z + radius * 0.55], target: c.toArray(), focal: 28, roll: 0 }, { seconds: a.sec, dist: 8 });
    sh.ease = a.drone ? 'linear' : 'smooth'; sh.cam = { ...sh.keys[0] }; delete sh.cam.t;
    return sh;
  });
  // 匹配剪接的鏡頭：構圖接上一鏡最後一格（建造完的全貌直接開始縮時）
  for (let i = 1; i < doc.shots.length; i++) if (doc.shots[i].trans?.kind === 'match') { const sh = doc.shots[i]; sh.keys = matchKeys(doc.shots[i - 1], sh, (x, t) => sampleShot(x.keys, t, x.ease)); sh.cam = { ...sh.keys[0] }; delete sh.cam.t; }
  doc.active = 0; doc.shot = doc.shots[0];
  Object.assign(doc.brand, plan.brand); doc.subs = plan.subs.map((x, i) => ({ id: 'a' + i, ...x }));
  thumbsOf.clear(); buildCache = null; commit({ rebuild: false }); await switchShot(0);
  renderAllPanels(); renderStrip(); renderEditBar();
  composer.clear(); film.t = 0; setFilm(true); filmSeek(0);
  toast(`已排好五幕建造短片：${count} 件建物、全長 ${timeline(doc).total.toFixed(1)} 秒，按「▶▶ 全片」看`, 5200);
  window.lastFiveActs = { count, total: timeline(doc).total };
}
// ── 角色（臺灣年代衣櫥 wardrobe.json）：每鏡可指定人物，寫進 AI 提示詞 ──
let wardrobe = null, wardrobeP = null;
let cast = null; // 影片固定主角 public/data/cast.json
const loadWardrobe = () => wardrobeP ||= Promise.all([
  fetch('data/wardrobe.json').then(r => r.json()).then(d => (wardrobe = d)).catch(() => null),
  fetch('data/cast.json').then(r => r.json()).then(d => (cast = d)).catch(() => null),
]).then(() => wardrobe);
const castOptions = cur => {
  const leads = cast && wardrobe ? leadChoices(cast, wardrobe).map(g => `<optgroup label="${esc('★ 固定主角：' + g.label)}">${g.options.map(o => `<option value="${esc(o.value)}" ${o.value === cur ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</optgroup>`).join('') : '';
  const known = !cur || (cast && parseLeadRef(cur)) || wardrobe?.personas.some(p => p.id === cur);
  return leads + (wardrobe ? wardrobe.periods.filter(g => wardrobe.personas.some(p => p.period === g.id)).map(g => `<optgroup label="${esc(g.no + ' ' + g.name)}">${wardrobe.personas.filter(p => p.period === g.id).map(p => `<option value="${esc(p.id)}" ${p.id === cur ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</optgroup>`).join('') : '') + (known && wardrobe ? '' : `<option value="${esc(cur)}" selected>${esc(cur)}</option>`);
};
const castOf = sh => !wardrobe ? [] : (sh.cast || []).map(id => {
  const r = parseLeadRef(id);
  if (r) { if (!cast) return null; const year = shotEra(doc, sh).year, o = { past: isPast(year), year }; const zh = leadRecipe(cast, wardrobe, r.lead, r.look, 'zh', o); return zh ? { zh, en: leadRecipe(cast, wardrobe, r.lead, r.look, 'en', o) } : null; }
  const p = wardrobe.personas.find(x => x.id === id); return p ? { zh: personaRecipe(wardrobe, p, 'zh'), en: personaRecipe(wardrobe, p, 'en') } : null;
}).filter(Boolean);
/** 這一鏡的 AI 影片提示詞（中英各一份，點一下複製） */
async function openPrompt(k) {
  if (!allow('prompt')) return;
  if (doc.shots[k]?.cast?.length) await loadWardrobe();
  liveToDoc(); const p = shotPrompt(doc, k, { cast: castOf(doc.shots[k]) }); if (!p) return;
  openDialog(`第 ${k + 1} 鏡「${doc.shots[k].name}」AI 影片提示詞`, `<div class="st-prose st-prompt">
    <p class="st-note">運鏡：<b>${esc(CAMERA_MOVES[p.move].zh)}</b>（${esc(CAMERA_MOVES[p.move].en)}）・${esc(p.size)}・${p.seconds} 秒。${doc.shots[k].move ? '' : '運鏡是從關鍵影格推測的，用「一鍵運鏡」套用會更準。'}</p>
    <label class="st-f"><span>English（可靈、Veo、Seedance、Sora）</span><textarea id="pr_en" rows="7" readonly>${esc(p.en)}</textarea></label>
    <div class="st-row"><button id="pr_cen" class="primary">複製英文</button><button id="pr_czh">複製中文</button></div>
    <label class="st-f"><span>中文</span><textarea id="pr_zh" rows="6" readonly>${esc(p.zh)}</textarea></label>
    <p class="st-note">想讓 AI 照片場構圖拍，可在「輸出 → 給劇本工具」匯出這一鏡的首幀圖，用圖生影片。</p></div>`);
  const cp = async (id, what) => { const t = $(id).value; try { await navigator.clipboard.writeText(t); toast(`已複製${what}提示詞`); } catch { $(id).select(); toast('請按 Ctrl+C 複製'); } };
  $('pr_cen').onclick = () => cp('pr_en', '英文'); $('pr_czh').onclick = () => cp('pr_zh', '中文');
  window.lastPrompt = p;
}
const download = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.hidden = true; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); };
const fileBase = () => (doc.title || 'studio').replace(/[\\/:*?"<>|\s]+/g, '-');
function withOutputSize(fn) {
  const [W, H] = outSize($('r_res')?.value || '1080'), pr = renderer.getPixelRatio(), prevMode = mode;
  if (mode !== 'shot') setMode('shot');
  recorder = recorder || { temp: true };
  renderer.setPixelRatio(1); renderer.setSize(W, H, false); post.setSize(W, H);
  const restore = () => { if (recorder?.temp) recorder = null; renderer.setPixelRatio(pr); if (prevMode !== mode) setMode(prevMode); else resize(); };
  return fn(W, H, restore);
}
function frameToCanvas(out, W, H) {
  const g = out.getContext('2d'), cr = $('r_credit')?.checked !== false ? () => stampCredits(out, credits()) : null;
  if (recorder?.film) composer.frame(g, W, H, canvas, { fx: film.fx, subs: subsAt(doc.subs, film.t), credits: cr, brand: doc.brand, t: film.t, total: recorder.total ?? timeline(doc).total, counter: counterNow() });
  else composer.frame(g, W, H, canvas, { credits: cr, brand: { ...doc.brand, title: '', end: '', endSub: '' }, counter: counterNow() });
}
function snapshot() {
  if (!allow('photo')) return;
  withOutputSize((W, H, restore) => {
    renderFrame(performance.now() / 1000, true);
    const out = document.createElement('canvas'); out.width = W; out.height = H; frameToCanvas(out, W, H); restore();
    out.toBlob(b => { download(b, `${fileBase()}-${Math.round(live.focal)}mm.png`); toast(`已存 ${W} × ${H} 照片`); }, 'image/png');
  });
}
const filmWanted = () => ($('r_which')?.value || 'all') === 'all';
function record() {
  if (filmWanted()) { if (!timeline(doc).total) { toast('每一鏡都還沒有兩格以上的關鍵影格'); return; } }
  else if (doc.shot.keys.length < 2) { toast('先加兩個以上的關鍵影格才能錄鏡頭'); return; }
  const m = $('r_mode')?.value;
  if (m && m !== 'rt' && canFrameRender()) return recordExact(+m);
  recordRealtime();
}
// 逐格算圖（src/shared/frame-render.js，借鏡 CineMap）：虛擬時鐘每格只走 1/fps 秒，算完一格就編碼一格
function recordExact(fps) {
  withOutputSize(async (W, H, restore) => {
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    let enc, sound = null;
    if (filmWanted() && $('r_audio')?.checked !== false && doc.audio.on) { $('recBadge').hidden = false; $('recTime').textContent = '合成聲音…'; try { sound = await getSoundtrack(); } catch (err) { console.warn('聲音合成失敗', err); toast('聲音合成失敗，先錄無聲版'); } }
    try { enc = await openEncoder(out, { fps, audio: sound }); } catch (err) { console.warn(err); restore(); toast('這個瀏覽器無法逐格算圖，改用即時錄影'); return recordRealtime(); }
    // 全片：照剪輯時間軸（edit.js timeline／locate）每格算一次全片時間；單鏡：原本的鏡頭從 0 到最後一格
    const filmRec = filmWanted(), back = doc.active, TL = timeline(doc);
    const lim = filmLimit(filmRec ? TL.total : duration(), tier);
    const N = filmRec ? Math.round(lim.sec * fps) + 1 : frameCount(lim.sec, fps) + 1;
    if (lim.cut) toast(`${TIERS[tier].name}版一支最長 ${lim.max} 秒，這次錄前 ${lim.max} 秒${tier === 'free' ? '（★ 支持者可錄到 10 分鐘）' : ''}`);
    let stopped = false, i = 0, vclock = null;
    // 成品檢查用：第一格、每個接點後 0.15 秒、最後一格各拍一張小圖
    const checkAt = new Map([[0, '開頭'], [N - 1, '結尾']]), shots = [];
    if (filmRec) TL.segs.slice(1).forEach((g, j) => checkAt.set(Math.min(N - 1, Math.round((g.start + 0.15) * fps)), `第 ${j + 2} 段開頭`));
    recorder = { out, W, H, exact: true, film: filmRec, total: TL.total, stop: () => { stopped = true; } };
    $('recBadge').hidden = false; $('r_rec').textContent = '停止算圖';
    try {
      // 各鏡年代不同時，先把每個年代的底景烘好（存進瀏覽器），算圖途中換鏡就不必等
      if (filmRec && doc.set) for (const sg of TL.segs) { const e = doc.shots[sg.k].look?.era; if (e != null && e !== doc.set.era) { $('recTime').textContent = '準備底景…'; await switchShot(sg.k); } }
      if (filmRec) { composer.clear(); film.t = 0; seq = true; await switchShot(TL.segs[0].k, { keepPlay: true }); }
      else { playT = 0; previewAt(0); }
      playing = true; $('play').textContent = '❚❚';
      vclock = virtualClock(fps); clock.getDelta();
      for (; i < N && !stopped; i++) {
        if (filmRec) {
          film.t = Math.min(lim.sec, i / fps);
          const pos = locate(TL, film.t);
          if (pos.k !== doc.active) { composer.cut(); await switchShot(pos.k, { keepPlay: true }); }
        }
        await vclock.step();
        await enc.add(i);
        if (checkAt.has(i)) shots.push(grabCheck(out, checkAt.get(i)));
        if (i % 6 === 0) $('recTime').textContent = `${i + 1}/${N}`;
      }
    } catch (err) { console.error(err); toast('算圖失敗：' + err.message); }
    const film_ = filmRec;
    vclock?.stop(); clock.getDelta();
    playing = false; seq = false; $('play').textContent = '▶';
    if (film_ && doc.active !== back) await switchShot(back);
    recorder = null; $('recBadge').hidden = true; restore(); renderOutPanel(); env.apply(doc.env);
    if (!i) { enc.cancel(); return; }
    toast('封裝 MP4…');
    const blob = await enc.finish();
    window.lastStudioClip = { size: blob.size, frames: i, fps, codec: enc.codec, audioCodec: enc.audioCodec || null };
    download(blob, `${fileBase()}${variantTag()}-${doc.shot.aspect.replace(':', 'x')}-${fps}fps${W < 1280 && H < 1280 ? '-草稿' : ''}.mp4`); toast(`影片已下載（${W} × ${H}，${i} 格、${fps} fps，MP4${sound ? '＋聲音' : ''}）`);
    checkClip(blob, { seconds: (i - 1) / fps, frames: i, stopped, sound: !!sound, shots, W, H });
  });
}
function recordRealtime() {
  withOutputSize((W, H, restore) => {
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    const mime = pickMime(), stream = out.captureStream(30);
    // 全片即時錄影：聲音從預覽的音軌接進錄影串流
    if (filmWanted() && $('r_audio')?.checked !== false && doc.audio.on) { const ac = audioCtx(); filmAudio.dest ??= ac.createMediaStreamDestination(); filmAudio.recording = true; const tr = filmAudio.dest.stream.getAudioTracks()[0]; if (tr) stream.addTrack(tr); }
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: Math.round(W * H * 30 * 0.18) }), chunks = [];
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    const filmRec = filmWanted();
    recorder = { out, W, H, film: filmRec, total: timeline(doc).total, stop: () => finish() };
    $('recBadge').hidden = false; $('r_rec').textContent = '停止錄影';
    if (filmRec) { composer.clear(); film.t = 0; seq = true; const sg = timeline(doc).segs[0]; switchShot(sg.k, { keepPlay: true }); playT = sg.in; startFilmAudio(); }
    else playT = 0;
    previewAt(playT); playing = true; $('play').textContent = '❚❚'; rec.start(500);
    const lim = filmLimit(filmRec ? timeline(doc).total : duration(), tier);
    if (lim.cut) { toast(`${TIERS[tier].name}版一支最長 ${lim.max} 秒，錄到 ${lim.max} 秒會自動停`); setTimeout(finish, lim.sec * 1000); }
    function finish() {
      if (!recorder || recorder.done) return; recorder.done = true; playing = false; seq = false; $('play').textContent = '▶'; stopFilmAudio(); filmAudio.recording = false;
      rec.onstop = () => { recorder = null; $('recBadge').hidden = true; restore(); renderOutPanel(); env.apply(doc.env); const ext = mime.includes('mp4') ? 'mp4' : 'webm'; download(new Blob(chunks, { type: mime.split(';')[0] }), `${fileBase()}${variantTag()}-${doc.shot.aspect.replace(':', 'x')}.${ext}`); toast(`影片已下載（${W} × ${H}，${ext.toUpperCase()}）`); };
      rec.state !== 'inactive' ? rec.stop() : rec.onstop();
    }
  });
}
async function exportGLB() {
  if (!allow('glb')) return;
  toast('正在打包 GLB…');
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  const root = new T.Group(); root.name = doc.title;
  const hidden = []; itemsRoot.traverse(o => { if (o.isSprite && o.visible) { o.visible = false; hidden.push(o); } });
  root.add(itemsRoot.clone(true)); if (setRoot.children.length) root.add(setRoot.clone(true)); else root.add(env.ground.clone());
  const c = shotCam.clone(); c.name = 'CAM A'; root.add(c);
  hidden.forEach(o => { o.visible = true; });
  try {
    const buf = await new GLTFExporter().parseAsync(root, { binary: true, onlyVisible: true });
    download(new Blob([stampGLB(buf, creditLine(credits()))], { type: 'model/gltf-binary' }), fileBase() + '.glb'); toast('GLB 已下載');
  } catch (err) { console.error(err); toast('GLB 匯出失敗：' + err.message); }
}
function exportTrack(kind) {
  if (!allow('track')) return;
  const K = doc.shot.keys, D = duration(), fps = 24, A = aspectOf(doc.shot.aspect), cam = new T.PerspectiveCamera(), frames = [];
  const n = K.length >= 2 ? Math.round(D * fps) : 0;
  for (let f = 0; f <= n; f++) {
    const s = K.length >= 2 ? sampleShot(K, f / fps, doc.shot.ease) : { pos: live.pos.toArray(), target: live.target.toArray(), focal: live.focal, roll: live.roll };
    cam.position.fromArray(s.pos); cam.up.set(0, 1, 0); cam.lookAt(new T.Vector3(...s.target)); cam.rotateZ(rad(s.roll));
    const e = new T.Euler().setFromQuaternion(cam.quaternion, 'XYZ');
    frames.push({ frame: f + 1, t: +(f / fps).toFixed(4), pos: s.pos.map(v => +v.toFixed(4)), rot: [deg(e.x), deg(e.y), deg(e.z)].map(v => +v.toFixed(4)), vfov: +focalToVFov(s.focal, A).toFixed(4), focal: +s.focal.toFixed(2) });
  }
  if (kind === 'chan') download(new Blob([frames.map(f => [f.frame, ...f.pos, ...f.rot, f.vfov].join('\t')).join('\n') + '\n'], { type: 'text/plain' }), fileBase() + '-camA.chan');
  else download(new Blob([JSON.stringify({ format: 'twtimes-studio-camera', fps, aspect: doc.shot.aspect, sensorWidthMm: 36, units: 'm', axes: '+Y 上、+X 東、+Z 南', frames }, null, 1)], { type: 'application/json' }), fileBase() + '-camA.json');
  toast(`鏡頭軌跡已下載（${frames.length} 格、24 fps）`);
}

// ── 每幀 ──
const clock = new T.Clock(); let frameN = 0;
const animated = () => { const out = []; itemsRoot.traverse(o => { if (o.userData.animate) out.push(o.userData.animate); }); return out; };
let anim = [], animAt = 0;
function setEditorVisible(v) { editorGroup.visible = v; itemsRoot.traverse(o => { if (o.isSprite && o.userData.editorOnly) o.visible = v; }); }
function renderFrame(now, forceShot = false) {
  syncSetNight(); applyBuild(mode === 'shot' || forceShot);
  const focus = mode === 'edit' && !forceShot ? editCtl.target : live.target;
  env.tick(mode === 'edit' && !forceShot ? editorCam : shotCam, focus, now);
  applyShotCam();
  const W = renderer.domElement.width / renderer.getPixelRatio(), H = renderer.domElement.height / renderer.getPixelRatio();
  if (mode === 'shot' || forceShot) {
    setEditorVisible(false);
    post.set({ fstop: doc.shot.fstop, focal: live.focal, focus: doc.shot.focus || live.pos.distanceTo(live.target), lut: doc.env.lut, lutAmt: doc.env.lutAmt, vignette: doc.env.vignette, grain: doc.env.grain });
    post.render(now);
    if (film.on && !forceShot && !recorder) drawFilmFx();
  } else {
    setEditorVisible(true); renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H); renderer.render(scene, editorCam);
    const pip = $('pip'); if (!pip.hidden) {
      const r = pip.getBoundingClientRect(), s = canvas.getBoundingClientRect(), x = r.left - s.left, y = s.bottom - r.bottom;
      setEditorVisible(false); renderer.setScissorTest(true); renderer.setScissor(x, y, r.width, r.height); renderer.setViewport(x, y, r.width, r.height);
      renderer.render(scene, shotCam); renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H);
    }
  }
}
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, clock.getDelta()), now = clock.elapsedTime;
  if (playing && seq) {
    // 全片：時間軸決定哪一鏡、鏡頭時間與轉場（逐格算圖時 film.t 由 recordExact 設定）；換年代底景載入中就停在定格畫面等
    if (!recorder?.exact && !setBusy) film.t += dt;
    const TL = timeline(doc);
    if (film.t >= TL.total && !recorder?.exact) {
      if (recorder && !recorder.temp) { film.t = TL.total; recorder.stop(); }
      else if ($('loop').checked) { film.t = 0; composer.clear(); startFilmAudio(); }
      else { film.t = TL.total; stopPlay(); if (watching) showWatch('end'); }
    }
    applyFilm(film.t, TL); updateTime(); if (watching) watchProgress(TL.total);
  } else if (playing) {
    playT += dt; const D = duration();
    if (playT >= D) {
      if (recorder?.exact) playT = D; // 逐格算圖自己控制結束
      else if (recorder && !recorder.temp) { playT = D; recorder.stop(); }
      else if ($('loop').checked) playT = 0;
      else { playT = D; stopPlay(); }
    }
    previewAt(playT); if (doc.shot.lapseTo != null && frameN % 2 === 0) env.apply({ ...doc.env, hour: hourAt(playT) }); updateTime();
  }
  if (now - animAt > 1) { anim = animated(); animAt = now; }
  for (const f of anim) f(playing || previewing ? playT : now);
  if (mode === 'edit') editCtl.update();
  renderFrame(now);
  if (recorder?.out) { frameToCanvas(recorder.out, recorder.W, recorder.H); $('recTime').textContent = playT.toFixed(1); }
  if (frameN++ % 15 === 0) hud();
}
function hud() {
  const A = aspectOf(doc.shot.aspect), dist = live.pos.distanceTo(live.target);
  $('hud').textContent = `CAM A　${Math.round(live.focal)}mm　${doc.shot.fstop ? 'f/' + doc.shot.fstop : '景深關'}　${ASPECTS[doc.shot.aspect]?.[0].split(' ')[0] || ''}　機高 ${live.pos.y.toFixed(1)}m　${shotSize(dist, live.focal, A)}${live.roll ? `　滾轉 ${live.roll.toFixed(0)}°` : ''}`;
  updateCamReadouts();
}

// ── 上方工具列、鍵盤 ──
$('title').onchange = e => { doc.title = e.target.value.trim() || '未命名片場'; commit({ rebuild: false }); };
$('template').innerHTML += Object.entries(TEMPLATES).map(([k, t]) => `<option value="${k}">${esc(t.name)}</option>`).join('');
$('template').onchange = e => { const t = TEMPLATES[e.target.value]; e.target.value = ''; if (!t) return; if (doc.items.length > 1 && !confirm(`載入「${t.name}」會取代目前的場景（可按復原找回）。要繼續嗎？`)) return; load(t.make(), '已載入範本：' + t.name); frameScene(); };
$('undo').onclick = () => { if (variant.saved) setVariant('main'); const d = hist.undo(); if (d) { doc = bindDoc(d); afterHistory(); } };
$('redo').onclick = () => { if (variant.saved) setVariant('main'); const d = hist.redo(); if (d) { doc = bindDoc(d); afterHistory(); } };
function afterHistory() { $('title').value = doc.title; sync(); applySet(); setShotFromDoc(); renderAllPanels(); drawPath(); drawKeyMarks(); renderStrip(); renderEditBar(); resize(); $('undo').disabled = !hist.canUndo; $('redo').disabled = !hist.canRedo; persist(serialize(doc)); }
$('saveFile').onclick = () => { download(new Blob([serialize(mainDoc())], { type: 'application/json' }), fileBase() + '.studio.json'); toast('場景檔已下載'); };
$('openFile').onclick = () => $('fileInput').click();
$('fileInput').onchange = async e => {
  const fs = [...e.target.files]; e.target.value = ''; if (!fs.length) return;
  try {
    const raws = await Promise.all(fs.map(async f => JSON.parse(await f.text())));
    // 劇本工具的鏡頭包 shot.json（可一次選很多個）→ 加進分鏡表
    const pk = raws.map(fromShotJSON).filter(Boolean);
    if (pk.length) return importScriptShots(pk);
    load(raws[0], '已開啟 ' + fs[0].name); frameScene();
  } catch (err) { toast('這不是片場場景檔：' + err.message); }
};
$('exportGlb').onclick = exportGLB;
// 右側設定可收合（記在這台瀏覽器）
{
  const main = document.querySelector('.st-main'), btn = $('sideToggle'), KEY = 'twtimes.studio.sideHide';
  const set = (hide) => { main.classList.toggle('side-hide', hide); btn.textContent = hide ? '‹' : '›'; btn.title = hide ? '展開右側設定' : '收合右側設定（看大畫面）'; btn.setAttribute('aria-label', btn.title); btn.setAttribute('aria-expanded', String(!hide)); try { localStorage.setItem(KEY, hide ? '1' : ''); } catch { } requestAnimationFrame(resize); };
  let saved = false; try { saved = localStorage.getItem(KEY) === '1'; } catch { }
  if (saved) set(true);
  btn.onclick = () => set(!main.classList.contains('side-hide'));
}
// 分享（share.js）：整份場景壓縮進 #s=，打開就還原（不經過伺服器）。觀看連結只看片，編輯連結打開就能改
async function openShare() {
  let enc;
  try { enc = await encodeShare(mainDoc()); } catch (err) { toast('這個瀏覽器不支援壓縮，請改用「存檔」'); console.warn(err); return; }
  const L = shareLinks(location.href, enc), text = shareText(doc), warn = linkCheck(L.watch), T = shareTargets(L.watch, text);
  if (!watching) window.history.replaceState(null, '', L.edit);
  openDialog('分享作品', `<div class="st-prose st-share">
    <label class="st-f"><span>觀看連結（給大家看片：打開就是全螢幕播放，不用會片場）</span><input id="sh_watch" readonly value="${esc(L.watch)}"></label>
    <div class="st-row"><button id="sh_cw" class="primary">複製觀看連結</button><a class="st-btn" href="${esc(L.watch)}" target="_blank" rel="noopener">開新分頁看看</a>${navigator.share ? '<button id="sh_native">用手機分享…</button>' : ''}</div>
    <div class="st-row st-share-to">${Object.values(T).map(([n, u]) => `<a class="st-btn" href="${esc(u)}" target="_blank" rel="noopener">分享到 ${n}</a>`).join('')}</div>
    ${warn ? `<p class="st-note ${warn.level === 'bad' ? 'bad' : ''}">⚠ ${esc(warn.text)}</p>` : ''}
    <label class="st-f"><span>編輯連結（給合作的人：打開就是同一個搭景、鏡頭，可以接著改）</span><input id="sh_edit" readonly value="${esc(L.edit)}"></label>
    <div class="st-row"><button id="sh_ce">複製編輯連結</button></div>
    <h4>預覽圖</h4>
    <p class="st-note">1600 × 900 分享圖：剪輯列目前時間的畫面＋片名，下方附地點、年代、出處與網址。貼文時先放圖、再附觀看連結，點閱會好很多（社群抓不到 # 後面的作品內容，預覽只會是片場首頁）。</p>
    <div class="st-row"><button id="sh_card">下載分享圖</button></div>
    <p class="st-note">場景整份在網址 # 後面，不會上傳到任何伺服器；你自己的配樂不會放進連結。</p></div>`);
  const cp = async (v, what) => { try { await navigator.clipboard.writeText(v); toast(`已複製${what}（${(v.length / 1024).toFixed(1)} KB）`); } catch { toast('請按 Ctrl+C 複製'); } };
  $('sh_cw').onclick = () => cp(L.watch, '觀看連結'); $('sh_ce').onclick = () => cp(L.edit, '編輯連結');
  for (const id of ['sh_watch', 'sh_edit']) $(id).onfocus = e => e.target.select();
  if ($('sh_native')) $('sh_native').onclick = () => navigator.share({ title: text, text, url: L.watch }).catch(() => { });
  $('sh_card').onclick = () => shareCard(L.watch);
  window.lastShare = { ...L, text, warn };
}
/** 分享圖：目前全片時間的畫面＋片頭標題 → share-card.js 1600×900 說明條 */
async function shareCard(url) {
  const wasFilm = film.on; if (!wasFilm) setFilm(true);
  await filmSeek(film.t);
  const card = withOutputSize((W, H, restore) => {
    renderFrame(clock.elapsedTime, true);
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    composer.frame(out.getContext('2d'), W, H, canvas, { brand: { ...doc.brand, title: '', end: '', endSub: '' }, t: 0, total: 999 }); // 片名寫在下方說明條，畫面上不再疊標題卡
    restore();
    const set = doc.set, era = set?.eras?.find(e => e.id === set.era);
    return makeShareCard(out, { place: doc.brand.title || doc.title, year: String(era?.year || set?.year || '').match(/\d{4}/)?.[0] || '', era: [set?.name, era?.name, `${doc.shots.length} 鏡・${Math.round(timeline(doc).total)} 秒短片`].filter(Boolean).join('・'), credits: credits(), url: SITE_URL, site: '今昔時空 片場' });
  });
  const r = await deliverCard(card, { filename: `${fileBase()}-分享圖.jpg`, title: shareText(doc), url });
  toast(r === 'shared' ? '已叫出分享選單' : r === 'download' ? '分享圖已下載（1600 × 900）' : r === 'cancel' ? '' : '分享圖產生失敗');
  window.lastShareCard = { w: card.width, h: card.height, r };
}
$('shareScene').onclick = openShare;
// ── 觀看模式（作品分享頁）：全螢幕播放＋開頭／暫停／結尾的遮罩 ──
let watchEl = null;
function showWatch(state) {
  if (!watching) return;
  if (!watchEl) {
    watchEl = document.createElement('div'); watchEl.className = 'st-watch-ui'; watchEl.id = 'watchUI';
    $('stage').append(watchEl);
    const bar = document.createElement('div'); bar.className = 'st-watch-bar'; bar.innerHTML = '<i id="watchProg"></i>'; $('stage').append(bar);
    $('stage').addEventListener('click', e => { if (playing && !e.target.closest('.st-watch-ui')) { stopPlay(); showWatch('pause'); } });
  }
  const TL = timeline(doc), title = doc.brand.title || doc.title || '今昔片場作品', edit = location.href.replace(/\?[^#]*/, '');
  const btn = state === 'end' ? '↻ 再看一次' : state === 'pause' ? '▶ 繼續' : '▶ 播放';
  watchEl.hidden = false; watchEl.dataset.state = state;
  watchEl.innerHTML = state === 'empty' ? `<div class="st-watch-card"><h1>這個連結沒有作品</h1><p>可能被截斷了，請向分享的人要完整的連結。</p><div class="st-row"><a class="st-btn primary" href="./studio.html">自己做一支</a></div></div>`
    : `<div class="st-watch-card">${state === 'start' ? `<p class="kicker">今昔時空・片場作品</p><h1>${esc(title)}</h1>${doc.brand.sub ? `<p class="sub">${esc(doc.brand.sub)}</p>` : ''}<p class="info">${esc(watchInfo(doc, TL.total))}</p>` : ''}
      <div class="st-row"><button id="wPlay" class="primary big">${btn}</button></div>
      ${state === 'start' ? '' : `<div class="st-row"><a class="st-btn" href="${esc(edit)}">在片場打開，改一改</a><button id="wShare">分享</button><a class="st-btn" href="./studio.html">我也要做一支</a></div>`}
      ${state === 'start' ? '<p class="hint">建議開聲音・空白鍵暫停</p>' : ''}</div>`;
  if ($('wPlay')) $('wPlay').onclick = () => watchToggle();
  if ($('wShare')) $('wShare').onclick = openShare;
}
function watchToggle() {
  if (!watching || !timeline(doc).total) return;
  if (playing) { stopPlay(); showWatch('pause'); return; }
  if (watchEl) watchEl.hidden = true;
  if (film.t >= timeline(doc).total - 0.05) { film.t = 0; composer.clear(); }
  playAll();
}
function watchProgress(total) { const el = $('watchProg'); if (el) el.style.width = `${total ? Math.min(100, film.t / total * 100) : 0}%`; }
$('setPick').onclick = openSetPicker;
$('help').onclick = () => openDialog('操作說明', `<div class="st-prose">
  <h3>搭景</h3><p>點左邊建物庫的卡片放到畫面中央，或把卡片拖進畫面放到指定位置。點畫面上的物件選取，用箭頭移動、切到「旋轉」轉方向；右側「物件」可改樓層、面寬、招牌、路寬等參數。</p>
  <h3>攝影機</h3><p>畫面右下是 CAM A 的即時畫面。按「鏡頭視角」（或 V）透過攝影機看，直接拖曳轉鏡、右鍵平移、滾輪推近。也可以在編輯視角找好角度，按「攝影機移到編輯視角」。焦距用全片幅 36 mm 換算。</p>
  <h3>運鏡</h3><p>在下方時間軸拖到某個秒數、調好鏡頭，按「＋ 關鍵影格」（K）。兩格以上就能播放（空白鍵）。「鏡頭」分頁的運鏡範本可一鍵產生推軌、橫移、升降、環繞、搖攝。</p>
  <h3>分鏡表（多鏡頭）</h3><p>時間軸上方一排是這部片的鏡頭。按「＋ 新鏡頭」（N）從目前鏡位開新的一鏡，每鏡有自己的運鏡、焦距、時刻、天氣與底景年代（例如第 1 鏡 1935 黃昏、第 2 鏡現在下雨）。點卡片切換，拖曳排序，「▶▶ 全片」（P）照順序一鏡接一鏡播放；「輸出」可把全片錄成一支影片。</p>
  <h3>剪輯（全片時間軸）</h3><p>分鏡表下方的「剪輯」列是整部片：拖片段左右邊緣裁掉頭尾，點片段之間的小圓鈕選轉場（溶接、黑場、白閃、甩鏡、定格、網點溶解、像素化、光圈）。下面一列是字幕：雙擊加一條、拖曳移動、點一下改文字與樣式（底部字幕、置中大標題、左下地點年代牌），可下載或匯入 SRT。點時間軸任一處就跳到那一刻預覽；錄影選「全片」會把轉場與字幕一起錄進去。</p>
  <h3>環境與輸出</h3><p>「環境」調時刻、天氣、霧、年代調色；開縮時可讓鏡頭播放時從白天走到黃昏。「輸出」可拍照、錄影片、下載場景 GLB 與鏡頭軌跡（.chan、JSON）。</p>
  <h3>快速鍵</h3><p>G 移動・R 旋轉・F 置中・Delete 刪除・Ctrl＋D 複製・Ctrl＋Z 復原・V 切換視角・K 關鍵影格・空白鍵 播放這一鏡・P 播放全片・N 新鏡頭・, . 上一鏡／下一鏡・[ ] 換焦距・Esc 取消選取・T（按住）說話・/ 打字搭景</p>
  <h3>存檔</h3><p>場景自動存在這個瀏覽器。「存檔」下載 .json，可在別台電腦「開啟」繼續做。</p></div>`);
function openDialog(title, html) { $('dialogTitle').textContent = title; $('dialogBody').innerHTML = html; $('dialog').showModal(); }
$('dialogClose').onclick = () => $('dialog').close();
addEventListener('keydown', e => {
  if (e.target.closest('input, select, textarea') || $('dialog').open) return;
  if (watching) { if (e.key === ' ') { e.preventDefault(); watchToggle(); } return; } // 觀看模式只能播放、暫停
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (mod && k === 'z') { e.preventDefault(); (e.shiftKey ? $('redo') : $('undo')).click(); }
  else if (mod && k === 'y') { e.preventDefault(); $('redo').click(); }
  else if (mod && k === 'd') { e.preventDefault(); duplicateSelected(); }
  else if (plan && (k === 'backspace' || k === 'delete')) { plan.pts.pop(); renderPlan(); }
  else if (plan && k === 'escape') endPlan(false);
  else if (plan && k === 'enter') endPlan(true);
  else if (k === 'delete' || k === 'backspace') removeSelected();
  else if (k === 'g') setTool('translate'); else if (k === 'r') setTool('rotate');
  else if (k === 'f') focusSelected(); else if (k === 'v') setMode(mode === 'edit' ? 'shot' : 'edit');
  else if (k === 'k') $('addKey').click(); else if (k === ' ') { e.preventDefault(); $('play').click(); }
  else if (k === 'escape') select(null);
  else if (k === 'n') addShot();
  else if (k === ',' || k === '.') { const j = doc.active + (k === '.' ? 1 : -1); if (doc.shots[j]) { switchShot(j); commit({ rebuild: false }); } }
  else if (k === 'p') playAll();
  else if (k === '/') { e.preventDefault(); $('sayText').focus(); }
  else if (k === 't' && !e.repeat) listen(true);
  else if (k === '[' || k === ']') { const i = LENSES.findIndex(f => f >= live.focal - 0.5), j = Math.max(0, Math.min(LENSES.length - 1, k === ']' ? (LENSES[i] > live.focal + 0.5 ? i : i + 1) : i - 1)); live.focal = LENSES[j]; liveToDoc(); commit({ rebuild: false }); renderCamPanel(); toast(live.focal + ' mm'); }
});
// ── 用說的搭景：打字或語音 → director.js 解析 → 放建物庫零件、改天氣時刻與鏡頭 ──
// AI 生成的建物也能用說的放：「放新竹車站」
for (const a of ASSETS) if (a.generated) registerNoun(a.name.replace(/（.*$/, ''), a.id);
const ERA_BY_LUT = { qing: 'qing', showa: 'japan', fade60: 'postwar', film85: 'postwar', now: 'now' };
function sayFrame() {
  const cam = mode === 'edit' ? editorCam : shotCam, t = mode === 'edit' ? editCtl.target : live.target, d = new T.Vector3();
  cam.getWorldDirection(d); d.y = 0; if (d.lengthSq() < 1e-6) d.set(0, 0, -1); d.normalize();
  return { center: [t.x, t.z], dir: [d.x, d.z] };
}
function sayShow(html, ms = 7000) { const o = $('sayOut'); o.innerHTML = html; o.hidden = false; clearTimeout(sayShow.h); sayShow.h = setTimeout(() => { o.hidden = true; }, ms); }
async function runCommand(text, { viaAI = false } = {}) {
  text = String(text || '').trim(); if (!text) return;
  let r = parseCommand(text, { era: ERA_BY_LUT[doc.env.lut] || null });
  // 規則聽不懂的部分：開了本機 AI 就請它改寫成標準指令再解析一次
  if (!viaAI && aiReady() && (r.unknown.length || r.notes.some(n => /找不到|聽不太懂/.test(n)))) {
    sayShow('本機 AI 解讀中…', 30000);
    try {
      const cmds = await aiRewrite(text);
      if (cmds.length) { const r2 = await runCommand(cmds.join('，'), { viaAI: true }); sayShow('<small>本機 AI 改寫成：「' + esc(cmds.join('，')) + '」</small><br>' + $('sayOut').innerHTML); return r2; }
    } catch (err) { console.warn(err); }
  }
  const out = applyOps(doc, r.ops, { frame: sayFrame(), assetById, paramsOf, selected });
  const said = [...out.said];
  if (out.said.length) { stopPlay(); doc = bindDoc(out.doc); commit(); renderEnvPanel(); if (out.added.length) select(out.added[out.added.length - 1]); else renderObjPanel(); }
  for (const u of out.ui) {
    if (u.op === 'undo') { $('undo').click(); said.push('復原一步'); }
    else if (u.op === 'template' && TEMPLATES[u.key]) { load(TEMPLATES[u.key].make(), '已換成範本：' + TEMPLATES[u.key].name); frameScene(); said.push('換成「' + TEMPLATES[u.key].name + '」'); }
    else if (u.op === 'removeSelected') { if (selected) { removeSelected(); said.push('刪掉選取的物件'); } else r.notes.push('先點一個物件再說「刪掉這個」。'); }
    else if (u.op === 'setSelected') { const it = itemOf(selected); if (it) { it.params = { ...it.params, ...paramsOf(assetById[it.asset], { ...it.params, ...u.params }) }; commit(); renderObjPanel(); said.push('改了選取的物件'); } else r.notes.push('先點一個物件，再說「改成五層樓」。'); }
    else if (u.op === 'lens') { live.focal = u.focal; liveToDoc(); commit({ rebuild: false }); renderCamPanel(); said.push(`鏡頭 ${u.focal} mm`); }
    else if (u.op === 'camera') {
      stopPlay();
      if (u.drone) { moveOpt.sec = u.seconds; applyMove({ drone: u.drone }); setMode('shot'); said.push(`空拍「${DRONES[u.drone][0]}」${u.seconds} 秒`); }
      else { const d0 = moveOpt.dist; moveOpt.dist = 48; applyMove({ move: u.move, sec: u.seconds, autoplay: false }); moveOpt.dist = d0; setMode('shot'); playT = 0; play(); said.push(`運鏡「${MOVES[u.move].replace(/（.*）/, '')}」${u.seconds} 秒`); }
    }
  }
  const msg = (said.length ? '<b>✓</b> ' + esc(said.join('；')) : '') + r.notes.map(n => `<br><span class="warn">${esc(n)}</span>`).join('');
  sayShow(msg.replace(/^<br>/, '') || '<span class="warn">沒有聽懂，按 ? 看看可以怎麼說。</span>');
  return { ...r, said };
}
// 本機 AI（WebLLM，免費、在自己的顯示卡上跑）：瀏覽器沒有 WebGPU 就不顯示按鈕
const AI_KEY = 'twtimes.studio.ai';
function setAiState(t, on) { const b = $('sayAI'); b.textContent = t; b.classList.toggle('on', !!on); }
async function enableAI(fromClick) {
  if (aiReady()) { localStorage.removeItem(AI_KEY); location.reload(); return; }
  if (fromClick && !confirm(`啟用本機 AI 解讀：第一次要下載模型（${AI_SIZE}），之後存在這個瀏覽器裡。模型在你的顯示卡上跑，不連任何 AI 伺服器、不用付費、不需要金鑰。要下載嗎？`)) return;
  setAiState('AI …');
  try {
    await loadAI(p => { setAiState('AI ' + Math.round(p.progress * 100) + '%'); sayShow('下載／載入本機 AI：' + esc(p.text.slice(0, 80)), 20000); });
    localStorage.setItem(AI_KEY, '1'); setAiState('AI ✓', true); sayShow('<b>✓</b> 本機 AI 就緒：規則聽不懂的說法會先請它改寫。再按一次「AI」可關閉。');
  } catch (err) { console.warn(err); setAiState('AI'); sayShow('<span class="warn">本機 AI 載入失敗（' + esc(err.message || err) + '），還是可以用一般指令。</span>'); }
}
if (aiSupported()) { $('sayAI').hidden = false; $('sayAI').onclick = () => enableAI(true); if (localStorage.getItem(AI_KEY)) enableAI(false); }
$('say').onsubmit = e => { e.preventDefault(); const v = $('sayText').value; $('sayText').value = ''; runCommand(v); };
$('sayHelp').onclick = () => openDialog('用說的搭景', `<p>在畫面下方打字，或按住 <kbd>T</kbd>／麥克風說話。東西會放在目前畫面中央附近，方向跟著你看的方向。說錯了說「復原」。</p>
  <h3>放東西</h3><p>「左邊放一排日治街屋」「兩側種很多行道樹」「在車站旁邊停兩台公車」「放一座現代的臺北車站」「遠處放北門」「來三台人力車」</p>
  <h3>天氣時刻</h3><p>「改成黃昏下雨」「晚上八點起濃霧」「清晨」「放晴」「地面換成柏油，範圍 2 公里」「老照片調色」「縮時到晚上九點」</p>
  <h3>鏡頭</h3><p>「鏡頭推軌 10 秒」「環繞」「空拍升起」「85mm 長鏡頭」</p>
  <h3>修改</h3><p>「刪掉所有人力車」「改成五層樓」（先點選街屋）「清空」「換成府城北門範本」</p>
  <h3>建物庫沒有的</h3><p>燈塔、廟、學校、倉庫、船等會先放「量體替身」，名字照叫；之後有正式模型再換。</p>
  <h3>本機 AI（選用）</h3><p>說法比較自由時（「想要一個下雨的日本時代車站前，天快黑了」），可按指令列的「AI」啟用本機 AI：第一次下載約 1 GB 的小模型（Qwen2.5-1.5B），之後在你自己的顯示卡上跑，免費、不連 AI 伺服器。它只負責把話改寫成上面的標準指令，放的東西仍然只來自建物庫。需要支援 WebGPU 的瀏覽器（Chrome、Edge）。</p>
  <p class="st-hint">一般指令在你的瀏覽器裡用規則解析，不連網、不需要 API 金鑰；語音辨識用瀏覽器內建的（Chrome、Edge、Safari）。</p>`);
let rec = null;
function listen(on) {
  if (!speechSupported()) { if (on) sayShow('<span class="warn">這個瀏覽器不支援語音輸入（Firefox 沒有），請用打字。</span>'); return; }
  if (on && !rec) {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition; rec = new R();
    rec.lang = 'zh-TW'; rec.interimResults = true; rec.continuous = false; let finalText = '';
    rec.onresult = e => { let t = ''; for (const r of e.results) t += r[0].transcript; $('sayText').value = t; if (e.results[e.results.length - 1].isFinal) finalText = t; };
    rec.onerror = e => { if (e.error !== 'aborted' && e.error !== 'no-speech') sayShow('<span class="warn">語音辨識失敗：' + esc(e.error) + '</span>'); };
    rec.onend = () => { $('sayMic').classList.remove('on'); const t = finalText || $('sayText').value; rec = null; if (t) { $('sayText').value = ''; runCommand(t); } };
    try { rec.start(); $('sayMic').classList.add('on'); } catch { rec = null; }
  } else if (!on && rec) rec.stop();
}
$('sayMic').addEventListener('pointerdown', e => { e.preventDefault(); listen(true); });
addEventListener('pointerup', () => { if (rec) listen(false); });
addEventListener('keyup', e => { if (e.key.toLowerCase() === 't' && rec) listen(false); });
function frameScene() {
  const b = new T.Box3().setFromObject(itemsRoot); if (b.isEmpty()) return;
  const c = b.getCenter(new T.Vector3()), r = b.getSize(new T.Vector3()).length() * 0.55;
  editCtl.target.copy(c).setY(2); editorCam.position.copy(c).add(new T.Vector3(0.75, 0.6, 0.9).normalize().multiplyScalar(r * 1.4));
}
// ── 選底景：景點清單 → 年代、節日 → 搬進片場 ──
let placesP = null, themesP = null;
const themeList = () => themesP ||= fetch('./data/themes/index.json').then(r => r.json()).then(ix => Promise.all((ix.themes || []).map(id => fetch(`./data/themes/${id}.json`).then(r => r.json()).catch(() => null)))).then(a => a.filter(Boolean)).catch(() => []);
let pickFrame = null;
function closePickFrame() { pickFrame?.close(); pickFrame = null; }
$('dialog').addEventListener('close', closePickFrame);
async function openSetPicker() {
  placesP ||= listPlaces('./');
  openDialog('場景底景：把 3D 景點整個搬進片場', '<p class="st-note">讀取景點清單…</p>');
  const P = await placesP, body = $('dialogBody');
  const card = p => `<button class="st-place" data-src="${esc(p.src)}" data-name="${esc(p.name)}"><strong>${esc(p.name)}</strong><small>${esc(p.city)}${p.note ? '・' + esc(p.note) : ''}</small></button>`;
  body.innerHTML = `<p class="st-note">選一個景點，再挑年代與節日換裝。整個場景（建物、街道、行人、節日燈籠）會變成片場的地面與背景，你可以在上面繼續擺建物、設計鏡頭。<br>天氣、時刻、路燈在片場「環境」分頁調；第一次搬某個年代要等 5–20 秒，之後會記在這台電腦裡。</p>
    <input id="spSearch" type="search" placeholder="搜尋景點：臺南、安平、西門町…" aria-label="搜尋景點">
    <h4>今昔時光（有多個年代）</h4><div class="st-places" id="spHist">${P.history.map(card).join('')}</div>
    <details><summary>全臺 ${P.modern.length} 處全臺街景（OpenStreetMap 自動生成）</summary><div class="st-places" id="spModern">${P.modern.map(card).join('')}</div></details>`;
  $('spSearch').oninput = e => { const q = e.target.value.trim(); body.querySelectorAll('.st-place').forEach(b => { b.hidden = !!q && !b.textContent.includes(q); }); if (q) body.querySelector('details').open = true; };
  body.querySelectorAll('.st-place').forEach(b => b.onclick = () => pickPlace(b.dataset.src, b.dataset.name));
}
async function pickPlace(src, name) {
  closePickFrame();
  const body = $('dialogBody');
  body.innerHTML = `<p class="st-note"><b>${esc(name)}</b>　<span id="spStat">開啟景點中…</span></p><div id="spOpts"></div>`;
  const stat = t => { const n = $('spStat'); if (n) n.textContent = t; };
  pickFrame = openSceneFrame(src, { onStatus: stat });
  let ctx;
  try { ctx = await pickFrame.ready; } catch (err) { stat('打不開這個景點：' + err.message); return; }
  const eras = erasOf(ctx.api).filter(e => !e.goto), cur = ctx.api.state?.era ?? 0, themes = await themeList();
  stat(eras.length > 1 ? `有 ${eras.length} 個年代，選一個：` : '準備好了');
  let era = String((eras.find(e => e.index === cur) || eras[eras.length - 1] || {}).id ?? '');
  $('spOpts').innerHTML = `${eras.length > 1 ? `<div class="st-chips" id="spEras">${eras.map(e => `<button data-era="${esc(e.id)}" aria-pressed="${e.id === era}">${esc(e.year)} ${esc(e.name)}</button>`).join('')}</div>` : ''}
    <label class="st-f"><span>節日換裝</span><select id="spTheme"><option value="">不換裝</option>${themes.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label>
    <label class="st-f check"><span>沿用景點目前的鏡位、時刻與天氣</span><input type="checkbox" id="spAdopt" checked></label>
    <p class="st-note">會開一個新的片場（目前的搭景可按「復原」找回）。</p>
    <div class="st-row"><button id="spBack">← 換景點</button><button id="spGo" class="primary">搬進片場</button></div>`;
  $('spEras')?.querySelectorAll('button').forEach(b => b.onclick = () => { era = b.dataset.era; $('spEras').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $('spBack').onclick = () => { closePickFrame(); openSetPicker(); };
  $('spGo').onclick = async () => {
    $('spGo').disabled = true; const theme = $('spTheme').value, adopt = $('spAdopt').checked;
    const set = { src, name, era: era || null, theme, eras: eras.map(e => ({ id: e.id, year: e.year, name: e.name })) };
    try {
      const key = setKey(set);
      if (!(await cacheGet(key))?.glb) {
        const { glb, meta } = await bakeIn(ctx, { era: set.era, theme }, stat);
        await cachePut(key, { glb, meta, eras: erasOf(ctx.api) });
      }
    } catch (err) { console.error(err); stat('打包失敗：' + (err?.message || err)); $('spGo').disabled = false; return; }
    closePickFrame(); $('dialog').close();
    const e = eras.find(x => x.id === era); set.year = e?.year || ''; set.eraName = e?.name || '';
    await useSet(set, { fresh: true, adopt });
  };
}
function renderAllPanels() { renderObjPanel(); renderCamPanel(); renderEnvPanel(); renderOutPanel(); }

// ── 分鏡表（多鏡頭）：畫面下方一排鏡頭卡，點一下切換，拖曳排序 ──
// 每鏡有自己的關鍵影格、焦距、運鏡與「畫面氣氛」look（時刻、天氣、霧、調色、底景年代），切換時換進 doc.env。
const thumbsOf = new Map(); // 鏡頭 id → 縮圖 dataURL（不存檔）
const thumbRT = new T.WebGLRenderTarget(192, 108), thumbCam = new T.PerspectiveCamera();
function shootShotThumb(sh) {
  // 用這一鏡第一格（沒有影格就用目前鏡位）拍一張小圖；沒有後製，只為了認得出是哪一鏡
  const A = aspectOf(sh.aspect), w = 192, h = Math.max(48, Math.round(w / Math.max(0.5, A))), k = sortKeys(sh.keys)[0] || sh.cam;
  if (thumbRT.width !== w || thumbRT.height !== h) thumbRT.setSize(w, h);
  thumbCam.position.fromArray(k.pos); thumbCam.up.set(0, 1, 0); thumbCam.lookAt(new T.Vector3(...k.target)); thumbCam.rotateZ(rad(k.roll || 0));
  thumbCam.fov = focalToVFov(k.focal || 35, A); thumbCam.aspect = A; thumbCam.near = 0.15; thumbCam.far = 6000; thumbCam.updateProjectionMatrix();
  const vis = editorGroup.visible; setEditorVisible(false);
  renderer.setRenderTarget(thumbRT); renderer.render(scene, thumbCam); renderer.setRenderTarget(null);
  setEditorVisible(vis);
  const px = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(thumbRT, 0, 0, w, h, px);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); // 上下翻轉
  g.putImageData(img, 0, 0); return c.toDataURL('image/jpeg', 0.7);
}
let stripTimer = 0;
function queueStrip() { clearTimeout(stripTimer); stripTimer = setTimeout(() => { if (recorder) return; thumbsOf.delete(doc.shot.id); renderStrip(); if (!barDrag) renderEditBar(); }, 700); }
function renderStrip() {
  const host = $('shotStrip'); if (!host) return;
  if (!recorder) for (const sh of doc.shots) if (!thumbsOf.has(sh.id)) { try { thumbsOf.set(sh.id, shootShotThumb(sh)); } catch (err) { console.warn('鏡頭縮圖', err); thumbsOf.set(sh.id, ''); } }
  const total = timeline(doc).total;
  host.innerHTML = doc.shots.map((sh, k) => { const [ci, co] = clipRange(sh), sec = co - ci, lk = sh.look || {};
    const tags = [lk.era != null && doc.set ? (doc.set.eras?.find(e => e.id === lk.era)?.year || lk.era) : '', lk.hour != null && k !== doc.active ? `${String(Math.floor(lk.hour)).padStart(2, '0')}:${String(Math.round(lk.hour % 1 * 60)).padStart(2, '0')}` : '', lk.weather && lk.weather !== 'clear' && k !== doc.active ? WEATHERS[lk.weather] : ''].filter(Boolean).join('・');
    return `<button class="st-shot${k === doc.active ? ' on' : ''}${sec ? '' : ' empty'}" draggable="true" data-shot="${k}" title="${esc(sh.name)}${sh.note ? '：' + esc(sh.note) : ''}（拖曳可排序）" aria-pressed="${k === doc.active}">
      <span class="th" style="${thumbsOf.get(sh.id) ? `background-image:url(${thumbsOf.get(sh.id)})` : ''}"><b>${k + 1}</b>${tags ? `<i>${esc(tags)}</i>` : ''}</span>
      <span class="nm">${esc(sh.name)}</span><small>${sec ? sec.toFixed(1) + ' 秒' : '未設運鏡'}</small></button>`; }).join('')
    + `<div class="st-shot-tools"><button id="shotAdd" title="以目前鏡位新增一鏡（N）" ${doc.shots.length >= MAX_SHOTS ? 'disabled' : ''}>＋ 新鏡頭</button><button id="shotDup" title="複製這一鏡（含運鏡）">複製</button><button id="shotDel" class="danger" title="刪除這一鏡" ${doc.shots.length < 2 ? 'disabled' : ''}>刪除</button><small>${doc.shots.length} 鏡・全片 ${total.toFixed(1)} 秒</small></div>`;
  host.querySelectorAll('.st-shot').forEach(b => {
    b.onclick = () => { const k = +b.dataset.shot; setFilm(false); if (k !== doc.active) { switchShot(k); commit({ rebuild: false }); } };
    b.ondragstart = e => { e.dataTransfer.setData('text/x-shot', b.dataset.shot); e.dataTransfer.effectAllowed = 'move'; };
    b.ondragover = e => { if (e.dataTransfer.types.includes('text/x-shot')) { e.preventDefault(); b.classList.add('drop'); } };
    b.ondragleave = () => b.classList.remove('drop');
    b.ondrop = e => { e.preventDefault(); b.classList.remove('drop'); const from = +e.dataTransfer.getData('text/x-shot'), to = +b.dataset.shot; moveShot(from, to); };
  });
  $('shotAdd').onclick = () => addShot();
  $('shotDup').onclick = () => addShot({ copy: true });
  $('shotDel').onclick = () => deleteShot(doc.active);
}
/** 換到第 k 鏡：先把目前的畫面氣氛記回這一鏡，再換進下一鏡的；底景年代不同就換底景（回傳等待底景的 Promise） */
function switchShot(k, { keepPlay = false } = {}) {
  if (!doc.shots[k]) return Promise.resolve();
  if (!keepPlay) stopPlay();
  if (k !== doc.active) {
    doc.shot.look = lookOf(doc.env, doc.set);
    if (!keepPlay) liveToDoc();
    doc.active = k; doc.shot = doc.shots[k];
  }
  const lk = doc.shot.look; let wait = Promise.resolve();
  if (lk) {
    for (const key of ['hour', 'weather', 'fog', 'lut', 'lutAmt']) if (lk[key] != null) doc.env[key] = lk[key];
    if (doc.set && lk.era != null && lk.era !== doc.set.era) { doc.set.era = lk.era; const e = doc.set.eras?.find(x => x.id === lk.era); if (e) { doc.set.year = e.year; doc.set.eraName = e.name; } wait = applySet(); }
  }
  env.apply(doc.env); setShotFromDoc(); previewing = false;
  if (!keepPlay) { playT = 0; if (doc.shot.keys.length) previewAt(0); }
  if (!recorder) resize();
  drawPath(); drawKeyMarks(); renderCamPanel(); renderEnvPanel(); renderStrip(); if (!keepPlay) renderOutPanel();
  return wait;
}
function addShot({ copy = false } = {}) {
  if (doc.shots.length >= MAX_SHOTS) { toast(`最多 ${MAX_SHOTS} 鏡`); return; }
  stopPlay(); liveToDoc(); doc.shot.look = lookOf(doc.env, doc.set);
  const sh = newShot(copy ? doc.shot : { ...doc.shot, keys: [], lapseTo: null, move: null }, doc.shots.length + 1);
  sh.look = lookOf(doc.env, doc.set); if (copy) sh.name = `${doc.shot.name}（複製）`.slice(0, 30);
  doc.shots.splice(doc.active + 1, 0, sh); doc.active += 1; doc.shot = sh;
  switchShot(doc.active); commit({ rebuild: false });
  toast(copy ? `已複製成第 ${doc.active + 1} 鏡` : `第 ${doc.active + 1} 鏡：從目前鏡位開始，調好鏡頭按「＋ 關鍵影格」或套用一鍵運鏡`, 3600);
}
function deleteShot(k) {
  if (doc.shots.length < 2) return;
  const sh = doc.shots[k]; if (sh.keys.length > 1 && !confirm(`刪除「${sh.name}」？（可按復原找回）`)) return;
  stopPlay(); doc.shots.splice(k, 1); thumbsOf.delete(sh.id);
  const to = Math.min(k, doc.shots.length - 1); doc.active = to; doc.shot = doc.shots[to];
  switchShot(to); commit({ rebuild: false }); toast(`已刪除「${sh.name}」`);
}
function moveShot(from, to) {
  if (from === to || !doc.shots[from] || !doc.shots[to]) return;
  const cur = doc.shot, [sh] = doc.shots.splice(from, 1); doc.shots.splice(to, 0, sh);
  doc.active = doc.shots.indexOf(cur); commit({ rebuild: false }); renderStrip(); renderCamPanel(); renderOutPanel();
}
async function playAll() {
  if (seq && playing) { stopPlay(); return; }
  const TL = timeline(doc); if (!TL.total) { toast('每一鏡都還沒有兩格以上的關鍵影格'); return; }
  setFilm(true); if (film.t >= TL.total - 0.05) film.t = 0;
  if (film.t === 0) composer.clear();
  const pos = locate(TL, film.t); if (pos.k !== doc.active) await switchShot(pos.k, { keepPlay: true });
  seq = true; playing = true; $('play').textContent = '❚❚'; $('playAll').textContent = '❚❚ 全片';
  startFilmAudio();
}

// ── 全片模式（剪輯時間軸）──
/** 開關全片模式：開的時候切到鏡頭視角，畫面疊上轉場與字幕 */
function setFilm(on) {
  if (film.on === on) return; film.on = on;
  if (on && mode !== 'shot') setMode('shot');
  $('filmFx').hidden = !(on && mode === 'shot'); renderEditBar();
}
/** 把全片時間 t 套到畫面：換到該鏡、設定鏡頭時間、記下轉場狀態 */
function applyFilm(t, TL = timeline(doc)) {
  const pos = locate(TL, t); if (!pos) return;
  if (pos.k !== doc.active) { composer.cut(); switchShot(pos.k, { keepPlay: true }); }
  playT = pos.shotT; previewAt(playT); film.fx = pos.fx;
  if (doc.shot.lapseTo != null && frameN % 2 === 0) env.apply({ ...doc.env, hour: hourAt(playT) });
  movePlayhead();
}
let seekScratch = null;
async function filmSeek(t) {
  stopPlay(); setFilm(true); const TL = timeline(doc);
  film.t = Math.min(Math.max(0, t), TL.total);
  // 跳到轉場中間：先拍一張上一鏡最後一格當定格畫面，溶接、網點溶解才看得到舊畫面
  const pos = locate(TL, film.t), i = TL.segs.findIndex(g => g.k === pos?.k), prev = TL.segs[i - 1];
  if (pos?.fx && prev && !['dip', 'white', 'freeze'].includes(pos.fx.kind) && !recorder) {
    if (prev.k !== doc.active) await switchShot(prev.k, { keepPlay: true });
    playT = prev.out; previewAt(playT); renderFrame(clock.elapsedTime, true);
    seekScratch ??= document.createElement('canvas'); seekScratch.width = canvas.width; seekScratch.height = canvas.height;
    composer.frame(seekScratch.getContext('2d'), seekScratch.width, seekScratch.height, canvas, {});
    if (pos.k === doc.active) composer.cut();
  }
  applyFilm(film.t, TL); updateTime();
}
/** 預覽：把 3D 畫面＋轉場＋字幕合成到疊在上面的畫布（跟錄影用同一個合成器） */
function drawFilmFx() {
  const c = $('filmFx'), dpr = Math.min(1.5, devicePixelRatio || 1), w = Math.max(2, Math.round(box.w * dpr)), h = Math.max(2, Math.round(box.h * dpr));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  Object.assign(c.style, { left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px' });
  const g = c.getContext('2d'); composer.frame(g, w, h, canvas, { fx: film.fx, subs: subsAt(doc.subs, film.t), brand: doc.brand, t: film.t, total: timeline(doc).total, counter: counterNow() });
  if (variant.safe && w < h) drawSafeZones(g, w, h, doc.brand.safe);
}

// 剪輯時間軸：影像軌（各鏡片段，拖左右邊裁頭尾，中間的鈕設轉場）＋字幕軌（雙擊新增、拖曳移動、點一下編輯）
let barDrag = null;
const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
function renderEditBar() {
  const host = $('editBar'); if (!host) return;
  const TL = timeline(doc), D = Math.max(TL.total, 1), pct = t => (t / D * 100).toFixed(3) + '%';
  host.classList.toggle('on', film.on);
  host.innerHTML = `<div class="st-eb-head"><b>剪輯</b><output id="ebTime">${fmt(film.t)} / ${fmt(TL.total)}</output>
      <button id="ebSub" title="在目前時間加一條字幕">＋ 字幕</button><button id="ebSrt" title="下載字幕檔（YouTube、剪映可匯入）" ${doc.subs.length ? '' : 'disabled'}>SRT</button><button id="ebSrtIn" title="匯入 SRT 字幕檔">匯入</button><button id="ebSound" title="環境音、音效、配樂">${doc.audio.on ? '♪ 聲音' : '♪ 靜音'}</button>${variant.saved ? `<button id="ebMain" class="st-eb-var" title="副版只是預覽，回主版才能編輯">${esc(doc.shot.aspect)} 副版預覽中 · 回主版</button>` : ''}${film.on ? '<button id="ebExit" title="回到單鏡編輯">離開全片</button>' : ''}</div>
    <div class="st-eb-lanes" id="ebLanes">
      <div class="st-eb-lane vid" data-lane="vid">${TL.segs.map((g, i) => { const sh = doc.shots[g.k];
        return `${g.hold ? `<div class="st-eb-hold" style="left:${pct(g.start - g.hold)};width:${pct(g.hold)}" title="定格 ${g.hold} 秒"></div>` : ''}<div class="st-eb-seg${g.k === doc.active ? ' on' : ''}" data-seg="${i}" style="left:${pct(g.start)};width:${pct(g.len)}" title="${esc(sh.name)}：${g.in.toFixed(1)}–${g.out.toFixed(1)} 秒（拖左右邊緣裁剪）"><i class="h l" data-trim="in"></i><span>${g.k + 1}・${esc(sh.name)}</span><i class="h r" data-trim="out"></i></div>
          <button class="st-eb-tr${g.trans ? ' set' : ''}" data-tr="${g.k}" style="left:${pct(g.start - g.hold / 2)}" title="進場轉場：${g.trans ? TRANSITIONS[g.trans.kind][0] + ' ' + g.trans.dur + ' 秒' : '硬切'}（點一下更改）">${g.trans ? esc(TRANSITIONS[g.trans.kind][0]) : (i ? '切' : '頭')}</button>`; }).join('') || '<span class="st-eb-empty">還沒有可播放的鏡頭：每鏡至少要兩格關鍵影格</span>'}</div>
      <div class="st-eb-lane sub" data-lane="sub" title="雙擊加字幕">${doc.subs.map((u, i) => `<div class="st-eb-sub st-${u.style}" data-sub="${i}" style="left:${pct(u.t0)};width:${pct(u.t1 - u.t0)}" title="${esc(u.text)}（${u.t0}–${u.t1} 秒；拖曳移動、點一下編輯）">${esc(u.text)}</div>`).join('')}</div>
      <div class="st-eb-head-line" id="ebPlayhead" style="left:${pct(film.t)}"></div>
    </div>`;
  const lanes = $('ebLanes'), tAt = e => { const r = lanes.getBoundingClientRect(); return Math.max(0, Math.min(TL.total, (e.clientX - r.left) / r.width * D)); };
  lanes.onpointerdown = e => {
    const trim = e.target.closest('[data-trim]'), seg = e.target.closest('[data-seg]'), sub = e.target.closest('[data-sub]'), tr = e.target.closest('[data-tr]');
    if (tr) return;
    const r = lanes.getBoundingClientRect(), x0 = e.clientX, perPx = D / r.width;
    if (trim && seg) {
      const g = TL.segs[+seg.dataset.seg], sh = doc.shots[g.k], span = keySpan(sh), side = trim.dataset.trim;
      barDrag = { move: ev => { const d = (ev.clientX - x0) * perPx; if (side === 'in') sh.in = Math.round(Math.min(Math.max(0, g.in + d), g.out - 0.2) * 10) / 10; else { const o = Math.round(Math.max(Math.min(span, g.out + d), g.in + 0.2) * 10) / 10; sh.out = o >= span ? null : o; } renderEditBar(); } };
    } else if (sub) {
      const u = doc.subs[+sub.dataset.sub], a = u.t0, b = u.t1; let moved = false;
      barDrag = { move: ev => { const d = (ev.clientX - x0) * perPx; if (Math.abs(ev.clientX - x0) > 3) moved = true; if (!moved) return; const L = b - a, n = Math.round(Math.max(0, a + d) * 10) / 10; u.t0 = n; u.t1 = Math.round((n + L) * 100) / 100; renderEditBar(); },
        up: () => { if (!moved) editSub(+sub.dataset.sub); } };
    } else barDrag = { move: ev => filmSeek(tAt(ev)) };
    if (!sub && !trim) filmSeek(tAt(e));
    lanes.setPointerCapture(e.pointerId);
  };
  lanes.onpointermove = e => barDrag?.move(e);
  lanes.onpointerup = () => { const d = barDrag; barDrag = null; if (!d) return; d.up?.(); doc.subs.sort((a, b) => a.t0 - b.t0); commit({ rebuild: false }); renderStrip(); renderCamPanel(); if (film.on) applyFilm(film.t); };
  lanes.ondblclick = e => { if (e.target.closest('[data-lane="sub"]') && !e.target.closest('[data-sub]')) addSub(tAt(e)); };
  host.querySelectorAll('[data-tr]').forEach(b => b.onclick = () => editTrans(+b.dataset.tr));
  $('ebSub').onclick = () => addSub(film.on ? film.t : 0);
  $('ebSrt').onclick = () => { download(new Blob([toSRT(doc.subs)], { type: 'text/plain' }), fileBase() + '.srt'); toast(`字幕檔已下載（${doc.subs.length} 條）`); };
  $('ebSrtIn').onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.srt,text/plain'; i.onchange = async () => { const f = i.files[0]; if (!f) return; const got = fromSRT(await f.text()); if (!got.length) { toast('讀不到字幕'); return; } doc.subs = [...doc.subs, ...got].slice(0, MAX_SUBS).sort((a, b) => a.t0 - b.t0); commit({ rebuild: false }); renderEditBar(); toast(`匯入 ${got.length} 條字幕`); }; i.click(); };
  $('ebSound').onclick = openSoundPanel;
  if ($('ebExit')) $('ebExit').onclick = () => { stopPlay(); if (variant.saved) setVariant('main'); setFilm(false); };
  if ($('ebMain')) $('ebMain').onclick = () => setVariant('main');
}
function movePlayhead() { const TL = timeline(doc), p = $('ebPlayhead'); if (p) p.style.left = (film.t / Math.max(TL.total, 1) * 100).toFixed(3) + '%'; const o = $('ebTime'); if (o) o.textContent = `${fmt(film.t)} / ${fmt(TL.total)}`; }
function addSub(t) {
  if (doc.subs.length >= MAX_SUBS) { toast(`最多 ${MAX_SUBS} 條字幕`); return; }
  const u = normalizeSub({ t0: t, t1: t + 3, text: '字幕', style: doc.subs.length ? 'bottom' : 'caption' });
  doc.subs.push(u); doc.subs.sort((a, b) => a.t0 - b.t0); commit({ rebuild: false }); renderEditBar(); editSub(doc.subs.indexOf(u));
}
function editSub(i) {
  const u = doc.subs[i]; if (!u) return;
  openDialog('字幕', `<div class="st-prose st-subedit">
    <label class="st-f"><span>文字</span><textarea id="su_text" rows="3" maxlength="120">${esc(u.text)}</textarea></label>
    <label class="st-f"><span>樣式</span><select id="su_style">${Object.entries(SUB_STYLES).map(([k, n]) => `<option value="${k}" ${k === u.style ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <div class="st-row"><label class="st-f"><span>開始（秒）</span><input id="su_t0" type="number" step="0.1" min="0" value="${u.t0}"></label><label class="st-f"><span>結束（秒）</span><input id="su_t1" type="number" step="0.1" min="0" value="${u.t1}"></label></div>
    <p class="st-note">底部字幕：旁白、對白。置中大標題：片名、年代（如「一九三五」）。左下地點年代牌：「臺中驛・1935」。</p>
    <div class="st-row"><button id="su_ok" class="primary">好</button><button id="su_del" class="danger">刪除這條</button></div></div>`);
  $('su_text').focus(); $('su_text').select();
  $('su_ok').onclick = () => { const n = normalizeSub({ ...u, text: $('su_text').value, style: $('su_style').value, t0: +$('su_t0').value, t1: +$('su_t1').value }); if (n) doc.subs[i] = n; else doc.subs.splice(i, 1); doc.subs.sort((a, b) => a.t0 - b.t0); $('dialog').close(); commit({ rebuild: false }); renderEditBar(); };
  $('su_del').onclick = () => { doc.subs.splice(i, 1); $('dialog').close(); commit({ rebuild: false }); renderEditBar(); };
}
function editTrans(k) {
  const sh = doc.shots[k]; if (!sh) return; const cur = sh.trans?.kind || 'cut', first = timeline(doc).segs[0]?.k === k;
  openDialog(`第 ${k + 1} 鏡的進場轉場`, `<div class="st-prose">
    <div class="st-trgrid">${Object.entries(TRANSITIONS).filter(([key]) => !first || ['cut', 'dip', 'white'].includes(key)).map(([key, [n, , d]]) => `<button data-k="${key}" aria-pressed="${key === cur}" title="${esc(d)}"><b>${esc(n)}</b><small>${esc(d)}</small></button>`).join('')}</div>
    <label class="st-f range" ${cur === 'match' || cur === 'cut' ? 'hidden' : ''}><span>轉場長度</span><output id="tr_o">${sh.trans?.dur ?? 1} 秒</output><input id="tr_d" type="range" min="0.2" max="4" step="0.1" value="${sh.trans?.dur ?? 1}"></label>
    ${first ? '<p class="st-note">第一鏡只能從黑場或白閃亮出來。</p>' : '<p class="st-note">換年代很適合「匹配剪接」（同構圖一剪換年代）、「網點溶解」「溶接」「定格」；同一場景換角度用「硬切」或「甩鏡」。</p>'}</div>`);
  let kind = cur;
  $('tr_d').oninput = e => { $('tr_o').textContent = e.target.value + ' 秒'; };
  $('dialogBody').querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
    kind = b.dataset.k; $('dialogBody').querySelectorAll('[data-k]').forEach(x => x.setAttribute('aria-pressed', x === b));
    if (kind !== 'cut' && !sh.trans) { $('tr_d').value = TRANSITIONS[kind][1]; $('tr_o').textContent = TRANSITIONS[kind][1] + ' 秒'; }
    apply();
  });
  $('tr_d').onchange = () => apply();
  function apply() {
    sh.trans = kind === 'cut' ? null : kind === 'match' ? { kind, dur: 0 } : { kind, dur: +$('tr_d').value };
    $('tr_d').closest('label').hidden = kind === 'match' || kind === 'cut';
    if (kind === 'match') { const segs = timeline(doc).segs, i = segs.findIndex(g => g.k === k), prev = segs[i - 1]; if (prev) { sh.keys = matchKeys(doc.shots[prev.k], sh, (x, t) => sampleShot(x.keys, t, x.ease)); thumbsOf.delete(sh.id); if (k === doc.active) { setShotFromDoc(); previewAt(playT); } toast('已把這一鏡的構圖對齊上一鏡最後一格'); } } commit({ rebuild: false }); renderEditBar(); renderCamPanel(); const TL = timeline(doc), g = TL.segs.find(x => x.k === k); if (g) { composer.clear(); filmSeek(Math.max(0, g.start - g.hold - 0.6)); playAll(); } }
}
$('playAll').onclick = playAll;

// ── 聲音（audio.js）：環境音＋轉場音效程式合成，配樂只存本機；預覽與錄影用同一條音軌 ──
const filmAudio = { ctx: null, src: null, key: '', buf: null, busy: null, dest: null, recording: false, music: new Map() };
const audioCtx = () => (filmAudio.ctx ??= new AudioContext());
async function musicBuffer() {
  const m = doc.audio.music; if (!m?.name) return null;
  if (filmAudio.music.has(m.name)) return filmAudio.music.get(m.name);
  const rec = await musicGet(m.name); if (!rec) return null;
  const buf = await audioCtx().decodeAudioData(await rec.blob.arrayBuffer()); filmAudio.music.set(m.name, buf); return buf;
}
/** 整部片的音軌（同樣的剪輯與聲音設定只算一次） */
async function getSoundtrack() {
  const TLs = timeline(doc), plan = soundPlan(doc, TLs, { extraHits: buildSoundHits(TLs) }), key = JSON.stringify([plan, doc.audio]);
  if (filmAudio.key === key && filmAudio.buf) return filmAudio.buf;
  if (filmAudio.busy?.key === key) return filmAudio.busy.p;
  const p = (async () => { const mbuf = await musicBuffer().catch(() => null); return renderSoundtrack(plan, { amb: doc.audio.amb, sfx: doc.audio.sfx, music: mbuf ? { ...MUSIC_DEFAULT, ...doc.audio.music, buffer: mbuf } : null }); })();
  filmAudio.busy = { key, p };
  const buf = await p; if (filmAudio.busy?.key === key) { filmAudio.key = key; filmAudio.buf = buf; filmAudio.busy = null; } return buf;
}
async function startFilmAudio() {
  stopFilmAudio(); if (!doc.audio.on) return;
  const ac = audioCtx(); if (ac.state === 'suspended') ac.resume().catch(() => { });
  const my = {}; filmAudio.want = my;
  let buf; try { buf = await getSoundtrack(); } catch (err) { console.warn('聲音合成失敗', err); return; }
  if (filmAudio.want !== my || !playing || !seq) return;
  const src = ac.createBufferSource(); src.buffer = buf; src.connect(ac.destination); if (filmAudio.recording && filmAudio.dest) src.connect(filmAudio.dest);
  src.start(0, Math.min(film.t, Math.max(0, buf.duration - 0.05))); filmAudio.src = src;
}
function stopFilmAudio() { filmAudio.want = null; try { filmAudio.src?.stop(); } catch { } filmAudio.src = null; }
function openSoundPanel() {
  const a = doc.audio, m = a.music || { ...MUSIC_DEFAULT }, plan = soundPlan(doc, timeline(doc));
  const per = timeline(doc).segs.map(g => { const ks = [...new Set(plan.beds.filter(b => b.t1 > g.start && b.t0 < g.start + g.len).map(b => BEDS[b.kind][0]))]; return `<li><b>${g.k + 1}・${esc(doc.shots[g.k].name)}</b>：${ks.join('、') || '—'}</li>`; }).join('');
  const hitNames = [...new Set(plan.hits.map(h => HITS[h.kind][0]))];
  openDialog('聲音', `<div class="st-prose st-sound">
    <label class="st-f check"><span>全片有聲音</span><input type="checkbox" id="au_on" ${a.on ? 'checked' : ''}></label>
    <label class="st-f range"><span>環境音</span><output id="au_amb_o">${Math.round(a.amb * 100)}%</output><input id="au_amb" type="range" min="0" max="1" step="0.05" value="${a.amb}"></label>
    <label class="st-f range"><span>音效（轉場、車鈴、汽笛）</span><output id="au_sfx_o">${Math.round(a.sfx * 100)}%</output><input id="au_sfx" type="range" min="0" max="1" step="0.05" value="${a.sfx}"></label>
    <p class="st-note">環境音依每鏡的年代、天氣、時刻自動配，全部用程式合成（沒有音效檔、沒有授權問題）：</p><ul class="st-note">${per || '<li>還沒有可播放的鏡頭</li>'}</ul>
    ${hitNames.length ? `<p class="st-note">音效：${hitNames.join('、')}</p>` : ''}
    <h4>配樂（選用）</h4>
    <div class="st-row"><button id="au_pick">${m.name ? '換一首' : '選擇音樂檔'}</button><span class="st-note" id="au_name">${m.name ? esc(m.name) : '還沒有配樂'}</span>${m.name ? '<button id="au_clear" class="danger">拿掉配樂</button>' : ''}</div>
    <p class="st-note">音樂檔只存在你這台電腦的瀏覽器，不會放進分享網址或場景檔（別人打開只聽得到環境音）。請用你有權使用的音樂。</p>
    ${m.name ? `<label class="st-f range"><span>配樂音量</span><output id="au_mv_o">${Math.round(m.vol * 100)}%</output><input id="au_mv" type="range" min="0" max="1" step="0.05" value="${m.vol}"></label>
    <div class="st-row"><label class="st-f"><span>淡入（秒）</span><input id="au_fi" type="number" min="0" max="10" step="0.5" value="${m.fadeIn}"></label><label class="st-f"><span>淡出（秒）</span><input id="au_fo" type="number" min="0" max="10" step="0.5" value="${m.fadeOut}"></label><label class="st-f"><span>從第幾秒開始</span><input id="au_off" type="number" min="0" step="0.5" value="${m.offset}"></label></div>
    <label class="st-f check"><span>底部字幕（旁白）時自動壓低配樂</span><input type="checkbox" id="au_duck" ${m.duck ? 'checked' : ''}></label>
    <label class="st-f check"><span>音樂比影片短時重複播放</span><input type="checkbox" id="au_loop" ${m.loop ? 'checked' : ''}></label>` : ''}
    <div class="st-row"><button id="au_play" class="primary">▶ 從頭試聽全片</button></div></div>`);
  const save = () => { commit({ rebuild: false }); renderEditBar(); };
  $('au_on').onchange = e => { a.on = e.target.checked; save(); };
  for (const [id, k] of [['au_amb', 'amb'], ['au_sfx', 'sfx']]) $(id).oninput = e => { a[k] = +e.target.value; $(id + '_o').textContent = Math.round(a[k] * 100) + '%'; }, $(id).onchange = save;
  $('au_pick').onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'audio/*'; i.onchange = async () => {
    const f = i.files[0]; if (!f) return; if (f.size > 60 * 1024 * 1024) { toast('音樂檔太大（上限 60 MB）'); return; }
    try { await audioCtx().decodeAudioData(await f.arrayBuffer()); } catch { toast('這個瀏覽器讀不了這個音樂檔，請換 MP3、M4A 或 WAV'); return; }
    await musicPut(f.name, f); filmAudio.music.delete(f.name); a.music = { ...MUSIC_DEFAULT, ...(a.music || {}), name: f.name }; save(); openSoundPanel(); toast('配樂：' + f.name);
  }; i.click(); };
  if ($('au_clear')) $('au_clear').onclick = () => { a.music = null; save(); openSoundPanel(); };
  if ($('au_mv')) {
    $('au_mv').oninput = e => { a.music.vol = +e.target.value; $('au_mv_o').textContent = Math.round(a.music.vol * 100) + '%'; }; $('au_mv').onchange = save;
    for (const [id, k] of [['au_fi', 'fadeIn'], ['au_fo', 'fadeOut'], ['au_off', 'offset']]) $(id).onchange = e => { a.music[k] = Math.max(0, +e.target.value || 0); save(); };
    $('au_duck').onchange = e => { a.music.duck = e.target.checked; save(); }; $('au_loop').onchange = e => { a.music.loop = e.target.checked; save(); };
    musicGet(a.music.name).then(r => { if (!r && $('au_name')) $('au_name').textContent = `${a.music.name}（這台電腦沒有這個檔案，請重新選擇）`; });
  }
  $('au_play').onclick = () => { $('dialog').close(); stopPlay(); film.t = 0; playAll(); };
}

// ── 成品檢查（借鏡 make-the-film「輸出後檢查」＋ manifest「節奏檢查」）：長度、聲音、黑畫面、接點縮圖 ──
function grabCheck(src, label) {
  const w = 240, h = Math.max(1, Math.round(w * src.height / src.width)), c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.drawImage(src, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data; let sum = 0; for (let i = 0; i < d.length; i += 16) sum += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
  return { label, url: c.toDataURL('image/jpeg', 0.75), lum: sum / (d.length / 16) };
}
async function checkClip(blob, { seconds, frames, stopped, sound, shots, W, H }) {
  const rows = [], ok = (pass, text) => rows.push({ pass, text });
  let info = null; try { info = await probeClip(blob); } catch (err) { console.warn('讀不回影片', err); }
  if (info) {
    ok(Math.abs(info.duration - seconds) < 0.25, `長度 ${info.duration.toFixed(2)} 秒（預期 ${seconds.toFixed(2)} 秒，${frames} 格）`);
    if (sound) ok(info.hasAudio && Math.abs(info.audioDuration - seconds) < 0.5, info.hasAudio ? `有聲音（${info.audioDuration.toFixed(2)} 秒）` : '沒有錄到聲音');
    else rows.push({ pass: null, text: '無聲版（輸出分頁可勾「錄進聲音」）' });
  } else ok(false, '影片讀不回來，可能壞掉了');
  if (stopped) ok(false, '中途停止，影片不完整');
  const dark = shots.filter(s => s.lum < 6); ok(!dark.length, dark.length ? `有 ${dark.length} 張接點縮圖幾乎全黑：${dark.map(s => s.label).join('、')}（黑場轉場中間可以忽略）` : '接點畫面都不是全黑');
  if (W < 1280 && H < 1280) rows.push({ pass: null, text: `這是 ${W} × ${H} 草稿；節奏確定後改 1920 px 輸出正片` });
  const TL = timeline(doc), long = TL.segs.filter(g => g.len > 8 && !doc.subs.some(s => s.t0 < g.start + g.len && s.t1 > g.start));
  if (long.length) rows.push({ pass: null, text: `節奏提醒：${long.map(g => '第 ' + (g.k + 1) + ' 鏡').join('、')} 超過 8 秒又沒有字幕，短影音觀眾可能滑走` });
  for (const r of pacingRows()) rows.push(r);
  window.lastStudioCheck = { rows, info };
  openDialog('成品檢查', `<div class="st-prose"><ul class="st-check">${rows.map(r => `<li class="${r.pass === true ? 'ok' : r.pass === false ? 'bad' : 'info'}">${r.pass === true ? '✓' : r.pass === false ? '✗' : 'ⓘ'} ${esc(r.text)}</li>`).join('')}</ul>
    <div class="st-contact">${shots.map(s => `<figure><img src="${s.url}" alt=""><figcaption>${esc(s.label)}</figcaption></figure>`).join('')}</div></div>`);
}

// ── 劇本工具鏡頭包（shot-package.js）──
const pkgCode = () => (doc.shot.name.split(/\s+/)[0] || 'shot').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 30);
/** 套一個劇本鏡頭到目前這一鏡：鏡號、說明、畫幅、焦距、時刻天氣、年代、運鏡與秒數 */
function applyScriptShot(p) {
  if (p.name || p.code) doc.shot.name = (p.name || p.code).slice(0, 30);
  if (p.note) doc.shot.note = p.note;
  if (p.aspect) for (const sh of doc.shots) sh.aspect = p.aspect;
  if (p.focal) live.focal = p.focal;
  if (p.hour != null) doc.env.hour = p.hour;
  if (p.weather) doc.env.weather = p.weather;
  env.apply(doc.env); liveToDoc(); resize();
  const sec = p.sec || 8;
  if (p.move) applyMove({ [DRONES[p.move] ? 'drone' : 'move']: p.move, sec, autoplay: false });
  else doc.shot.keys = makeMove('still', { pos: live.pos.toArray(), target: live.target.toArray(), focal: live.focal, roll: live.roll }, { seconds: sec });
  doc.shot.look = lookOf(doc.env, doc.set);
}
async function importScriptShots(list) {
  const first = list[0], want = list.find(x => x.set)?.set;
  if (want && doc.set?.src !== want.src) await useSet({ src: want.src, name: want.name || want.src.replace('place=', ''), era: want.era, year: want.year, theme: '' }, { fresh: true, adopt: true });
  else if (want && doc.set) { const id = matchEra(doc.set.eras, want.era, want.year); if (id && id !== doc.set.era) { doc.set.era = id; await applySet(); } }
  const others = list.filter(x => x.set && x.set.src !== want?.src).length;
  let firstIdx = doc.active;
  list.forEach((p, i) => {
    if (i > 0 || doc.shot.keys.length >= 2) addShot();
    if (i === 0) firstIdx = doc.active;
    applyScriptShot(p);
    if (p.set && doc.set && p.set.src === doc.set.src) { const id = matchEra(doc.set.eras, p.set.era, p.set.year); if (id) doc.shot.look = { ...doc.shot.look, era: id }; }
  });
  commit({ rebuild: false }); await switchShot(firstIdx); renderStrip(); renderEditBar(); setMode('shot');
  toast(`已從劇本匯入 ${list.length} 鏡${others ? `（${others} 鏡是別的景點，先用同一個底景，可另開片場拍）` : ''}`, 5000);
  window.lastScriptImport = { count: list.length, first: first.code };
}
/** 運鏡路徑每格的攝影機朝向（四元數 x,y,z,w），跟 GLB／.chan 一致 */
const orientQuat = (() => { const c = new T.PerspectiveCamera(); return s => { c.position.fromArray(s.pos); c.up.set(0, 1, 0); c.lookAt(new T.Vector3(...s.target)); c.rotateZ(rad(s.roll || 0)); return c.quaternion.toArray(); }; })();
// 深度圖：反比深度（近白遠黑，跟 MiDaS／ControlNet depth 一樣），範圍依畫面內物件自動估
const depthMat = new T.ShaderMaterial({
  uniforms: { near: { value: 1 }, far: { value: 500 }, raw: { value: 0 } },
  vertexShader: `#include <common>
#include <batching_pars_vertex>
#include <skinning_pars_vertex>
varying float vZ;
void main() {
#include <batching_vertex>
#include <skinbase_vertex>
#include <begin_vertex>
#include <skinning_vertex>
#include <project_vertex>
  vZ = -mvPosition.z;
}`,
  fragmentShader: `uniform float near; uniform float far; uniform float raw; varying float vZ;
void main() { if (raw > 0.5) { gl_FragColor = vec4(vZ, 0.0, 0.0, 1.0); return; } float d = max(vZ, near); float v = (1.0 / d - 1.0 / far) / (1.0 / near - 1.0 / far); gl_FragColor = vec4(vec3(clamp(v, 0.0, 1.0)), 1.0); }`,
});
/** 先低解析度算一次畫面裡每點的實際距離，取 10%／98% 分位當近／遠，深度圖才有對比（讀不到浮點就退回估計值） */
function depthRange(W, H) {
  const w = 192, h = Math.max(1, Math.round(192 * H / W)), fallback = [Math.max(0.3, live.pos.distanceTo(live.target) * 0.08), 500];
  const rt = new T.WebGLRenderTarget(w, h, { type: T.FloatType, depthBuffer: true });
  try {
    depthMat.uniforms.raw.value = 1; renderer.setRenderTarget(rt); renderer.render(scene, shotCam);
    const px = new Float32Array(w * h * 4); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px);
    const d = []; for (let i = 0; i < px.length; i += 4) if (px[i] > 0.01) d.push(px[i]);
    if (d.length < w * h * 0.01) return fallback;
    d.sort((x, y) => x - y); const q = f => d[Math.min(d.length - 1, Math.floor(d.length * f))];
    const near = Math.max(0.2, q(0.1)), far = Math.max(near * 2, q(0.98) * 1.05);
    return [near, far];
  } catch { return fallback; } finally { depthMat.uniforms.raw.value = 0; renderer.setRenderTarget(null); rt.dispose(); }
}
/** 這一鏡的片場檔：[{ name: '<鏡號>/set/…', data }]＋運鏡路徑 */
async function buildSetFiles(code = pkgCode()) {
  const [a] = clipRange(doc.shot);
  if (doc.shot.keys.length < 2) toast('這一鏡沒有運鏡，先用目前鏡位當首幀');
  toast('匯出鏡頭包素材…');
  const files = [], enc = new TextEncoder(), wasPlaying = playing; stopPlay();
  const pngOf = c => new Promise(res => c.toBlob(async b => res(new Uint8Array(await b.arrayBuffer())), 'image/png'));
  await withOutputSize(async (W, H, restore) => {
    try {
      if (doc.shot.keys.length >= 2) { playT = a; previewAt(a); }
      const now = clock.elapsedTime, grab = () => { const o = document.createElement('canvas'); o.width = W; o.height = H; o.getContext('2d').drawImage(canvas, 0, 0, W, H); return o; };
      renderFrame(now, true); const ff = grab();
      // 深度：只算實體（隱藏文字標籤、雨絲、線），背景黑
      const hidden = []; scene.traverse(o => { if (o.visible && (o.isSprite || o.isPoints || o.isLine)) { o.visible = false; hidden.push(o); } });
      setEditorVisible(false);
      const bg = scene.background, fogS = scene.fog; scene.background = new T.Color(0); scene.fog = null; scene.overrideMaterial = depthMat;
      const [nr, fr] = depthRange(W, H); depthMat.uniforms.near.value = nr; depthMat.uniforms.far.value = fr;
      renderer.setRenderTarget(null); renderer.render(scene, shotCam); const dp = grab();
      scene.overrideMaterial = null; scene.background = bg; scene.fog = fogS; hidden.forEach(o => { o.visible = true; });
      const pose = document.createElement('canvas'); pose.width = W; pose.height = H; const pg = pose.getContext('2d'); pg.fillStyle = '#000'; pg.fillRect(0, 0, W, H);
      files.push({ name: `${code}/set/first-frame.png`, data: await pngOf(ff) }, { name: `${code}/set/depth.png`, data: await pngOf(dp) }, { name: `${code}/set/pose.png`, data: await pngOf(pose) });
    } finally { restore(); }
  });
  const path = cameraPath(doc.shot, { fps: 24, orient: orientQuat, extra: { code, set: doc.set ? { src: doc.set.src, era: doc.set.era, year: doc.set.year, name: doc.set.name } : null, hour: doc.env.hour, weather: doc.env.weather } });
  path.size = outSize($('r_res')?.value || '1080'); path.depth = { encoding: 'inverse', near: +depthMat.uniforms.near.value.toFixed(2), far: +depthMat.uniforms.far.value.toFixed(1), note: '近白遠黑（1/d 正規化），與 MiDaS／ControlNet depth 相同方向' };
  path.pose = { empty: true, note: '片場目前沒有可擺姿勢的人物骨架，pose.png 為全黑；之後角色系統接上會輸出 OpenPose 骨架' };
  files.push({ name: `${code}/set/camera-path.json`, data: enc.encode(JSON.stringify(path, null, 1)) });
  if (wasPlaying) play();
  return { code, files, path };
}
async function exportShotPackage() {
  if (!allow('package')) return;
  const { code, files, path } = await buildSetFiles();
  download(new Blob([zipStore(files)], { type: 'application/zip' }), `${code}-set.zip`);
  window.lastShotPackage = { code, files: files.map(f => [f.name, f.data.length]), frames: path.frames.length };
  toast(`鏡頭包素材已下載：${code}/set/（首幀、深度、姿勢、運鏡路徑 ${path.frames.length} 格）`, 4200);
}
/**
 * 片場直連：把這一鏡的片場檔用 postMessage 傳回開這個分頁的劇本（只傳給網址 reply_to 指定、且在名單內的網站）。
 * 劇本 4 秒內沒回確認（分頁關了、重新整理過、或不是從劇本開的）就改成下載 zip。
 */
async function sendToScript() {
  if (!allow('package')) return;
  const target = reply; if (!target) return;
  const { code, files, path } = await buildSetFiles(pkgCode());
  const zip = new Blob([zipStore(files)], { type: 'application/zip' });
  const fallback = why => { download(zip, `${code}-set.zip`); toast(`${why}，已改成下載 ${code}-set.zip，請到劇本「匯入片場檔」`, 6000); };
  const opener = window.opener;
  if (!opener || opener.closed) return fallback('找不到開這個片場的劇本分頁');
  const ok = await new Promise(res => {
    const done = v => { clearTimeout(timer); window.removeEventListener('message', on); res(v); };
    const on = e => { if (e.origin === target.origin && isAck(e.data, target)) done(e.data); };
    const timer = setTimeout(() => done(null), 4000);
    window.addEventListener('message', on);
    try { opener.postMessage(replyMessage(target, { code, zip, frames: path.frames.length }), target.origin); } catch { done(null); }
  });
  if (!ok) return fallback('劇本沒有回應');
  if (ok.ok === false) return fallback(ok.msg || '劇本沒收下');
  window.lastReply = { code, at: Date.now(), msg: ok.msg || '' };
  toast(`已傳回劇本：${ok.msg || code}。可以回劇本分頁看，或繼續調整後再傳一次`, 6000);
}

// ── 開場 ──
let start = null;
const tplKey = params.get('template');
if (tplKey && TEMPLATES[tplKey]) start = TEMPLATES[tplKey].make();
else { try { start = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch { } }
if (!start) start = TEMPLATES.showa.make();
load(start); frameScene(); resize(); renderLibrary();
// ?set=place%3Dtainan&era=1936&theme=&cam=px,py,pz,tx,ty,tz&mm=35：從 3D 景點的「帶進片場」整個搬進來
{
  const src = params.get('set');
  if (src && /^place=[\w-]+(&id=[\w%.-]+)?$/.test(src)) {
    const cam = (params.get('cam') || '').split(',').map(Number), mm = +params.get('mm');
    const set = { src, name: params.get('name') || src.replace(/^place=/, ''), era: params.get('era') || null, year: params.get('year') || '', theme: params.get('theme') || '' };
    const t = params.get('t'), w = params.get('w');
    // 網址沒帶景點名稱：從景點清單補（片名、AI 提示詞才會寫「臺南驛」而不是代號）
    const named = params.get('name') ? Promise.resolve() : (placesP ||= listPlaces('./')).then(l => { const hit = [...l.history, ...l.modern].find(x => x.src === src); if (hit) set.name = hit.name; }).catch(() => {});
    named.then(() => useSet(set, { fresh: true, adopt: true })).then(() => {
      const view = {};
      if (cam.length === 6 && cam.every(Number.isFinite)) view.cam = { pos: cam.slice(0, 3), target: cam.slice(3), fov: mm ? 2 * deg(Math.atan(12 / mm)) : 40 };
      if (t != null && Number.isFinite(+t)) view.hour = +t;
      if (w) view.weather = w;
      adoptSetView(view); env.apply(doc.env); commit({ rebuild: false }); renderAllPanels();
      // 劇本工具「在片場開這一鏡」：鏡號、運鏡、畫幅、秒數（shot-package.js studioParams）
      const sp = studioParams(params);
      if (sp.code || sp.move || sp.aspect || sp.sec) { applyScriptShot({ ...sp, name: sp.code }); commit({ rebuild: false }); renderAllPanels(); renderStrip(); renderEditBar(); playT = 0; if (doc.shot.keys.length) previewAt(0); }
    });
    window.history.replaceState(null, '', location.pathname);
  }
}
// ?asset=id&params={…}：從建物檢視器「帶進片場」，連同年代樣式等參數
const want = params.get('asset'); if (want && assetById[want]) { let raw = {}; try { raw = JSON.parse(params.get('params') || '{}') || {}; } catch { } addItem(want, [editCtl.target.x, editCtl.target.z], 0, raw); showTab('obj'); }
if (params.get('view') === 'shot') setMode('shot');
// ?persona=人物id：從臺灣年代衣櫥「在片場用」過來，打開輸出分頁的角色配方
if (params.get('persona')) { presetPersona(params.get('persona')); showTab('out'); }
// #s=…：別人分享的搭景
if (location.hash.startsWith('#s=')) decodeShare(location.hash.slice(3)).then(async d => {
  load(d, watching ? '' : '已開啟分享的片場：' + (d.title || '')); frameScene();
  if (watching) { setMode('shot'); await filmSeek(0); showWatch('start'); window.watchReady = true; }
}).catch(err => { console.warn(err); if (watching) showWatch('empty'); else toast('分享網址讀不出來，可能被截斷了'); });
else if (watching) showWatch('empty');
if (reply) {
  $('shareScene')?.insertAdjacentHTML('beforebegin', `<button id="replyHead" class="primary" title="把這一鏡的首幀、深度圖、運鏡路徑直接送回劇本">↩ 傳回劇本</button>`);
  $('replyHead')?.addEventListener('click', sendToScript);
  toast(`從劇本開啟：${reply.code || '這一鏡'}。調好鏡頭後按上方「↩ 傳回劇本」`, 6000);
}
loop();
window.studio = { setVariant, exportCover, get variant() { return { key: variant.key, preview: !!variant.saved }; },  get doc() { return doc; }, bounds: id => { const b = built.get(id); if (!b) return null; const x = new T.Box3().setFromObject(b.holder); return { min: x.min.toArray().map(v => +v.toFixed(2)), max: x.max.toArray().map(v => +v.toFixed(2)) }; }, load, setMode, play, previewAt, addItem, say: runCommand, select, getSoundtrack, exportShotPackage, sendToScript, get reply() { return reply; }, importScriptShots, openSoundPanel, filmSeek, setFilm, get film() { return film; }, timeline: () => timeline(doc), switchShot, addShot, deleteShot, moveShot, playAll, scene, renderer, assets: ASSETS, get playT() { return playT; }, set playT(v) { playT = v; previewAt(v); } };
