// POST /api/supporter/story：訂閱者限定「故事地圖」（依時間拉出的事件地圖）。內容放在 Cloudflare KV（SUPPORTERS 的 story:<專題>），不進網站原始碼。
//   讀：{ token, topic }                       → 地圖資料 { title, intro, updated, lines, chapters, places, events, sources }
//   寫（站長）：{ adminToken 或 admin, topic, story }  story＝私人資料夾產生的上傳包；同一專題再上傳會整份換掉（持續更新）
//   不帶 token 的讀取只回 { title, updated, count }，給頁面顯示「目前收錄幾則」當預告。
import { verifyPass, isAdmin } from '../../_lib/pass.js';
import { json, preflight, limited } from '../../_lib/http.js';
import { TOPIC } from './making.js';

const MAX_BODY = 6 * 1024 * 1024;
async function body(request) { try { const t = await request.text(); return t.length > MAX_BODY ? {} : JSON.parse(t); } catch { return {}; } }
const S = (v, n) => String(v ?? '').slice(0, n);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** 檢查並整理上傳包；回 { ok, msg, doc } */
export function checkStory(s) {
  if (!s || typeof s !== 'object' || !Array.isArray(s.events)) return { ok: false, msg: '地圖資料格式不對' };
  const places = {};
  for (const [k, p] of Object.entries(s.places || {}).slice(0, 500)) {
    const ll = Array.isArray(p?.ll) && p.ll.length === 2 && p.ll.every(Number.isFinite) && Math.abs(p.ll[0]) <= 90 && Math.abs(p.ll[1]) <= 180 ? p.ll : null;
    const s3 = p?.scene3d && /^\.\/(studio\.html)?\?[\w=&%,.\-]+$/.test(p.scene3d.url || '') ? { url: p.scene3d.url, label: S(p.scene3d.label, 40), studio: /^\.\/studio\.html\?[\w=&%,.\-]+$/.test(p.scene3d.studio || '') ? p.scene3d.studio : null } : null;
    places[S(k, 40)] = { name: S(p?.name, 60), now: S(p?.now, 80), ll, conf: S(p?.conf, 1), scene3d: s3 };
  }
  const events = s.events.slice(0, 2000).filter(e => DATE.test(e?.date) && places[e.place]).map(e => ({
    id: S(e.id, 20), date: e.date, time: S(e.time, 10), chapter: Number.isInteger(e.chapter) ? e.chapter : 0, place: e.place, line: S(e.line, 10),
    summary: S(e.summary, 600), detail: S(e.detail, 2400), branch: S(e.branch, 20), persons: (Array.isArray(e.persons) ? e.persons : []).slice(0, 20).map(p => S(p, 20)), conf: S(e.conf, 1), src: S(e.src, 120),
  }));
  if (!events.length) return { ok: false, msg: '沒有可用的事件（日期要 YYYY-MM-DD、地點要在 places 裡）' };
  const chapters = (Array.isArray(s.chapters) ? s.chapters : []).slice(0, 30).map(c => ({ id: Number(c.id) || 0, title: S(c.title, 40), range: S(c.range, 40) }));
  const lines = Object.fromEntries(Object.entries(s.lines || {}).slice(0, 8).map(([k, v]) => [S(k, 10), S(v, 30)]));
  const img = (v) => typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(v) && v.length < 400e3 ? v : null;
  const persons = {};
  for (const [n, p] of Object.entries(s.persons || {}).slice(0, 400)) persons[S(n, 20)] = { side: S(p?.side, 10), role: S(p?.role, 120), acts: S(p?.acts, 1200), fate: S(p?.fate, 600), conf: S(p?.conf, 1), look: img(p?.look) };
  const sides = Object.fromEntries(Object.entries(s.sides || {}).slice(0, 8).map(([k, v]) => [S(k, 10), S(v, 60)]));
  const f = s.film && typeof s.film === 'object' ? s.film : null;
  const film = f && DATE.test(f.openAt) ? { openAt: f.openAt, title: S(f.title, 60),
    characters: (Array.isArray(f.characters) ? f.characters : []).slice(0, 40).map(c => ({ name: S(c.name, 20), role: S(c.role, 120), look: img(c.look) })),
    scenes: Object.fromEntries(Object.entries(f.scenes || {}).slice(0, 2000).map(([k, v]) => [S(k, 20), (Array.isArray(v) ? v : []).slice(0, 10).map(x => S(x, 40))])) } : null;
  return { ok: true, doc: { persons, sides, film, title: S(s.title || '故事地圖', 80), intro: S(s.intro, 2000), updated: S(s.updated, 10), lines, chapters, places, events, sources: (Array.isArray(s.sources) ? s.sources : []).slice(0, 30).map(x => S(x, 200)) } };
}
const todayTW = (now = Date.now()) => new Date(now + 8 * 3600e3).toISOString().slice(0, 10);
/** 電影改編路線：上映日（openAt，臺灣日期）前只有站長看得到；其他人只知道「幾月幾日開放」 */
export function filmGate(doc, pass, today) {
  if (!doc.film) return doc;
  if (pass?.via === 'admin' || today >= doc.film.openAt) return doc;
  return { ...doc, film: { openAt: doc.film.openAt, title: doc.film.title, locked: true } };
}
export const onRequestOptions = preflight;
export async function onRequestPost({ request, env }) {
  if (!env.TOKEN_SECRET || !env.SUPPORTERS) return json(request, { error: 'setup', msg: '後台還沒設定' }, 503);
  const q = await body(request), topic = String(q.topic || '');
  if (!TOPIC.test(topic)) return json(request, { error: 'topic' }, 400);
  if (q.story !== undefined) {
    if (!q.adminToken && limited(request, 10)) return json(request, { error: 'rate', msg: '試太多次了，請 10 分鐘後再試' }, 429);
    if (!await isAdmin(env, q)) return json(request, { error: 'admin', msg: '站長碼不對' }, 401);
    const c = checkStory(q.story); if (!c.ok) return json(request, { error: 'story', msg: c.msg }, 400);
    await env.SUPPORTERS.put('story:' + topic, JSON.stringify(c.doc));
    return json(request, { ok: true, events: c.doc.events.length, places: Object.keys(c.doc.places).length });
  }
  const doc = await env.SUPPORTERS.get('story:' + topic, 'json');
  if (!doc) return json(request, { error: 'none', msg: '這張地圖還沒上架' }, 404);
  const pass = await verifyPass(env.TOKEN_SECRET, q.token);
  if (!pass) return json(request, { error: 'pass', title: doc.title, updated: doc.updated, count: doc.events.length }, 401);
  return json(request, { topic, ...filmGate(doc, pass, todayTW()) });
}
