// 圖鑑首頁（zukan.html）：建物、服飾、今昔對照三本，各列出所有項目，看過的點亮（收集紀錄見 src/shared/zukan.js）。
import { mountSiteNav } from '../shared/site-nav.js';
import { mountZukanTabs, seenIds } from '../shared/zukan.js';
import { imagePath } from '../compare/links.js';

mountSiteNav({ current: 'zukan' });
mountZukanTabs('home');
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, k => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[k]));
const get = u => fetch(u).then(r => r.ok ? r.json() : null).catch(() => null);
const [bd, thumbs, wd, cp] = await Promise.all([get('data/buildings.json'), get('thumbs/buildings/index.json'), get('data/wardrobe.json'), get('data/compare.json')]);

const books = [
  {
    id: 'buildings', title: '建物', en: 'BUILDINGS', unit: '棟', href: './buildings.html',
    desc: '車站、城門、官署與街屋的 3D 模型。360° 旋轉、切換年代，附考證出處與可信度。',
    items: (bd?.buildings || []).map(b => ({ id: b.id, name: b.name, sub: b.city, href: './buildings.html?id=' + encodeURIComponent(b.id), img: thumbs?.[b.id] ? `./thumbs/buildings/${b.id}.jpg?v=${thumbs[b.id].v || 1}` : null })),
  },
  {
    id: 'wardrobe', title: '服飾', en: 'WARDROBE', unit: '位', href: './wardrobe.html',
    desc: '荷西、明鄭、清領、日治到戰後，每個年代的人穿什麼。人物可 360° 轉身，配方可帶進片場。',
    items: (wd?.personas || []).map(p => ({ id: p.id, name: p.name, sub: wd.periods.find(x => x.id === p.period)?.name || '', href: './wardrobe.html?p=' + encodeURIComponent(p.id), img: p.turntable?.poster || null, color: p.palette?.[0], ai: !!p.turntable })),
  },
  {
    id: 'compare', title: '今昔對照', en: 'THEN & NOW', unit: '處', href: './compare.html',
    desc: '同一個鏡位、不同年代，滑動或並排比較，一鍵進入那一年的 3D 場景。',
    items: (cp?.scenes || []).map(s => {
      const a = s.angles.find(x => x.render !== false) || s.angles[0];
      const e = s.eras.find(x => x.id === s.right) || s.eras.at(-1);
      return { id: s.id, name: s.title, sub: `${s.eras.length} 個年代`, href: './compare.html?scene=' + encodeURIComponent(s.id), img: imagePath(s, e, a) };
    }),
  },
];

let all = 0, got = 0;
$('books').innerHTML = books.map(b => {
  const seen = new Set(seenIds(b.id)), n = b.items.length, k = b.items.filter(i => seen.has(i.id)).length;
  all += n; got += k;
  return `<section class="zk-book" id="book-${b.id}" aria-labelledby="h-${b.id}">
    <header class="zk-book-h">
      <div><p class="zk-eyebrow">${esc(b.en)}</p><h2 id="h-${b.id}"><a href="${b.href}">${esc(b.title)}</a><sup>${n} ${b.unit}</sup></h2><p>${esc(b.desc)}</p></div>
      <div class="zk-prog"><b>${k}<small> / ${n}</small></b><span>已看過</span><i style="--p:${n ? (k / n * 100).toFixed(1) : 0}%"></i><a class="zk-open" href="${b.href}">打開${esc(b.title)} →</a></div>
    </header>
    <ul class="zk-items">${b.items.map(i => `<li><a class="zk-item ${seen.has(i.id) ? 'lit' : ''}" href="${esc(i.href)}" title="${esc(i.name)}${seen.has(i.id) ? '（已看過）' : '（還沒看過）'}">
      <span class="zk-pic" style="${i.color ? `--c:${esc(i.color)}` : ''}">${i.img ? `<img src="${esc(i.img)}" alt="" loading="lazy">` : `<em>${esc(i.name.slice(0, 2))}</em>`}${i.ai ? '<small class="zk-ai">AI</small>' : ''}${seen.has(i.id) ? '<small class="zk-mark" aria-hidden="true">✓</small>' : ''}</span>
      <b>${esc(i.name)}</b><span>${esc(i.sub)}</span></a></li>`).join('')}</ul>
  </section>`;
}).join('');
$('total').innerHTML = `<b>${got}</b><span> / ${all}</span><em>${got ? (got === all ? '全部收集完成！' : '繼續逛，看過的會點亮') : '還沒開始收集：點下面任何一格開始'}</em>`;
