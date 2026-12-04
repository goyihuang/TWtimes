// 片場場景檔（純資料，可在 Node 測試）。格式：
// { format:'twtimes-studio', version:1, title, env:{…}, items:[{ id, asset, at:[x,z], y, yaw(度), scale, params:{} }], shot:{ aspect, focal, fstop, focus, ease, lapseTo（鏡頭結束時的時刻，縮時用）, keys:[…], cam:{pos,target,focal,roll} } }
// 座標：公尺，+Y 朝上；at 是物件底面中心的 [x, z]。
// v2（多鏡頭分鏡表）：shots:[{ id, name, note, look:{hour,weather,fog,lut,lutAmt,era}, …同 shot 欄位 }]、active（目前在拍第幾鏡）。
//   記憶體裡 doc.shot 永遠指向 doc.shots[doc.active]（同一個物件），舊程式照用 doc.shot；存檔與分享網址只寫 shots。
//   v1 檔（只有 shot）讀入時自動變成只有一鏡的 shots。
// 剪輯（edit.js）：每鏡 in／out（裁頭尾）、trans（進場轉場 { kind, dur }）；全片字幕 subs:[{ id, t0, t1, text, style }]。
// 片頭片尾卡、浮水印、副版設定（reel.js）：brand:{ title, sub, titleSec, end, endSub, endSec, mark, safe, reframe, coverT }。
// set（選填）：場景底景，整個 3D 景點（某年代）當拍攝場地，見 normalizeSet 與 set-scene.js。
import { normalizeTrans, normalizeSubs } from './edit.js';
import { normalizeAudio, AUDIO_DEFAULT } from './audio.js';
import { normalizeBrand } from './reel.js';
export const FORMAT = 'twtimes-studio', VERSION = 2;
export const WEATHERS = { clear: '晴', cloudy: '陰', rain: '雨', fog: '霧', dust: '揚塵' };
export const ENV_DEFAULT = { hour: 15.5, weather: 'clear', fog: 0, lut: 'none', lutAmt: 1, grain: 0.15, vignette: 0.3, ground: 'dirt', groundSize: 240, lights: true, autoStreet: true };
export const SHOT_DEFAULT = { aspect: '16:9', focal: 35, fstop: 0, focus: 0, ease: 'smooth', lapseTo: null, keys: [], cam: { pos: [0, 1.6, 30], target: [0, 4, 0], focal: 35, roll: 0 } };

const num = (v, d, a = -Infinity, b = Infinity) => { const n = Number(v); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };
const vec = (v, d) => Array.isArray(v) && v.length === d.length && v.every(Number.isFinite) ? v.map(Number) : [...d];
let seq = 0;
export const newId = () => 'i' + Date.now().toString(36) + (seq++).toString(36);

export const MAX_SHOTS = 40;
/** 每鏡自己的「畫面氣氛」：切換鏡頭時換進 doc.env（era 是場景底景的年代） */
export const LOOK_KEYS = ['hour', 'weather', 'fog', 'lut', 'lutAmt'];
export const lookOf = (env, set) => { const l = {}; for (const k of LOOK_KEYS) l[k] = env[k]; if (set?.era != null) l.era = set.era; return l; };
export const newShot = (base = SHOT_DEFAULT, n = 1) => ({ in: 0, out: null, trans: null, ...structuredClone(base), id: 's' + newId().slice(1), name: `鏡頭 ${n}`, note: '', look: null });

export function emptyDoc(title = '未命名片場') {
  const shot = newShot(SHOT_DEFAULT, 1);
  return { format: FORMAT, version: VERSION, title, env: { ...ENV_DEFAULT }, items: [], shots: [shot], active: 0, shot, subs: [], audio: { ...AUDIO_DEFAULT }, brand: normalizeBrand(), set: null };
}

/** 讓 doc.shot 與 doc.shots[doc.active] 指向同一個物件（復原、指令搭景、範本換掉 shot 之後呼叫） */
export function bindDoc(d) {
  if (!Array.isArray(d.shots) || !d.shots.length) d.shots = [d.shot || newShot()];
  d.active = Math.min(d.shots.length - 1, Math.max(0, Math.round(+d.active || 0)));
  if (d.shot && typeof d.shot === 'object') d.shots[d.active] = d.shot; else d.shot = d.shots[d.active];
  return d;
}

