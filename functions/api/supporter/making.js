// POST /api/supporter/making：專題製作花絮（只給支持者看）。內容放在 Cloudflare KV（SUPPORTERS），不進網站原始碼。
//   讀：{ token, topic }            → { topic, title, intro, entries:[{ date, title, text, imgs:[n…] }] }
//       { token, topic, img: n }    → { data: 'data:image/jpeg;base64,…' }
//   寫（站長）：{ admin 或 adminToken, topic, pack }  pack＝tools/making/pack.mjs 產生的花絮包 { title, intro, entries, images:[dataURL…] }
//       admin 要等於 SUPPORTER_CODE（站長碼）。每張圖存一個鍵 making:<topic>:img:<n>，文字存 making:<topic>。
import { verifyPass, isAdmin } from '../../_lib/pass.js';
import { json, preflight, limited } from '../../_lib/http.js';

export const TOPIC = /^[a-z0-9-]{1,40}$/;
const MAX_BODY = 20 * 1024 * 1024, MAX_IMG = 3 * 1024 * 1024;
async function body(request) { try { const t = await request.text(); return t.length > MAX_BODY ? {} : JSON.parse(t); } catch { return {}; } }
/** 檢查花絮包格式；回 { ok, msg, doc, images } */
export function checkPack(pack) {
  if (!pack || typeof pack !== 'object') return { ok: false, msg: '花絮包格式不對' };
  const images = Array.isArray(pack.images) ? pack.images : [];
  if (images.some(s => typeof s !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(s) || s.length > MAX_IMG)) return { ok: false, msg: '圖片要是 3 MB 以下的 JPEG／PNG／WebP' };
  const entries = (Array.isArray(pack.entries) ? pack.entries : []).slice(0, 200).map(e => ({
    date: String(e.date || '').slice(0, 20), title: String(e.title || '').slice(0, 80), text: String(e.text || '').slice(0, 4000),
    imgs: (Array.isArray(e.imgs) ? e.imgs : []).filter(n => Number.isInteger(n) && n >= 0 && n < images.length).slice(0, 12),
  }));
  if (!entries.length) return { ok: false, msg: '花絮包沒有內容' };
  return { ok: true, doc: { title: String(pack.title || '製作花絮').slice(0, 80), intro: String(pack.intro || '').slice(0, 2000), entries, count: images.length }, images };
}
export const onRequestOptions = preflight;
export async function onRequestPost({ request, env }) {
  if (!env.TOKEN_SECRET || !env.SUPPORTERS) return json(request, { error: 'setup', msg: '後台還沒設定' }, 503);
  const q = await body(request), topic = String(q.topic || '');
  if (!TOPIC.test(topic)) return json(request, { error: 'topic' }, 400);
  if (q.admin !== undefined || q.adminToken !== undefined) {
    if (!q.adminToken && limited(request, 10)) return json(request, { error: 'rate', msg: '試太多次了，請 10 分鐘後再試' }, 429);
    if (!await isAdmin(env, q)) return json(request, { error: 'admin', msg: '站長碼不對' }, 401);
    const c = checkPack(q.pack); if (!c.ok) return json(request, { error: 'pack', msg: c.msg }, 400);
    for (let i = 0; i < c.images.length; i++) await env.SUPPORTERS.put(`making:${topic}:img:${i}`, c.images[i]);
    await env.SUPPORTERS.put('making:' + topic, JSON.stringify(c.doc));
    return json(request, { ok: true, entries: c.doc.entries.length, images: c.images.length });
  }
  if (!await verifyPass(env.TOKEN_SECRET, q.token)) return json(request, { error: 'pass' }, 401);
  if (q.img !== undefined) {
    const n = Number(q.img); if (!Number.isInteger(n) || n < 0 || n > 999) return json(request, { error: 'img' }, 400);
    const data = await env.SUPPORTERS.get(`making:${topic}:img:${n}`);
    return data ? json(request, { data }) : json(request, { error: 'none' }, 404);
  }
  const doc = await env.SUPPORTERS.get('making:' + topic, 'json');
  return doc ? json(request, { topic, ...doc }) : json(request, { error: 'none', msg: '這個專題的花絮還沒上架' }, 404);
}
