// 建物檢視器的純函式（Node 可測）：讀建物身分表（public/data/buildings.json）、篩選排序、各頁連結、品質檢核。
// 模型只登記在片場建物庫（src/studio/catalog.js），這裡用 asset id 串起來，不另存一份。

export const GRADES = { A: '有原始圖面或實測', B: '依照片與公開尺寸重建', C: '示意' };
export const STATUS_ORDER = ['現存', '已改建', '已拆除', '樣式'];

/** 檢查身分表：回傳錯誤訊息陣列（空陣列＝通過）。hasAsset(id) 判斷建物庫有沒有這個模型。 */
export function validate(data, hasAsset = () => true) {
  const err = [], ids = new Set();
  for (const b of data?.buildings || []) {
    const at = b.id || '(沒有 id)';
    if (!b.id || !/^[a-z0-9-]+$/.test(b.id)) err.push(at + '：id 只能用小寫英數與 -');
    if (ids.has(b.id)) err.push(at + '：id 重複'); ids.add(b.id);
    for (const k of ['name', 'city', 'type', 'status', 'grade', 'summary']) if (!b[k]) err.push(`${at}：缺 ${k}`);
    if (b.type && !data.types?.includes(b.type)) err.push(`${at}：類型「${b.type}」不在 types`);
    if (b.grade && !GRADES[b.grade]) err.push(`${at}：可信度只能是 A／B／C`);
    if (!STATUS_ORDER.includes(b.status)) err.push(`${at}：狀態「${b.status}」不明`);
    if (!b.sources?.length) err.push(at + '：沒有出處');
    if (!b.versions?.length) err.push(at + '：沒有任何年代版本');
    let prev = -Infinity;
    for (const v of b.versions || []) {
      if (!hasAsset(v.asset)) err.push(`${at}：建物庫沒有 ${v.asset}`);
      if (!Number.isFinite(v.year)) err.push(`${at}：版本年份要是數字`);
      if (v.year < prev) err.push(`${at}：版本要依年份排列`); prev = v.year;
      if (v.street && !/^\.\/\?place=[a-z0-9-]+(&[a-z]+=[\w-]+)*$/.test(v.street)) err.push(`${at}：街景網址格式不對 ${v.street}`);
    }
    if (b.lat != null && !(b.lat > 21.8 && b.lat < 25.4 && b.lng > 119.3 && b.lng < 122.1)) err.push(at + '：座標不在臺灣');
  }
  return err;
}

const yearsOf = b => b.versions.map(v => v.year);
/** 篩選：city、type、status、era（{from,to} 年份區間，任一版本落在裡面）、q 文字 */
export function filterBuildings(list, { city = '', type = '', status = '', era = null, q = '' } = {}) {
  const s = q.trim().toLowerCase();
  return list.filter(b => (!city || b.city === city) && (!type || b.type === type) && (!status || b.status === status)
    && (!era || b.versions.some(v => v.year >= era.from && v.year <= era.to))
    && (!s || [b.name, b.nameEn, b.district, b.summary, ...b.versions.map(v => v.label + v.year)].join(' ').toLowerCase().includes(s)));
}

export const SORTS = {
  featured: ['精選', (a, b, size, featured = []) => rank(featured, a.id) - rank(featured, b.id)],
  name: ['名稱', (a, b) => a.name.localeCompare(b.name, 'zh-Hant')],
  year: ['最早年代', (a, b) => Math.min(...yearsOf(a)) - Math.min(...yearsOf(b))],
  height: ['高度', (a, b, size) => (size?.(b)?.[1] || 0) - (size?.(a)?.[1] || 0)],
  versions: ['年代版本數', (a, b) => b.versions.length - a.versions.length],
};
const rank = (arr, id) => { const i = arr.indexOf(id); return i < 0 ? 1e6 : i; };
/** featured：精選排序用的 id 順序（buildings.json 的 featured），沒列到的排後面 */
export function sortBuildings(list, key = 'name', size, featured = []) { const f = (SORTS[key] || SORTS.name)[1]; return list.slice().sort((a, b) => f(a, b, size, featured) || a.name.localeCompare(b.name, 'zh-Hant')); }

