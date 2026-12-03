// 資料年鑑（about.html）：怎麼做的、各景點可信度與出處、全站資料來源與授權。
// 資料：public/data/sources.json（出處清單）＋ scene-registry.json（已上線景點）。
import '../shared/tokens.css';
import './about.css';
import { mountSiteNav } from '../shared/site-nav.js';
import { sceneHref, modeOf } from '../shared/registry.js';
import { mountSupport } from '../shared/support.js';
mountSupport();
mountSiteNav({ current: 'about' });

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const getJSON = url => fetch(url).then(r => { if (!r.ok) throw Error(url + ' ' + r.status); return r.json(); });

const [src, reg] = await Promise.all([getJSON('data/sources.json'), getJSON('data/scene-registry.json')]);
$('how-list').innerHTML = src.how.map(t => `<li>${esc(t)}</li>`).join('');

const live = reg.scenes.filter(s => modeOf(s) === 'history3d');
$('scene-list').innerHTML = live.map(s => `<a class="ab-scene" href="${esc(sceneHref(s))}">
  ${s.thumbnail ? `<img src="${esc(s.thumbnail)}" alt="" loading="lazy">` : '<span class="ph"></span>'}
  <span><b>${esc(s.name)}</b><small>${esc((s.eras || []).map(e => e.year).join(' → '))}</small>
  <small>${esc(s.license || '')}</small>${(s.sources || []).length ? `<small>依據：${s.sources.map(x => esc(x.label)).join('、')}</small>` : ''}</span>
  <i class="c-${esc(s.confidence || 'C')}" title="整體可信度">${esc(s.confidence || 'C')}</i></a>`).join('');

// 能不能商用（sources.json 的 commercial 欄位）
const COMM = { yes: '可商用（標出處）', sa: '可商用（改作需相同授權）', nc: '僅非商業・只在學習區', self: '非商業免費・商用請洽' };
const groups = [...new Set(src.sources.map(s => s.group))];
$('source-list').innerHTML = groups.map(g => `<h3>${esc(g)}</h3>${src.sources.filter(s => s.group === g).map(s => `
  <article class="ab-src" id="src-${esc(s.id)}">
    <h4>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)} ↗</a>` : esc(s.title)}</h4>
    <p class="pub">${esc(s.publisher)}</p>
    <p><span class="lic">${esc(s.license)}</span> ${COMM[s.commercial] ? `<span class="lic ${s.commercial === 'nc' ? 'nc' : s.commercial === 'sa' ? 'sa' : 'ok'}">${COMM[s.commercial]}</span>` : ''}</p>
    <ul>${(s.usedFor || []).map(u => `<li>${esc(u)}</li>`).join('')}</ul>
    ${s.note ? `<p class="note">${esc(s.note)}</p>` : ''}
  </article>`).join('')}`).join('');

// 從數字卡點過來（#src-xxx）：資料是晚到的，載完再捲過去並標亮
if (location.hash.startsWith('#src-')) { const n = document.querySelector(location.hash); if (n) { n.classList.add('hit'); n.scrollIntoView({ block: 'center' }); } }
