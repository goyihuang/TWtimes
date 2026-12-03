// 片場 ↔ 劇本工具（twscript）的「鏡頭包」對接（純函式，可在 Node 測試）。
// 格式見 project files future/鏡頭包格式-shot-package.md（twscript 第 4a 期）：
//   劇本 → 片場：studio.html?set=…&era=<年份>&year=…&t=&w=&mm=&move=&aspect=&sec=&shot=<鏡號>&view=shot，或直接開 shot.json
//   片場 → 劇本：<鏡號>/set/first-frame.png、depth.png、pose.png、camera-path.json（打包成 .zip）
import { MOVES, DRONES, ASPECTS, sampleShot, focalToVFov, aspectOf } from './shot.js';
import { clipRange } from './edit.js';
import { WEATHERS } from './doc.js';

const yearOf = v => +String(v ?? '').match(/\d{4}/)?.[0] || null;

/**
 * 景點年代比對：先找 id 完全相同；劇本只知道年份，對不上就用年份找「不晚於該年的最後一個年代」，
 * 都比它晚就取最接近的。list：[{ id, year, goto? }]。回傳年代 id 或 null。
 */
export function matchEra(list, era, year) {
  const L = (list || []).filter(e => e && !e.goto && e.id != null);
  if (era != null && L.some(e => String(e.id) === String(era))) return String(era);
  const y = yearOf(year) ?? yearOf(era); if (!y || !L.length) return era == null ? null : String(era);
  const withY = L.map(e => ({ id: String(e.id), y: yearOf(e.year) })).filter(e => e.y);
  if (!withY.length) return String(era ?? '');
  const before = withY.filter(e => e.y <= y).sort((a, b) => b.y - a.y)[0];
  return (before || withY.sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0]).id;
}

/** 網址參數 → 鏡頭設定（劇本「在片場開這一鏡」） */
export function studioParams(q) {
  const get = k => q.get(k), n = (k, a, b) => { const v = Number(get(k)); return get(k) != null && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : null; };
  const move = get('move');
  return {
    code: (get('shot') || '').slice(0, 30),
    move: MOVES[move] || DRONES[move] ? move : null,
    aspect: ASPECTS[get('aspect')] ? get('aspect') : null,
    sec: n('sec', 1, 120), focal: n('mm', 8, 600), hour: n('t', 0, 24),
    weather: WEATHERS[get('w')] ? get('w') : null,
  };
}

/** shot.json（format twscript-shot）→ 片場鏡頭資料；不是鏡頭包回傳 null */
export function fromShotJSON(pkg) {
  if (!pkg || pkg.format !== 'twscript-shot') return null;
  const sh = pkg.shot || {}, st = pkg.studio || {}, cam = pkg.camera || {}, parts = pkg.prompt?.parts || {};
  const code = String(sh.code || '').slice(0, 20), title = String(sh.title || '').slice(0, 30);
  const loc = (pkg.locations || []).find(l => l?.set) || {};
  const src = typeof st.src === 'string' && /^place=[\w-]+(&id=[\w%.-]+)?$/.test(st.src) ? st.src : typeof loc.set === 'string' && /^place=[\w-]+$/.test(loc.set) ? loc.set : null;
  const note = [title && code ? title : '', parts.action || pkg.scene?.summary || '', cam.text ? '運鏡：' + cam.text : ''].filter(Boolean).join('｜').slice(0, 200);
  return {
    code, name: (code ? (title ? `${code} ${title}` : code) : title || '劇本鏡頭').slice(0, 30), note,
    set: src ? { src, name: loc.name || '', year: String(st.year || pkg.era?.year || ''), era: String(st.year || pkg.era?.year || '') || null } : null,
    move: MOVES[cam.move] || DRONES[cam.move] ? cam.move : null, focal: Number.isFinite(+cam.lens) && +cam.lens > 0 ? +cam.lens : null,
    aspect: ASPECTS[sh.aspect] ? sh.aspect : null, sec: Number.isFinite(+sh.seconds) && +sh.seconds > 0 ? Math.min(120, +sh.seconds) : null,
    hour: Number.isFinite(+st.hour) ? Math.min(24, Math.max(0, +st.hour)) : null, weather: WEATHERS[st.weather] ? st.weather : null,
    characters: (pkg.characters || []).map(c => ({ id: c.id, name: c.name, outfit: c.outfit || '', look: c.lockedDescription || '' })).slice(0, 12),
  };
}

/**
 * 運鏡路徑 camera-path.json：這一鏡裁好的片段（入點到出點），每格 pos／target／quat 由呼叫端補；這裡給時間、焦距、視角。
 * extra：{ set, hour, weather, code }。座標與片場 GLB 一致（公尺，+Y 上、+X 東、+Z 南）。
 */
export function cameraPath(shot, { fps = 24, extra = {}, orient = null } = {}) {
  const [a, b] = clipRange(shot), A = aspectOf(shot.aspect), frames = [];
  const K = shot.keys?.length >= 2 ? shot.keys : null, n = K ? Math.max(1, Math.round((b - a) * fps)) : 0;
  for (let f = 0; f <= n; f++) {
    const t = a + f / fps, s = K ? sampleShot(K, Math.min(b, t), shot.ease) : { ...shot.cam };
    const fr = { frame: f, t: +(f / fps).toFixed(4), pos: s.pos.map(v => +v.toFixed(4)), target: s.target.map(v => +v.toFixed(4)), focal: +(+s.focal).toFixed(2), vfov: +focalToVFov(s.focal, A).toFixed(4), roll: +(+s.roll || 0).toFixed(2) };
    if (orient) fr.quat = orient(s).map(v => +v.toFixed(6));
    frames.push(fr);
  }
  return { format: 'twtimes-camera-path', version: 1, shot: extra.code || shot.name, fps, seconds: +((b - a)).toFixed(3), aspect: shot.aspect, sensorWidthMm: 36, units: 'm', axes: '+Y 上、+X 東、+Z 南', ...(extra.set ? { set: extra.set } : {}), hour: extra.hour, weather: extra.weather, frames };
}

// ── 最簡單的 zip（不壓縮，store），給「匯出鏡頭包」打包 PNG 與 JSON ──
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
/** files：[{ name, data: Uint8Array }] → zip 的 Uint8Array（檔名 UTF-8） */
export function zipStore(files) {
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name), data = f.data, crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    parts.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((n, p) => n + p.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cdSize, true); e.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((n, p) => n + p.length, 0)); let p = 0;
  for (const a of all) { out.set(a, p); p += a.length; }
  return out;
}
