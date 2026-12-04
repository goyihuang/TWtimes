// 片場「角色配方」：輸出分頁選一位年代人物（臺灣年代衣櫥 public/data/wardrobe.json），
// 把目前鏡頭的景別、焦段、畫面比例＋人物服裝組成 AI 影片提示詞，複製去可靈、即夢等工具用，每一鏡同一個角色穿得一樣。
// ?persona=人物id：從衣櫥頁「在片場用」帶過來時預先選好。
import { shotPrompt } from '../shared/wardrobe.js';

const SIZE_EN = { 特寫: 'close-up', 近景: 'medium close-up', 中景: 'medium shot', 全景: 'full shot', 遠景: 'wide shot', 大遠景: 'extreme wide shot' };
const KEY = 'twtimes.persona.v1';
let data = null, loading = null;
const load = () => loading ||= fetch('data/wardrobe.json').then(r => r.json()).then(d => (data = d));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const remembered = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };

/** 預先指定人物（網址 ?persona=） */
export function presetPersona(id) { if (id) try { localStorage.setItem(KEY, id); } catch { } }

/**
 * host：輸出分頁；cam()：回傳 { size: 中文景別, focal, aspect }；toast：提示函式
 */
export async function mountRecipe(host, cam, toast) {
  const box = document.createElement('div'); box.className = 'st-sec'; box.id = 'recipeSec';
  box.innerHTML = '<h4>角色配方 <small>AI 影片提示詞</small></h4><p class="st-note">讀取年代衣櫥…</p>';
  host.append(box);
  try { await load(); } catch { box.querySelector('p').textContent = '年代衣櫥資料讀不到'; return; }
  if (!box.isConnected) return;
  const cur = data.personas.some(p => p.id === remembered()) ? remembered() : '';
  box.innerHTML = `<h4>角色配方 <small>AI 影片提示詞</small></h4>
    <label class="st-f"><span>人物</span><select id="rc_who"><option value="">選一位年代人物…</option>${data.periods.filter(g => data.personas.some(p => p.period === g.id)).map(g =>
      `<optgroup label="${esc(g.no + ' ' + g.name + ' ' + g.years)}">${data.personas.filter(p => p.period === g.id).map(p => `<option value="${esc(p.id)}" ${p.id === cur ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>
    <label class="st-f check"><span>接上目前鏡頭（景別、焦段、比例）</span><input type="checkbox" id="rc_cam" checked></label>
    <textarea id="rc_out" class="st-recipe" rows="5" readonly aria-label="角色配方"></textarea>
    <div class="st-row"><button id="rc_zh">複製中文</button><button id="rc_en">複製英文</button><a href="./wardrobe.html" target="_blank" rel="noopener">看年代衣櫥 ↗</a></div>
    <p class="st-note">貼在 AI 影片工具的提示詞裡，每一鏡用同一段，角色就會穿得一樣。英文版適合可靈、Grok。</p>`;
  const $ = id => box.querySelector('#' + id);
  const text = (lang) => {
    const p = data.personas.find(x => x.id === $('rc_who').value); if (!p) return '';
    const c = $('rc_cam').checked ? cam() : {};
    return shotPrompt(data, p, { lang, shot: lang === 'en' ? SIZE_EN[c.size] : c.size, focal: c.focal, aspect: c.aspect });
  };
  const show = () => { $('rc_out').value = text('zh') ? text('zh') + '\n\n' + text('en') : ''; };
  $('rc_who').onchange = () => { try { localStorage.setItem(KEY, $('rc_who').value); } catch { } show(); };
  $('rc_cam').onchange = show;
  const copy = lang => async () => { const t = text(lang); if (!t) { toast('先選一位人物'); return; } try { await navigator.clipboard.writeText(t); toast('已複製角色配方'); } catch { $('rc_out').select(); toast('請按 Ctrl＋C 複製'); } };
  $('rc_zh').onclick = copy('zh'); $('rc_en').onclick = copy('en');
  show();
}