/** 各分面的計數（左欄用） */
export function facets(list) {
  const count = k => { const m = new Map(); for (const b of list) m.set(b[k], (m.get(b[k]) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
  return { city: count('city'), type: count('type'), status: count('status') };
}

/** 一棟建物（某個版本）通往其他頁面的連結 */
export function linksFor(b, vi = 0) {
  const v = b.versions[Math.max(0, Math.min(b.versions.length - 1, vi))];
  const qs = new URLSearchParams({ asset: v.asset });
  if (v.params) qs.set('params', JSON.stringify(v.params));
  return {
    street: v.street || null,
    studio: './studio.html?' + qs.toString(),
    compare: b.compare ? './compare.html?scene=' + encodeURIComponent(b.compare) : null,
    chronicle: b.scene ? './chronicle.html#sc=' + encodeURIComponent(b.scene) : null,
    map: b.lat != null ? `./?place=tw&ll=${b.lat},${b.lng}` : null,
    self: './buildings.html?id=' + encodeURIComponent(b.id) + (vi ? '&v=' + vi : ''),
  };
}

/** 尺寸字串：寬 × 深 × 高（公尺），像 Urbane 卡片底下那行 */
export const sizeText = s => s ? s.map(n => (n >= 10 ? Math.round(n) : Math.round(n * 10) / 10)).join(' × ') + ' m' : '';

/**
 * 品質關卡：新建物進街景前要過的檢核。stats 由瀏覽器量測：{ size:[w,d,h], minY, tris, meshes, bytes?, parts?, floats?:[說明] }
 * 回傳 [{ ok: true|false|'warn', label, detail }]
 */
export function qualityCheck(b, stats) {
  const out = [], add = (ok, label, detail = '') => out.push({ ok, label, detail });
  add(!!b.sources?.length, '考證出處', b.sources?.length ? b.sources.length + ' 筆' : '沒有出處，不能進街景');
  add(b.grade === 'C' ? 'warn' : !!GRADES[b.grade], '可信度', b.grade ? `${b.grade}：${GRADES[b.grade]}` : '未標');
  add(b.status === '樣式' || b.lat != null ? true : 'warn', '座標', b.lat != null ? `${b.lat}, ${b.lng}` : '樣式建物不需要座標');
  if (stats) {
    const [w, d, h] = stats.size;
    const sane = w > 0.5 && d > 0.5 && h > 0.5 && Math.max(w, d) < 400 && h < 520;
    add(sane, '尺寸合理', sizeText(stats.size) + (sane ? '' : '（超出 0.5–400 m，可能單位錯）'));
    add(Math.abs(stats.minY) < 0.3 ? true : 'warn', '貼地', `底面 y = ${stats.minY.toFixed(2)} m`);
    const t = stats.tris;
    add(t < 150000 ? true : t < 400000 ? 'warn' : false, '面數', t.toLocaleString('en') + ' 三角面' + (t >= 150000 ? '（街景同時放多棟會掉幀）' : ''));
    if (stats.bytes != null) add(stats.bytes < 3e6 ? true : 'warn', '檔案大小', (stats.bytes / 1e6).toFixed(2) + ' MB');
    // 零件浮空／陷入（src/shared/scene-qa.js；瀏覽器量測才有）：先列為提醒，模型修好後再改成擋下
    if (stats.floats) add(stats.floats.length ? 'warn' : true, '零件浮空／陷入', stats.floats.length ? stats.floats.slice(0, 3).join('；') + (stats.floats.length > 3 ? ` 等 ${stats.floats.length} 處` : '') : `${stats.parts ?? '?'} 個零件都接在一起`);
  }
  add(b.versions.some(v => v.street) ? true : 'warn', '街景入口', b.versions.some(v => v.street) ? '已有' : '還沒有 3D 街景');
  return out;
}
export const passed = checks => checks.every(c => c.ok !== false);
