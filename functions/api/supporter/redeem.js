// POST /api/supporter/redeem  { code } 或 { email } → { token, exp, via }
//   code：每月自動換的支持者通行碼（Ko-fi 會員限定貼文、FB 粉專訂閱者限定貼文公布），由 TOKEN_SECRET＋月份算出（見 activeCodes）
//         SUPPORTER_CODE 現在是「站長碼」，只用來在 /code.html 查本月碼，不能拿來解鎖
//   email：Ko-fi 付款用的信箱，比對 Ko-fi webhook 記在 KV（SUPPORTERS）的到期日
import { signPass, codeMatches, activeCodes, emailKey, DAY } from '../../_lib/pass.js';
import { json, preflight, readJSON, limited } from '../../_lib/http.js';

export const onRequestOptions = preflight;
export async function onRequestPost({ request, env }) {
  if (!env.TOKEN_SECRET || env.TOKEN_SECRET.length < 16) return json(request, { error: 'setup', msg: '支持者功能還沒設定好（站長：TOKEN_SECRET 要 16 字以上），請稍後再試' }, 503);
  if (limited(request)) return json(request, { error: 'rate', msg: '試太多次了，請 10 分鐘後再試' }, 429);
  const { code, email } = await readJSON(request), now = Math.floor(Date.now() / 1000);
  if (code) {
    if (!codeMatches(code, (await activeCodes(env.TOKEN_SECRET, now, Number(env.CODE_GRACE_DAYS) || 7)).join(','))) return json(request, { error: 'code', msg: '通行碼不對，或已經換月了。請到 Ko-fi 會員貼文或粉專訂閱者貼文看最新一組' }, 401);
    const exp = now + (Number(env.CODE_DAYS) || 35) * DAY;
    return json(request, { token: await signPass(env.TOKEN_SECRET, { via: 'code', exp, now }), exp, via: 'code' });
  }
  if (email) {
    if (!env.SUPPORTERS) return json(request, { error: 'setup', msg: 'Ko-fi 信箱領取還沒開通，請改用通行碼' }, 503);
    const key = await emailKey(email); if (!key) return json(request, { error: 'email', msg: '信箱格式不對' }, 400);
    const rec = await env.SUPPORTERS.get(key, 'json');
    if (!rec?.exp || rec.exp <= now) return json(request, { error: 'email', msg: rec ? '這個信箱的支持期已經到期了，續訂後幾分鐘內就能再領' : '找不到這個信箱的 Ko-fi 付款紀錄。請用付款時填的信箱，付款後約一分鐘才會收到' }, 404);
    return json(request, { token: await signPass(env.TOKEN_SECRET, { via: 'kofi', exp: rec.exp, now }), exp: rec.exp, via: 'kofi' });
  }
  return json(request, { error: 'empty', msg: '請輸入通行碼或 Ko-fi 付款信箱' }, 400);
}
