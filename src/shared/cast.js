// 影片固定主角（public/data/cast.json）：果一影片裡反覆出現的角色，固定長相＋各自造型，也能換上臺灣年代衣櫥的服裝。
// 片場「角色配方」與每鏡「這一鏡的人物」都用這裡組 AI 提示詞，讓每一鏡、每一集都是同一張臉。
// 每鏡存的代號：lead-<主角id>--<造型id>，換穿衣櫥服裝時造型 id 寫成 w-<衣櫥人物id>（符合片場 cast 的 [\w-]{1,40}）。
// 純函式，可在 Node 測試（tests/cast.test.mjs）。

const NONE = /^(無|none)$/i;
export const WARDROBE_LOOK = 'w-';

export const leadById = (cast, id) => cast?.leads?.find(l => l.id === id) || null;

/** 每鏡代號 */
export const leadRef = (leadId, lookId) => `lead-${leadId}--${lookId}`;

/** 解析每鏡代號；不是主角代號回傳 null */
export function parseLeadRef(s) {
  const m = /^lead-([\w-]+?)--([\w-]+)$/.exec(String(s || ''));
  return m ? { lead: m[1], look: m[2] } : null;
}

/** 主角可穿的造型：自己的造型＋建議的衣櫥服裝＋其他衣櫥服裝 */
export function looksOf(cast, wardrobe, lead) {
  const own = lead.looks.map(k => ({ id: k.id, label: k.label, kind: 'own', period: k.period }));
  const all = wardrobe?.personas || [];
  const sug = (lead.wardrobe || []).map(id => all.find(p => p.id === id)).filter(Boolean);
  const rest = all.filter(p => !sug.includes(p));
  const w = (p, kind) => ({ id: WARDROBE_LOOK + p.id, label: p.name, kind, period: p.period });
  return [...own, ...sug.map(p => w(p, 'suggest')), ...rest.map(p => w(p, 'wardrobe'))];
}

const periodName = (wardrobe, id, lang) => {
  if (!id || id === 'today') return '';
  const g = wardrobe?.periods?.find(x => x.id === id); if (!g) return '';
  return lang === 'en' ? `${g.en} (${g.years})` : `${g.name}（${g.years}）`;
};

/**
 * 主角配方：一段可接在鏡頭提示詞後的人物描述。
 * opts.past：場景在舊年代（主角有 traveler 設定、又穿自己的現代造型時，加上「穿越者」那句）。
 */
export function leadRecipe(cast, wardrobe, leadId, lookId, lang = 'zh', { past = false, year = '' } = {}) {
  const lead = leadById(cast, leadId); if (!lead) return '';
  const L = o => o?.[lang] || '';
  lookId ||= lead.looks[0].id;
  if (lookId === 'auto') { lookId = autoLook(wardrobe, lead, year); if (year !== '' && year != null) past = isPast(year); }
  let hair = L(lead.hair), outfit = '', era = '', suffix = '';
  if (lookId.startsWith(WARDROBE_LOOK)) {
    const p = wardrobe?.personas?.find(x => x.id === lookId.slice(WARDROBE_LOOK.length));
    if (!p) return '';
    const { head, top, bottom, acc } = p.parts;
    hair = L(head);
    outfit = lang === 'en'
      ? [`wearing ${L(top)}`, L(bottom), NONE.test(L(acc)) ? '' : `with ${L(acc)}`].filter(Boolean).join(', ')
      : [`身穿${L(top)}`, `下身${L(bottom)}`, NONE.test(L(acc)) ? '' : `帶著${L(acc)}`].filter(Boolean).join('，');
    era = periodName(wardrobe, p.period, lang);
    suffix = L(wardrobe.suffix);
  } else {
    const k = lead.looks.find(x => x.id === lookId); if (!k) return '';
    if (k.hair) hair = L(k.hair);
    outfit = lang === 'en' ? `wearing ${L(k.outfit)}` : `身穿${L(k.outfit)}`;
    era = periodName(wardrobe, k.period, lang);
  }
  const travel = past && lead.traveler && !lookId.startsWith(WARDROBE_LOOK) && lead.looks.find(x => x.id === lookId)?.period === 'today';
  if (lang === 'en') {
    const bits = [`${lead.enName || lead.name}, a ${L(lead.who)}`, L(lead.face), hair, outfit + (era ? `, dressed in the style of ${era} Taiwan` : '')];
    const tail = [travel ? L(lead.traveler) : '', L(cast.consistency), suffix].filter(Boolean).join(', ');
    return bits.join(', ') + '. ' + tail.charAt(0).toUpperCase() + tail.slice(1) + '.';
  }
  const bits = [`${lead.name}（${L(lead.who)}）`, L(lead.face), hair, outfit + (era ? `，${era}臺灣的打扮` : '')];
  return bits.join('，') + '。' + [travel ? L(lead.traveler) : '', L(cast.consistency), suffix].filter(Boolean).join('，') + '。';
}

