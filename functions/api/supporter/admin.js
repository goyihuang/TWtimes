// POST /api/supporter/admin { admin } → { token, exp }：站長在一台裝置輸入一次站長碼，換一張一年期的站長通行證（via:'admin'）。
//   這張通行證同時是支持者通行證（全站解鎖），也能代替站長碼查每月通行碼（/code.html）、上傳製作花絮（making.html）。
//   換 TOKEN_SECRET 就全部失效；在那台裝置按「登出」就清掉。
import { signPass, codeMatches, DAY, ADMIN_DAYS } from '../../_lib/pass.js';
import { json, preflight, readJSON, limited } from '../../_lib/http.js';

export const onRequestOptions = preflight;
export async function onRequestPost({ request, env }) {
  if (!env.TOKEN_SECRET || env.TOKEN_SECRET.length < 16 || !env.SUPPORTER_CODE) return json(request, { error: 'setup', msg: '後台還沒設定' }, 503);
  if (limited(request, 10)) return json(request, { error: 'rate', msg: '試太多次了，請 10 分鐘後再試' }, 429);
  const { admin } = await readJSON(request);
  if (!codeMatches(admin, env.SUPPORTER_CODE)) return json(request, { error: 'admin', msg: '站長碼不對' }, 401);
  const exp = Math.floor(Date.now() / 1000) + ADMIN_DAYS * DAY;
  return json(request, { token: await signPass(env.TOKEN_SECRET, { via: 'admin', exp }), exp });
}
