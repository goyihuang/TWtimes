// 建造日誌的共用小工具（網頁 buildlog.html、拍照工具 tools/build-log/capture.mjs、測試共用）。

/** 某地標某機位的街景網址（相對路徑）：固定鏡頭、關車流（每次拍到的車才不會不一樣） */
export function stepUrl(L, shot, { debug = false } = {}) {
  const p = new URLSearchParams({ place: 'osm', id: L.place, r: String(L.r || 350), cam: shot.cam.join(','), mm: String(shot.mm || 28), t: String(shot.t ?? 15.5), traffic: '0' });
  if (debug) p.set('debug', '1');
  return 'index.html?' + p.toString();
}

/** 圖檔路徑：public/build-log/<地標>/<步驟>-<機位>.jpg */
export const shotFile = (L, step, shot) => `build-log/${L.id}/${step.id}-${shot.id}.jpg`;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** 資料檢查：回傳問題清單（空陣列＝通過） */
export function validateLog(log) {
  const out = [], ids = new Set();
  for (const L of log.landmarks || []) {
    const at = `地標 ${L.id}`;
    if (!L.id || ids.has(L.id)) out.push(`${at}：id 缺少或重複`); ids.add(L.id);
    if (!L.name || !L.place) out.push(`${at}：缺 name 或 place`);
    if (!L.shots?.length) out.push(`${at}：至少要一個機位`);
    for (const s of L.shots || []) {
      if (!s.id || !s.name) out.push(`${at}：機位缺 id 或 name`);
      if (!Array.isArray(s.cam) || s.cam.length !== 6 || !s.cam.every(Number.isFinite)) out.push(`${at} 機位 ${s.id}：cam 要 6 個數字（相機 xyz、看向 xyz）`);
      if (s.mm != null && !(s.mm >= 14 && s.mm <= 135)) out.push(`${at} 機位 ${s.id}：焦距要在 14–135 mm`);
    }
    if (!L.steps?.length) out.push(`${at}：至少要一步`);
    let prev = '';
    const sids = new Set();
    for (const s of L.steps || []) {
      if (!s.id || sids.has(s.id)) out.push(`${at}：步驟 id 缺少或重複`); sids.add(s.id);
      if (!ISO.test(s.date || '')) out.push(`${at} ${s.id}：日期格式 YYYY-MM-DD`);
      if (s.date < prev) out.push(`${at} ${s.id}：步驟要依日期排序`); prev = s.date || prev;
      if (!s.title || !s.note) out.push(`${at} ${s.id}：缺標題或說明`);
      if (!/^[0-9a-f]{7,40}$|^work$/.test(s.ref || '')) out.push(`${at} ${s.id}：ref 要是 git commit（或 work）`);
      if (!['A', 'B', 'C'].includes(s.grade)) out.push(`${at} ${s.id}：grade 要是 A／B／C`);
    }
  }
  const seen = new Set();
  for (const b of log.backlog?.items || []) {
    if (!b.place || !b.name || !b.why) out.push(`待升級 ${b.place || b.name}：缺 place、name 或 why`);
    if (![1, 2, 3].includes(b.tier)) out.push(`待升級 ${b.place}：tier 要是 1–3`);
    if (seen.has(b.place)) out.push(`待升級 ${b.place}：重複`); seen.add(b.place);
  }
  return out;
}

/** 效能關卡：每個地標最新一步的每個機位，面數／繪圖次數要在預算內（預算同 public/data/scene-qa.json） */
export function budgetReport(log, index, budget = { tris: 1500000, calls: 1500 }) {
  const rows = [];
  for (const L of log.landmarks || []) {
    const last = L.steps[L.steps.length - 1];
    for (const sh of L.shots) {
      const m = index?.[L.id]?.[`${last.id}/${sh.id}`];
      rows.push({ landmark: L.id, step: last.id, shot: sh.id, have: !!m, tris: m?.tris, calls: m?.calls, ok: !!m && m.tris <= budget.tris && m.calls <= budget.calls });
    }
  }
  return rows;
}

/** 每步和上一步比：面數變化（給網頁顯示「這一步多了多少面」） */
export function stepDeltas(L, index, shotId) {
  let prev = null;
  return L.steps.map(s => {
    const m = index?.[L.id]?.[`${s.id}/${shotId}`];
    const d = m && prev ? m.tris - prev.tris : null; if (m) prev = m;
    return { step: s.id, tris: m?.tris ?? null, delta: d };
  });
}
