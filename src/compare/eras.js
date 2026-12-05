// 對照頁的年代說明直接取自各 3D 場景自己的年代資料，不另抄一份。
// compare.json 的 `text` 指定來源；年代的 `scene` 是該資料裡的年代 id。資料檔也可用 name／story 覆寫。
import { ERAS as TAINAN } from '../tainan/eras.js';
import { ERAS as ANPING } from '../anping/eras.js';
import { ERAS as YUANSHAN } from '../yuanshan/eras.js';
import { ERAS as CHANGHUA } from '../changhua/eras.js';
import { ERAS as KEELUNG } from '../keelung/eras.js';
import { DATA as LEGACY } from '../shared/legacy-eras.js';

const norm = e => e && ({
  year: e.year, name: e.name || e.title || '', short: e.short || '', story: e.story || e.text || e.note || '',
  evidence: e.evidence || [], source: e.source || null,
});

function loadScript(src) {
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('讀不到 ' + src)); document.head.append(s); });
}

// 回傳 { [年代 id]: { year, name, short, story, evidence, source } }
export async function eraTexts(scene) {
  const src = scene.text || '', out = {};
  let list = null;
  if (src === 'tainan') list = TAINAN;
  else if (src === 'anping') list = ANPING;
  else if (src === 'yuanshan') list = YUANSHAN;
  else if (src === 'changhua') list = CHANGHUA;
  else if (src === 'keelung') list = KEELUNG;
  else if (src.startsWith('era:')) list = (await (await fetch(`data/eras/${src.slice(4)}.json`)).json()).eras;
  else if (src === 'legacy') {
    const d = LEGACY[scene.place] || {}, past = d.past, now = d.now;
    if (past) out.past = { ...norm(past), year: '昔' }; if (now) out.now = { ...norm(now), year: '今' };
  } else if (src === 'taipei-generations') {
    if (!window.TAIPEI_GENERATIONS) await loadScript('taipei-generations.js');
    window.TAIPEI_GENERATIONS.forEach((r, i) => { out[String(i + 1)] = { ...norm({ ...r, story: r.note, short: r.short }), period: r.period, source: r.source ? { label: '查看史料', url: r.source } : null }; });
  }
  if (list) for (const e of list) out[e.id] = norm(e);
  // 以 compare.json 年代 id 為鍵；資料檔可覆寫
  const res = {};
  for (const e of scene.eras) {
    const t = out[e.scene] || out[e.id] || {};
    res[e.id] = { ...t, ...(e.year && { year: e.year }), ...(e.name && { name: e.name }), ...(e.story && { story: e.story }) };
  }
  return res;
}
