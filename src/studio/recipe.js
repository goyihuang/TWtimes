// 片場「角色配方」：輸出分頁選一位人物，把目前鏡頭的景別、焦段、畫面比例＋人物長相服裝組成 AI 影片提示詞，
// 複製去可靈、即夢等工具用，每一鏡同一個角色、同一張臉。
// 人物有兩種：★ 影片固定主角（public/data/cast.json，固定長相＋自己的造型，也能換穿衣櫥服裝）
//            與臺灣年代衣櫥的年代人物（public/data/wardrobe.json）。
// ?persona=人物id 或 ?persona=lead-<主角id>：預先選好。
import { shotPrompt, camLine, withCam } from '../shared/wardrobe.js';
import { leadById, looksOf, leadRecipe } from '../shared/cast.js';

const SIZE_EN = { 特寫: 'close-up', 近景: 'medium close-up', 中景: 'medium shot', 全景: 'full shot', 遠景: 'wide shot', 大遠景: 'extreme wide shot' };
const KEY = 'twtimes.persona.v1', LOOK_KEY = 'twtimes.leadlook.v1';
let data = null, cast = null, loading = null;
const load = () => loading ||= Promise.all([
  fetch('data/wardrobe.json').then(r => r.json()).then(d => (data = d)),
  fetch('data/cast.json').then(r => r.json()).then(d => (cast = d)).catch(() => (cast = { leads: [] })),
]);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const get = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const put = (k, v) => { try { localStorage.setItem(k, v); } catch { } };
const LEAD = 'lead-';

/** 預先指定人物（網址 ?persona=） */
export function presetPersona(id) { if (id) put(KEY, id); }

/**
 * host：輸出分頁；cam()：回傳 { size: 中文景別, focal, aspect, year? }；toast：提示函式
 */
export async function mountRecipe(host, cam, toast) {
  const box = document.createElement('div'); box.className = 'st-sec'; box.id = 'recipeSec';
  box.innerHTML = '<h4>角色配方 <small>AI 影片提示詞</small></h4><p class="st-note">讀取角色資料…</p>';
  host.append(box);
  try { await load(); } catch { box.querySelector('p').textContent = '年代衣櫥資料讀不到'; return; }
  if (!box.isConnected) return;
  const ok = v => (v.startsWith(LEAD) ? leadById(cast, v.slice(LEAD.length)) : data.personas.some(p => p.id === v));
  const cur = ok(get(KEY)) ? get(KEY) : '';
  const opt = (v, label) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(label)}</option>`;
  box.innerHTML = `<h4>角色配方 <small>AI 影片提示詞</small></h4>
    <label class="st-f"><span>人物</span><select id="rc_who"><option value="">選一位人物…</option>
      ${cast.leads.length ? `<optgroup label="★ 影片固定主角">${cast.leads.map(l => opt(LEAD + l.id, l.name + (l.named ? '' : '（暫名）') + (l.group ? `・${l.group}` : ''))).join('')}</optgroup>` : ''}
      ${data.periods.filter(g => data.personas.some(p => p.period === g.id)).map(g =>
        `<optgroup label="${esc(g.no + ' ' + g.name + ' ' + g.years)}">${data.personas.filter(p => p.period === g.id).map(p => opt(p.id, p.name)).join('')}</optgroup>`).join('')}</select></label>
    <div id="rc_lead" style="display:none">
      <figure class="st-castref"><a id="rc_refa" target="_blank" rel="noopener"><img id="rc_ref" alt="" loading="lazy"></a><figcaption id="rc_role"></figcaption></figure>
      <label class="st-f"><span>造型</span><select id="rc_look"></select></label>
      <label class="st-f check" id="rc_pastl"><span>場景在舊年代（穿越版：仍穿現代制服）</span><input type="checkbox" id="rc_past"></label>
    </div>
    <label class="st-f check"><span>接上目前鏡頭（景別、焦段、比例）</span><input type="checkbox" id="rc_cam" checked></label>
    <textarea id="rc_out" class="st-recipe" rows="6" readonly aria-label="角色配方"></textarea>
    <div class="st-row"><button id="rc_zh">複製中文</button><button id="rc_en">複製英文</button><a href="./wardrobe.html" target="_blank" rel="noopener">看年代衣櫥 ↗</a></div>
    <p class="st-note">貼在 AI 影片工具的提示詞裡，每一鏡用同一段，角色就會穿得一樣。固定主角請把參考圖一起上傳（可靈「主體」），臉才會一致。英文版適合可靈、Grok。</p>`;
  const $ = id => box.querySelector('#' + id);
  const leadOf = () => $('rc_who').value.startsWith(LEAD) ? leadById(cast, $('rc_who').value.slice(LEAD.length)) : null;
  const fillLead = () => {
    const l = leadOf(); $('rc_lead').style.display = l ? '' : 'none'; if (!l) return;
    const looks = looksOf(cast, data, l), saved = get(LOOK_KEY + '.' + l.id), pick = looks.some(k => k.id === saved) ? saved : looks[0].id;
    const grp = (kind, label) => { const xs = looks.filter(k => k.kind === kind); return xs.length ? `<optgroup label="${esc(label)}">${xs.map(k => `<option value="${esc(k.id)}" ${k.id === pick ? 'selected' : ''}>${esc(k.label)}</option>`).join('')}</optgroup>` : ''; };
    $('rc_look').innerHTML = grp('own', '自己的造型') + grp('suggest', '換穿年代衣櫥（建議）') + grp('wardrobe', '換穿年代衣櫥（其他）');
    $('rc_ref').src = l.ref; $('rc_refa').href = l.ref; $('rc_ref').alt = l.name + ' 角色設定圖';
    $('rc_role').textContent = l.role;
    const pastVis = () => { $('rc_pastl').style.display = l.traveler && looks.find(k => k.id === $('rc_look').value)?.period === 'today' ? '' : 'none'; }; pastVis(); $('rc_look').onchange = () => { put(LOOK_KEY + '.' + l.id, $('rc_look').value); pastVis(); show(); };
    const y = parseInt(cam()?.year, 10); if (l.traveler && Number.isFinite(y)) $('rc_past').checked = y < 1970;
  };
  const text = (lang) => {
    const c = $('rc_cam').checked ? cam() : {}, camOpts = { lang, shot: lang === 'en' ? SIZE_EN[c.size] : c.size, focal: c.focal, aspect: c.aspect };
    const l = leadOf();
    if (l) { const who = leadRecipe(cast, data, l.id, $('rc_look').value, lang, { past: $('rc_past').checked, year: cam()?.year ?? '' }); return who ? withCam(camLine(camOpts), who, lang) : ''; }
    const p = data.personas.find(x => x.id === $('rc_who').value); if (!p) return '';
    return shotPrompt(data, p, camOpts);
  };
  const show = () => { $('rc_out').value = text('zh') ? text('zh') + '\n\n' + text('en') : ''; };
  $('rc_who').onchange = () => { put(KEY, $('rc_who').value); fillLead(); show(); };
  $('rc_past').onchange = show;
  $('rc_cam').onchange = show;
  const copy = lang => async () => { const t = text(lang); if (!t) { toast('先選一位人物'); return; } try { await navigator.clipboard.writeText(t); toast('已複製角色配方'); } catch { $('rc_out').select(); toast('請按 Ctrl＋C 複製'); } };
  $('rc_zh').onclick = copy('zh'); $('rc_en').onclick = copy('en');
  fillLead(); show();
}