/** 讀入（來自 localStorage、檔案或模板）並補齊欄位；knownAsset(id) 回傳 false 的物件會被丟掉並記在 dropped */
export function normalize(raw, knownAsset = () => true) {
  const d = emptyDoc(), dropped = [];
  if (!raw || typeof raw !== 'object') return { doc: d, dropped };
  d.title = typeof raw.title === 'string' && raw.title.trim() ? raw.title.slice(0, 60) : d.title;
  const e = raw.env || {};
  d.env = { ...ENV_DEFAULT, hour: num(e.hour, ENV_DEFAULT.hour, 0, 24), weather: WEATHERS[e.weather] ? e.weather : 'clear', fog: num(e.fog, 0, 0, 1), lut: typeof e.lut === 'string' ? e.lut : 'none', lutAmt: num(e.lutAmt, 1, 0, 1), grain: num(e.grain, ENV_DEFAULT.grain, 0, 1), vignette: num(e.vignette, ENV_DEFAULT.vignette, 0, 1), ground: typeof e.ground === 'string' ? e.ground : 'dirt', groundSize: num(e.groundSize, 240, 40, 2000), lights: e.lights !== false, autoStreet: e.autoStreet !== false };
  for (const it of Array.isArray(raw.items) ? raw.items : []) {
    if (!it || typeof it.asset !== 'string' || !knownAsset(it.asset)) { dropped.push(it?.asset); continue; }
    d.items.push({ id: typeof it.id === 'string' ? it.id : newId(), asset: it.asset, name: typeof it.name === 'string' ? it.name.slice(0, 40) : undefined, at: vec(it.at, [0, 0]), y: num(it.y, 0, -50, 500), yaw: num(it.yaw, 0, -360, 360), scale: num(it.scale, 1, 0.05, 20), params: it.params && typeof it.params === 'object' ? { ...it.params } : {} });
  }
  // 鏡頭：v2 讀 shots（raw.shot 若有，視為目前那一鏡的最新內容）；v1 只有 shot
  const rawShots = Array.isArray(raw.shots) && raw.shots.length ? [...raw.shots].slice(0, MAX_SHOTS) : [raw.shot || {}];
  const act = Math.min(rawShots.length - 1, Math.max(0, Math.round(+raw.active || 0)));
  if (raw.shot && typeof raw.shot === 'object' && Array.isArray(raw.shots) && raw.shots.length) rawShots[act] = raw.shot;
  const ids = new Set();
  d.shots = rawShots.map((s, i) => { const n = normalizeShot(s, i + 1); if (ids.has(n.id)) n.id = 's' + newId().slice(1); ids.add(n.id); return n; });
  d.active = act; d.shot = d.shots[act];
  d.subs = normalizeSubs(raw.subs);
  d.audio = normalizeAudio(raw.audio);
  d.brand = normalizeBrand(raw.brand);
  d.set = normalizeSet(raw.set);
  return { doc: d, dropped: dropped.filter(Boolean) };
}

/** 一個鏡頭（分鏡）的欄位檢查 */
export function normalizeShot(s, n = 1) {
  s = s && typeof s === 'object' ? s : {};
  const str = (x, m) => typeof x === 'string' ? x.slice(0, m) : '';
  return { ...SHOT_DEFAULT, id: typeof s.id === 'string' && /^[\w-]{1,24}$/.test(s.id) ? s.id : 's' + newId().slice(1), name: str(s.name, 30).trim() || `鏡頭 ${n}`, note: str(s.note, 200),
    look: normalizeLook(s.look), move: typeof s.move === 'string' && /^[a-zA-Z]{2,16}$/.test(s.move) ? s.move : null,
    build: s.build === true, cast: (Array.isArray(s.cast) ? s.cast : []).filter(c => typeof c === 'string' && /^[\w-]{1,40}$/.test(c)).slice(0, 4),
    in: num(s.in, 0, 0, 3600), out: s.out == null || s.out === '' ? null : num(s.out, null, 0, 3600), trans: normalizeTrans(s.trans),
    aspect: typeof s.aspect === 'string' ? s.aspect : SHOT_DEFAULT.aspect, focal: num(s.focal, 35, 8, 600), fstop: num(s.fstop, 0, 0, 32), focus: num(s.focus, 0, 0, 2000), ease: s.ease === 'linear' ? 'linear' : 'smooth', lapseTo: s.lapseTo == null || s.lapseTo === '' ? null : num(s.lapseTo, null, 0, 24),
    keys: (Array.isArray(s.keys) ? s.keys : []).filter(k => k && Array.isArray(k.pos) && Array.isArray(k.target)).map(k => ({ t: num(k.t, 0, 0, 3600), pos: vec(k.pos, [0, 0, 0]), target: vec(k.target, [0, 0, 0]), focal: num(k.focal, 35, 8, 600), roll: num(k.roll, 0, -90, 90) })),
    cam: { pos: vec(s.cam?.pos, SHOT_DEFAULT.cam.pos), target: vec(s.cam?.target, SHOT_DEFAULT.cam.target), focal: num(s.cam?.focal, 35, 8, 600), roll: num(s.cam?.roll, 0, -90, 90) } };
}
/** 鏡頭的畫面氣氛（null＝沿用場景目前的設定） */
export function normalizeLook(l) {
  if (!l || typeof l !== 'object') return null;
  const o = {};
  if (l.hour != null) o.hour = num(l.hour, ENV_DEFAULT.hour, 0, 24);
  if (WEATHERS[l.weather]) o.weather = l.weather;
  if (l.fog != null) o.fog = num(l.fog, 0, 0, 1);
  if (typeof l.lut === 'string') o.lut = l.lut.slice(0, 24);
  if (l.lutAmt != null) o.lutAmt = num(l.lutAmt, 1, 0, 1);
  if (l.era != null && /^[\w.-]{1,24}$/.test(String(l.era))) o.era = String(l.era);
  return Object.keys(o).length ? o : null;
}

