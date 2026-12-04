// 臺灣年代衣櫥共用：從 public/data/wardrobe.json 的人物部件組出「角色配方」（AI 影片／圖片提示詞的人物句）。
// 衣櫥頁（wardrobe.html）、片場輸出分頁都用這裡，之後 3D 年代行人配色、時代人物導覽也讀同一份資料。
// 純函式，可在 Node 測試（tests/wardrobe.test.mjs）。

const NONE = /^(無|none)$/i;

/** 人物所屬年代格 */
export const periodOf = (data, p) => data.periods.find(x => x.id === p.period);

/**
 * 角色配方：一段可直接接在鏡頭提示詞後面的人物描述。
 * lang：'zh' | 'en'。withSuffix：最後加上「符合史實…沒有現代物品」那句。
 */
export function recipe(data, p, lang = 'zh', { withSuffix = true } = {}) {
  const per = periodOf(data, p), { head, top, bottom, acc } = p.parts, L = k => k[lang];
  const tail = withSuffix && data.suffix ? data.suffix[lang] : '';
  if (lang === 'en') {
    const bits = [`${L(p.who)}, ${p.en} in Taiwan (${per?.years || ''})`, L(head), `wearing ${L(top)}`, L(bottom)];
    if (!NONE.test(L(acc))) bits.push(`with ${L(acc)}`);
    return bits.join(', ') + (tail ? `, ${tail}.` : '.');
  }
  const bits = [`${per?.name || ''}（${per?.years || ''}）臺灣${p.name}`, L(p.who), L(head), `身穿${L(top)}`, `下身${L(bottom)}`];
  if (!NONE.test(L(acc))) bits.push(`帶著${L(acc)}`);
  return bits.join('，') + (tail ? `，${tail}。` : '。');
}

/** 鏡頭語言（景別、焦段、畫面比例）一句；角色配方與固定主角共用 */
export function camLine({ lang = 'zh', shot = '', focal = 0, aspect = '' } = {}) {
  if (aspect && !String(aspect).includes(':')) aspect += ':1'; // 片場的 2.39 → 2.39:1
  return lang === 'en'
    ? [shot, focal ? `${Math.round(focal)}mm lens` : '', aspect ? `${aspect} frame` : ''].filter(Boolean).join(', ')
    : [shot, focal ? `${Math.round(focal)}mm 鏡頭` : '', aspect ? `${aspect} 畫面` : ''].filter(Boolean).join('，');
}

/** 鏡頭句＋人物句接成完整提示詞 */
export const withCam = (cam, who, lang) => cam ? (lang === 'en' ? `${cam}. ${who}` : `${cam}。${who}`) : who;

/** 片場用：把鏡頭語言（景別、焦段、畫面比例）和角色配方接成一句完整提示詞 */
export function shotPrompt(data, p, opts = {}) {
  const lang = opts.lang || 'zh';
  return withCam(camLine({ ...opts, lang }), recipe(data, p, lang), lang);
}

/** 每格的人物，依年代格順序；只回傳已開放（沒有 status: soon）的格 */
export function groupByPeriod(data) {
  return data.periods.map(per => ({ ...per, personas: data.personas.filter(p => p.period === per.id) }));
}

/** 檢查資料：每個人物都有年代格、四個部件中英齊全、配色 2–4 個 #hex、信心度合法 */
export function validate(data) {
  const errs = [], pids = new Set(data.periods.map(p => p.id)), ids = new Set();
  for (const p of data.personas) {
    if (ids.has(p.id)) errs.push(`${p.id} 重複`); ids.add(p.id);
    if (!pids.has(p.period)) errs.push(`${p.id} 年代格 ${p.period} 不存在`);
    for (const k of ['head', 'top', 'bottom', 'acc']) if (!p.parts?.[k]?.zh || !p.parts?.[k]?.en) errs.push(`${p.id} 缺 ${k}`);
    if (!p.who?.zh || !p.who?.en || !p.en) errs.push(`${p.id} 缺人物中英描述`);
    if (!Array.isArray(p.palette) || p.palette.length < 2 || p.palette.length > 4 || !p.palette.every(c => /^#[0-9a-f]{6}$/i.test(c))) errs.push(`${p.id} 配色格式不對`);
    if (!data.confidence?.[p.confidence]) errs.push(`${p.id} 信心度 ${p.confidence} 不合法`);
    if (p.turntable && !(p.turntable.video && p.turntable.poster && p.turntable.credit)) errs.push(`${p.id} 轉台影片缺檔名或出處`);
  }
  return errs;
}