/** 年份落在衣櫥哪一格（1945–1960s 算到 1969；1970– 算今天） */
export function periodOfYear(wardrobe, year) {
  const y = parseInt(year, 10); if (!Number.isFinite(y)) return '';
  for (const g of wardrobe?.periods || []) {
    const m = /^(\d{4})–(\d{4})?(s)?/.exec(g.years || ''); if (!m) continue;
    const a = +m[1], b = !m[2] ? Infinity : m[3] ? +m[2] + 10 : +m[2]; // 區間 [a, b)：1937 算戰時、1960s 算到 1969
    if (y >= a && y < b) return g.id;
  }
  return '';
}

/** 「依場景年代自動換裝」：照 eraLooks 對到那個年代的造型；沒有對應或不知道年份，用第一個自己的造型 */
export function autoLook(wardrobe, lead, year) {
  const fallback = lead.looks.find(k => !k.auto)?.id;
  return lead.eraLooks?.[periodOfYear(wardrobe, year)] || fallback;
}

/** 片場每鏡下拉選單用：每位主角的自己造型＋建議衣櫥服裝 */
export function leadChoices(cast, wardrobe) {
  return (cast?.leads || []).map(l => ({
    lead: l, label: l.name + (l.named ? '' : '（暫名）'),
    options: looksOf(cast, wardrobe, l).filter(k => k.kind !== 'wardrobe').map(k => ({ value: leadRef(l.id, k.id), label: `${l.name}・${k.kind === 'own' ? k.label : '換穿 ' + k.label}` })),
  }));
}

/** 場景年份在 1970 以前算「舊年代」 */
export const isPast = year => { const y = parseInt(year, 10); return Number.isFinite(y) && y < 1970; };

/** 檢查資料 */
export function validateCast(cast, wardrobe) {
  const errs = [], ids = new Set(), pids = new Set(wardrobe?.personas?.map(p => p.id) || []), periods = new Set((wardrobe?.periods || []).map(p => p.id));
  if (!cast?.consistency?.zh || !cast?.consistency?.en) errs.push('缺一致性句');
  for (const l of cast?.leads || []) {
    if (!/^[a-z][a-z0-9-]{1,15}$/.test(l.id)) errs.push(`${l.id} 代號格式不對`);
    if (ids.has(l.id)) errs.push(`${l.id} 重複`); ids.add(l.id);
    for (const k of ['who', 'face', 'hair']) if (!l[k]?.zh || !l[k]?.en) errs.push(`${l.id} 缺 ${k}`);
    if (!l.ref) errs.push(`${l.id} 缺參考圖`);
    if (!Array.isArray(l.looks) || !l.looks.length) errs.push(`${l.id} 沒有造型`);
    for (const k of l.looks || []) {
      if (k.auto) { if (!l.eraLooks) errs.push(`${l.id} 自動換裝缺 eraLooks`); continue; }
      if (!k.outfit?.zh || !k.outfit?.en || !k.label) errs.push(`${l.id}/${k.id} 缺服裝或名稱`);
      if (k.period && k.period !== 'today' && !periods.has(k.period)) errs.push(`${l.id}/${k.id} 年代格 ${k.period} 不存在`);
      if (leadRef(l.id, k.id).length > 40) errs.push(`${l.id}/${k.id} 代號太長`);
    }
    for (const [per, v] of Object.entries(l.eraLooks || {})) {
      if (!periods.has(per)) errs.push(`${l.id} eraLooks 年代格 ${per} 不存在`);
      if (v.startsWith(WARDROBE_LOOK) ? !pids.has(v.slice(WARDROBE_LOOK.length)) : !l.looks.some(k => k.id === v && !k.auto)) errs.push(`${l.id} eraLooks ${per} 對到不存在的造型 ${v}`);
    }
    for (const w of l.wardrobe || []) {
      if (!pids.has(w)) errs.push(`${l.id} 衣櫥人物 ${w} 不存在`);
      if (leadRef(l.id, WARDROBE_LOOK + w).length > 40) errs.push(`${l.id} 換穿 ${w} 代號太長`);
    }
  }
  return errs;
}
