// Pages Functions 共用：JSON 回應、CORS（舊的 GitHub Pages 站也能呼叫）
const ALLOW = [/^https:\/\/([\w-]+\.)?twtimes\.pages\.dev$/, /^https:\/\/goyihuang\.github\.io$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
export function cors(request) {
  const o = request.headers.get('Origin') || '';
  return ALLOW.some(r => r.test(o)) ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' } : {};
}
export const json = (request, body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors(request) } });
export const preflight = ({ request }) => new Response(null, { status: 204, headers: cors(request) });
export async function readJSON(request) { try { const t = await request.text(); return t.length > 4000 ? {} : JSON.parse(t); } catch { return {}; } }

// 同一個 isolate 裡的簡單限流（每個 IP 每 10 分鐘 20 次），擋亂猜通行碼；不用 KV 寫入，免費額度不會被吃掉
const hits = new Map();
export function limited(request, max = 20, win = 600e3) {
  const ip = request.headers.get('CF-Connecting-IP') || 'x', now = Date.now();
  const h = (hits.get(ip) || []).filter(t => now - t < win); h.push(now); hits.set(ip, h);
  if (hits.size > 5000) hits.clear();
  return h.length > max;
}
