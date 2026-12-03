// POST /api/supporter/packs { token } → { packs:[{ name, note, url }] }
//   素材包的下載連結放在 Cloudflare 後台變數 SUPPORTER_PACKS（JSON 陣列），不寫進網站原始碼。
import { verifyPass } from '../../_lib/pass.js';
import { json, preflight, readJSON } from '../../_lib/http.js';

export function parsePacks(raw) {
  try { const a = JSON.parse(raw || '[]'); return Array.isArray(a) ? a.filter(p => p && /^https:\/\//.test(p.url)).map(p => ({ name: String(p.name || '素材包').slice(0, 60), note: String(p.note || '').slice(0, 200), url: p.url })) : []; } catch { return []; }
}
export const onRequestOptions = preflight;
export async function onRequestPost({ request, env }) {
  if (!env.TOKEN_SECRET) return json(request, { error: 'setup' }, 503);
  if (!await verifyPass(env.TOKEN_SECRET, (await readJSON(request)).token)) return json(request, { error: 'pass' }, 401);
  return json(request, { packs: parsePacks(env.SUPPORTER_PACKS) });
}
