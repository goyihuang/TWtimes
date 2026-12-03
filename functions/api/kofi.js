// POST /api/kofi：Ko-fi webhook（Ko-fi 後台 → Settings → API / Webhooks 填 https://twtimes.pages.dev/api/kofi）
//   Ko-fi 每筆付款送 form 欄位 data（JSON），裡面的 verification_token 要和後台變數 KOFI_VERIFY_TOKEN 一樣才算數。
//   記錄：KV SUPPORTERS 的 kofi:<信箱雜湊> → { exp, tier, n }（不存明文信箱、名字、留言）
import { grantDays, extendExp, emailKey, sameBytes } from '../_lib/pass.js';

const te = new TextEncoder();
export async function handleKofi(data, env, now = Math.floor(Date.now() / 1000)) {
  if (!env.KOFI_VERIFY_TOKEN || !data || !sameBytes(te.encode(String(data.verification_token || '')), te.encode(env.KOFI_VERIFY_TOKEN))) return { status: 403, note: 'token' };
  if (!env.SUPPORTERS) return { status: 200, note: 'no-kv' };
  if (data.message_id && await env.SUPPORTERS.get('msg:' + data.message_id)) return { status: 200, note: 'dup' };
  const days = grantDays(data, env), key = await emailKey(data.email);
  if (!days || !key) return { status: 200, note: 'skip' };
  const old = await env.SUPPORTERS.get(key, 'json') || {};
  const rec = { exp: extendExp(old.exp, days, now), tier: String(data.tier_name || data.type || '').slice(0, 40), n: (old.n || 0) + 1 };
  // 到期後再留一年就自動刪掉
  await env.SUPPORTERS.put(key, JSON.stringify(rec), { expiration: rec.exp + 365 * 86400 });
  if (data.message_id) await env.SUPPORTERS.put('msg:' + data.message_id, '1', { expirationTtl: 30 * 86400 });
  return { status: 200, note: 'ok', rec };
}
export async function onRequestPost({ request, env }) {
  let data = null;
  try { const f = await request.formData(); data = JSON.parse(f.get('data')); } catch { }
  const r = await handleKofi(data, env);
  return new Response(r.note, { status: r.status });
}
