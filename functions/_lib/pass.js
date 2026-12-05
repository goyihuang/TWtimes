// 支持者通行證（Cloudflare Pages Functions 與 Node 測試共用，只用 Web Crypto）。
//   通行證格式：v1.<payload base64url>.<HMAC-SHA256 base64url>，payload = { t:'supporter', via:'code'|'kofi', iat, exp }（秒）
//   ‧ 簽章金鑰 TOKEN_SECRET 只在 Cloudflare 後台，網頁原始碼裡沒有
//   ‧ 網站沒有自己的伺服器，前端擋得住一般人、擋不住懂程式的人，所以只拿來解鎖「方便性」：無浮水印、高畫質、較長片長、素材包連結
const enc = new TextEncoder(), dec = new TextDecoder();
export const DAY = 86400;

export function b64url(bytes) {
  let s = ''; for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unb64url(str) {
  const s = atob(String(str).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4));
  return Uint8Array.from(s, c => c.charCodeAt(0));
}
async function hmac(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}
/** 等長比較，避免用回應時間猜簽章 */
export function sameBytes(a, b) { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a[i] ^ b[i]; return x === 0; }

export async function signPass(secret, { via, exp, now = Math.floor(Date.now() / 1000) }) {
  if (!secret || secret.length < 16) throw new Error('TOKEN_SECRET 太短或沒設定');
  const body = b64url(enc.encode(JSON.stringify({ t: 'supporter', via, iat: now, exp: Math.floor(exp) })));
  return `v1.${body}.${b64url(await hmac(secret, 'v1.' + body))}`;
}
/** 驗證通行證：對了回 payload，簽章錯、過期、格式不對回 null */
export async function verifyPass(secret, token, now = Math.floor(Date.now() / 1000)) {
  const m = /^v1\.([\w-]+)\.([\w-]+)$/.exec(String(token || '')); if (!m || !secret) return null;
  try {
    if (!sameBytes(await hmac(secret, 'v1.' + m[1]), unb64url(m[2]))) return null;
    const p = JSON.parse(dec.decode(unb64url(m[1])));
    return p?.t === 'supporter' && p.exp > now ? p : null;
  } catch { return null; }
}

/** 通行碼比對：不分大小寫、忽略空白與連字號；SUPPORTER_CODE 可放多組（逗號分隔，換月時新舊並存幾天） */
export const normCode = s => String(s || '').toUpperCase().replace(/[\s\-_]/g, '');
export function codeMatches(input, codes) {
  const x = normCode(input); if (x.length < 6) return false;
  return String(codes || '').split(',').map(normCode).filter(c => c.length >= 6).some(c => sameBytes(enc.encode(c), enc.encode(x)));
}
/** 信箱只存雜湊（KV 裡不留明文信箱） */
export async function emailKey(email) {
  const e = String(email || '').trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return null;
  return 'kofi:' + b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('twtimes|' + e))));
}

/**
 * Ko-fi webhook 的一筆付款 → 支持者要加幾天（0＝不算）。
 *   ‧ 會員（Subscription）：每次扣款加 SUB_DAYS（預設 35 天，月繳多留幾天緩衝）
 *   ‧ 單次贊助（Tip；舊名 Donation）、商店（Shop Order）：DONATION_DAYS（預設 31；設 0 就只有會員才解鎖）
 */
export function grantDays(d, env = {}) {
  if (!d || typeof d !== 'object') return 0;
  const num = (v, def) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : def; };
  if (d.type === 'Subscription' || d.is_subscription_payment === true) return num(env.KOFI_SUB_DAYS, 35);
  if (d.type === 'Tip' || d.type === 'Donation' || d.type === 'Shop Order') {
    const min = num(env.KOFI_MIN_AMOUNT, 0);
    return Number(d.amount) >= min ? num(env.KOFI_DONATION_DAYS, 31) : 0;
  }
  return 0;
}
/** 續期：還沒到期就往後加，過期了從今天算 */
export const extendExp = (oldExp, days, now) => Math.max(oldExp || 0, now) + days * DAY;