/** 整部片長度：各鏡長度加總（少於兩格的鏡頭算 0） */
export const shotSeconds = s => { const K = (s.keys || []); if (K.length < 2) return 0; let a = Infinity, b = -Infinity; for (const k of K) { a = Math.min(a, k.t); b = Math.max(b, k.t); } return Math.max(0, b); };
export const filmSeconds = d => (d.shots || []).reduce((n, s) => n + shotSeconds(s), 0);

/** 場景底景（整個 3D 景點當拍攝場地）：{ src:'place=tainan', name, era, year, eraName, theme, eras:[{id,year,name}], credits:[] }；無效回傳 null */
export function normalizeSet(v) {
  if (!v || typeof v !== 'object' || typeof v.src !== 'string' || !/^place=[\w-]+(&id=[\w%.-]+)?$/.test(v.src)) return null;
  const str = (x, n = 40) => typeof x === 'string' ? x.slice(0, n) : '';
  return {
    src: v.src, name: str(v.name) || v.src.replace('place=', ''), era: v.era == null ? null : str(String(v.era), 24), year: str(v.year, 24), eraName: str(v.eraName),
    theme: /^[\w-]{0,24}$/.test(v.theme || '') ? (v.theme || '') : '',
    eras: (Array.isArray(v.eras) ? v.eras : []).slice(0, 16).filter(e => e && e.id != null).map(e => ({ id: str(String(e.id), 24), year: str(String(e.year ?? ''), 24), name: str(e.name) })),
    credits: (Array.isArray(v.credits) ? v.credits : []).filter(c => typeof c === 'string').slice(0, 6).map(c => c.slice(0, 120)),
  };
}

/** 存檔用的純資料：去掉 doc.shot（它就是 shots[active]），版本號寫最新 */
export const plain = doc => { const { shot, ...rest } = doc; return { ...rest, format: FORMAT, version: VERSION }; };
export const serialize = doc => JSON.stringify(plain(doc), null, 1);

/** 復原／重做：存整份場景的 JSON 快照（場景檔不大，簡單可靠） */
export function history(limit = 80) {
  const past = [], future = [];
  return {
    push(doc) { const s = JSON.stringify(doc); if (past[past.length - 1] !== s) { past.push(s); if (past.length > limit) past.shift(); future.length = 0; } },
    undo(doc) { if (past.length < 2) return null; future.push(past.pop()); return JSON.parse(past[past.length - 1]); },
    redo() { if (!future.length) return null; const s = future.pop(); past.push(s); return JSON.parse(s); },
    get canUndo() { return past.length > 1; }, get canRedo() { return future.length > 0; },
  };
}

/** 吸附格點 */
export const snap = (v, step) => step > 0 ? Math.round(v / step) * step : v;

/** 沿直線排一列物件（街屋整排）：從 a 到 b，每個間隔 gap 公尺。物件正面是本地 +Z；side=1 時 yaw＝行進方向＋90°，side=-1 時－90° */
export function rowAlong(asset, a, b, { gap = 6, params = () => ({}), side = 1 } = {}) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), n = Math.max(1, Math.floor(L / gap + 1e-6));
  const yaw = Math.atan2(dx, dz) * 180 / Math.PI + (side > 0 ? 90 : -90);
  return Array.from({ length: n }, (_, i) => { const u = (i + 0.5) / n; return { id: newId(), asset, at: [a[0] + dx * u, a[1] + dz * u], y: 0, yaw, scale: 1, params: params(i) }; });
}

// ── 分享網址（#s=…）：把整份場景壓縮進網址，打開就是同一個搭景、同一個鏡頭與天氣時刻 ──
// deflate-raw（瀏覽器與 Node 18+ 內建 CompressionStream）＋ base64url。
const b64url = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64url = str => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, c => c.charCodeAt(0)); };
async function pipe(bytes, stream) { const out = new Response(new Blob([bytes]).stream().pipeThrough(stream)); return new Uint8Array(await out.arrayBuffer()); }
/** 場景 → 網址片段字串（不含 #s=） */
export async function encodeShare(doc) {
  return b64url(await pipe(new TextEncoder().encode(JSON.stringify(plain(doc))), new CompressionStream('deflate-raw')));
}
/** 網址片段 → 場景物件（之後一樣要經過 normalize 檢查） */
export async function decodeShare(str) {
  return JSON.parse(new TextDecoder().decode(await pipe(unb64url(str), new DecompressionStream('deflate-raw'))));
}
