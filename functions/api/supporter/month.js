// POST /api/supporter/month  { admin } → 本月與下個月的支持者通行碼（站長用，/code.html）
//   admin 要等於 Cloudflare 的 SUPPORTER_CODE（站長碼）；通行碼由 TOKEN_SECRET＋月份算出，每月自動換
import { codeMatches, monthCode, monthOf, monthLabel } from '../../_lib/pass.js';
import { json, preflight, readJSON, limited } from '../../_lib/http.js';

export const onRequestOptions = preflight;
export async function onRequestPost({ request, env }) {
  if (!env.TOKEN_SECRET || env.TOKEN_SECRET.length < 16 || !env.SUPPORTER_CODE) return json(request, { error: 'setup', msg: '還沒設定 TOKEN_SECRET 或 SUPPORTER_CODE' }, 503);
  if (limited(request, 10)) return json(request, { error: 'rate', msg: '試太多次了，請 10 分鐘後再試' }, 429);
  const { admin } = await readJSON(request);
  if (!codeMatches(admin, env.SUPPORTER_CODE)) return json(request, { error: 'admin', msg: '站長碼不對' }, 401);
  const now = Math.floor(Date.now() / 1000), grace = Number(env.CODE_GRACE_DAYS) || 7;
  const one = async (shift) => { const mo = monthOf(now, shift); return { month: monthLabel(mo), code: await monthCode(env.TOKEN_SECRET, mo) }; };
  return json(request, { current: await one(0), next: await one(1), graceDays: grace });
}
