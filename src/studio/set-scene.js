import { matchEra } from './shot-package.js';
// 片場「場景底景」：把網站上任一個 3D 景點（某年代、含節日換裝）整個搬進片場當拍攝場地。
//   1. 用隱藏的同源 iframe 開那個景點的頁面（?place=…），等場景 API 就緒（scene-panel.js 掛上 window.twBakeSet）
//   2. 切到指定年代、節日換裝 → 把目前看得到的模型烘成 GLB（src/shared/set-bake.js）
//   3. GLB 存進這個瀏覽器的 IndexedDB，下次開同一個底景不必再烘；場景檔只記「哪個景點、哪個年代」
// 不需要任何伺服器或付費服務，全在使用者的瀏覽器裡完成。
import { BAKE_VERSION } from '../shared/set-bake.js';

/** 底景的身分：src 是景點頁的查詢字串（place=tainan、place=osm&id=…） */
export const setKey = s => [s.src, s.era ?? '', s.theme || '', 'v' + BAKE_VERSION].join('|');

// 不能當底景的景點：全臺立體地景（圖磚串流、範圍太大）、圓山（引擎沒有可匯出的根節點）
const SKIP = /place=(tw|yuanshan)\b/;

/** 可選的景點清單：3D 今昔景點（scene-registry live）＋ 101 處現代街景 */
export async function listPlaces(base = './') {
  const out = { history: [], modern: [] };
  try {
    const reg = await (await fetch(base + 'data/scene-registry.json')).json();
    for (const s of reg.scenes || reg) {
      if (s.status !== 'live' || !s.entry || SKIP.test(s.entry)) continue;
      const src = s.entry.replace(/^\.\/\?/, '');
      out.history.push({ src, name: s.name, city: s.city || '', note: s.summary || s.note || '', thumb: s.thumb || '' });
    }
  } catch (e) { console.warn('scene-registry', e); }
  try {
    const p = await (await fetch(base + 'data/places-101.json')).json();
    for (const s of p.places || []) out.modern.push({ src: 'place=osm&id=' + encodeURIComponent(s.id), name: s.name, city: s.city || '', note: s.kind || '' });
  } catch (e) { console.warn('places-101', e); }
  return out;
}

// ── IndexedDB 快取（最多留 8 份，最舊的先丟） ──
const DB = 'twtimes-sets', STORE = 'sets', KEEP = 8;
function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
const tx = (db, mode, fn) => new Promise((res, rej) => { const t = db.transaction(STORE, mode), s = t.objectStore(STORE); const out = fn(s); t.oncomplete = () => res(out?.result ?? out); t.onerror = () => rej(t.error); });
export async function cacheGet(key) {
  try { const db = await open(); const v = await tx(db, 'readonly', s => s.get(key)); db.close(); return v || null; } catch { return null; }
}
export async function cachePut(key, value) {
  try {
    const db = await open();
    const all = await tx(db, 'readonly', s => s.getAllKeys());
    const metas = [];
    for (const k of all) { const v = await tx(db, 'readonly', s => s.get(k)); metas.push([k, v?.at || 0]); }
    metas.sort((a, b) => a[1] - b[1]);
    await tx(db, 'readwrite', s => { while (metas.length >= KEEP) s.delete(metas.shift()[0]); s.put({ ...value, at: Date.now() }, key); });
    db.close();
  } catch (e) { console.warn('底景快取', e); }
}

// ── 隱藏 iframe：開景點頁、等就緒 ──
export function openSceneFrame(src, { base = './', theme = '', onStatus = () => { }, timeout = 120000 } = {}) {
  const f = document.createElement('iframe');
  const q = new URLSearchParams(src); q.set('embed', 'set'); if (theme) q.set('theme', theme); else q.set('theme', 'off');
  f.src = base + '?' + q.toString();
  f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1; f.title = '底景烘焙';
  // 要有實際大小，WebGL 才會建立；放在畫面外
  Object.assign(f.style, { position: 'fixed', left: '-2000px', top: '0', width: '960px', height: '600px', border: '0', opacity: '0', pointerEvents: 'none' });
  document.body.append(f);
  const ready = new Promise((res, rej) => {
    const t0 = performance.now();
    const poll = () => {
      let w = null; try { w = f.contentWindow; } catch { }
      if (w?.twBakeSet && w.twScene) return res({ win: w, api: w.twScene });
      if (performance.now() - t0 > timeout) return rej(new Error('景點載入逾時'));
      setTimeout(poll, 250);
    };
    f.onload = () => onStatus('景點頁已開啟，等模型載入…'); poll();
  });
  return { frame: f, ready, close() { try { f.contentWindow?.twScene?.renderer?.dispose?.(); } catch { } f.src = 'about:blank'; f.remove(); } };
}

const wait = ms => new Promise(r => setTimeout(r, ms));

/** 景點的年代清單（[{ index, id, year, name, goto }]；goto 是在別的引擎的年代，不能當底景） */
export function erasOf(api) {
  return (api.eras || []).map((e, i) => ({ index: i, id: String(e.id ?? i), year: String(e.year ?? ''), name: e.name || '', goto: !!e.goto }));
}

/** 在已開好的 iframe 裡切到年代 eraId、套上節日 theme，烘出 GLB */
export async function bakeIn({ win, api }, { era = null, year = '', theme = '' } = {}, onStatus = () => { }) {
  const list = erasOf(api);
  // 劇本工具只知道年份（era=1936）：對不上年代 id 時用年份找最接近的年代（shot-package.js matchEra）
  const id = era == null ? null : matchEra(list, era, year);
  const target = id == null ? null : list.find(e => e.id === String(id) && !e.goto);
  if (target && api.state?.era !== target.index) {
    onStatus(`切換到 ${target.year} ${target.name}…`);
    api.setEra(target.index);
    await wait(300); api.grow?.finish?.(); win.eraGrow?.finish?.(); await wait(700);
  }
  if (win.twThemes && (win.twThemes.current || '') !== (theme || '')) {
    win.twThemes.set(theme || null); await wait(900);
  } else if (theme) await wait(900);   // 主題層在場景就緒後 0.6 秒才掛上
  onStatus('打包模型中（第一次約 5–20 秒）…');
  const { glb, meta } = await win.twBakeSet();
  // iframe 裡建立的 ArrayBuffer 屬於另一個視窗，GLTFLoader 的 instanceof 判斷會失敗；複製一份到這個視窗，meta 也轉成一般資料
  return { glb: new Uint8Array(glb).slice().buffer, meta: JSON.parse(JSON.stringify(meta)) };
}
