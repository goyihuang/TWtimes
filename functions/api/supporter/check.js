// POST /api/supporter/check { token } → { ok, exp }：網頁每隔幾天確認一次通行證還有效（換金鑰就全部失效）
import { verifyPass } from '../../_lib/pass.js';
import { json, preflight, readJSON } from '../../_lib/http.js';

export const onRequestOptions = preflight;
export async function onRequestPost({ request, env }) {
  if (!env.TOKEN_SECRET) return json(request, { error: 'setup' }, 503);
  const p = await verifyPass(env.TOKEN_SECRET, (await readJSON(request)).token);
  return p ? json(request, { ok: true, exp: p.exp, via: p.via }) : json(request, { ok: false }, 401);
}
