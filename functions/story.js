// /story?id=<故事 id>：照故事改寫 <title>、description 與 og/twitter 標籤，FB 分享預覽才會是正確的景點。
// 頁面本身不變（靜態 story.html），只在回應時改 <head>；找不到故事就原樣回傳。
import { storyMeta } from './_lib/story-meta.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export async function onRequestGet({ request, next, env }) {
  const res = await next();
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  if (!id || !(res.headers.get('Content-Type') || '').includes('text/html')) return res;
  let story;
  try {
    const r = await env.ASSETS.fetch(new URL('/data/stories.json', url.origin));
    story = (await r.json()).stories.find(s => s.id === id);
  } catch { return res; }
  const m = storyMeta(story, url.origin);
  if (!m) return res;
  const tags = [
    ['property', 'og:type', 'article'], ['property', 'og:site_name', '今昔街影'],
    ['property', 'og:title', m.title], ['property', 'og:description', m.description],
    ['property', 'og:image', m.image], ['property', 'og:url', m.url],
    ['name', 'twitter:card', 'summary_large_image'],
  ].map(([k, n, v]) => `<meta ${k}="${n}" content="${esc(v)}">`).join('');
  return new HTMLRewriter()
    .on('title', { element(e) { e.setInnerContent(m.title); } })
    .on('meta[name="description"]', { element(e) { e.setAttribute('content', m.description); e.after(tags, { html: true }); } })
    .transform(res);
}
