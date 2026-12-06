// 遊戲邀請：讓網站其他頁面順手邀人玩時光走讀（說明 docs/game.md「到處都能玩到」）。
// 給今昔時空用：3D 街景、首頁「今天」、年代記、圖鑑各加一行就能放邀請。
//   import { mountInvite, mountMission } from './src/game/invites.js';
//   mountInvite(某個容器, { place: 'beimen' });          // 或 { building: 'taipei-beimen' }、{ story: 'three-line-road' }
//   mountMission(某個容器);                               // 今日任務卡片
// 資料：public/data/game/invites.json（地點 → 哪個遊戲、哪隻鬼、一句台詞）、yokai-taipei.json（鬼的名字與位置）。
// 上半部是純函式（Node 可測），下半部是畫面（自帶樣式，不需要另外的 CSS）。
import { makeRng, dailyLuck } from '../shared/seed.js';

export const INVITES_URL = 'data/game/invites.json';
export const YOKAI_URL = 'data/game/yokai-taipei.json';
export const MISSION_KEY = 'tw-mission-v1';

/** 依 3D 地點、建物或故事找到邀請（別名是字串時，指向 places 裡的另一筆） */
export function resolveInvite(inv, { place, building, story } = {}) {
  const pick = (table, key) => { let v = table?.[key]; if (typeof v === 'string') v = inv.places[v]; return v || null; };
  return (place && pick(inv.places, place)) || (building && pick(inv.buildings, building)) || (story && pick(inv.stories, story)) || null;
}

/** 邀請 → 站內網址（相對網站根目錄） */
export function inviteHref(e) {
  if (!e) return null;
  return e.game === 'yokai' ? './game.html#yokai&at=' + encodeURIComponent(e.at) : './game.html';
}

/** 解析遊戲網址的 hash：#yokai&at=beimen → { mode: 'yokai', at: 'beimen' } */
export function parseGameHash(hash) {
  const [mode, ...rest] = String(hash || '').replace(/^#/, '').split('&');
  const q = new URLSearchParams(rest.join('&'));
  return { mode, at: q.get('at') || null };
}

const dayOf = t => dailyLuck(new Date(t));

/** 邀請的現況：那隻鬼收了沒、臺北府城還剩幾隻地點鬼 */
export function inviteState(e, yokai, ysave = {}) {
  const caught = ysave.caught || {}, land = yokai.spirits;
  const g = e?.game === 'yokai' ? land.find(s => s.id === e.at) : null;
  return { spirit: g, caught: !!(g && caught[g.id]), left: land.filter(s => !caught[s.id]).length, total: land.length };
}

/**
 * 今日任務：每天依日期挑一個（還沒收的地點鬼優先，偶爾是街頭鬼數量或臺中驛）。
 * gsave：時光走讀存檔（tw-game-v1），ysave：夜巡存檔（tw-yokai-v1），mstore：任務紀錄（tw-mission-v1）
 */
export function todayMission({ inv, yokai, ysave = {}, gsave = {}, mstore = {}, date = new Date() }) {
  const luck = dailyLuck(date), r = makeRng('mission|' + luck), caught = ysave.caught || {}, M = inv.missions;
  const land = yokai.spirits.filter(s => !caught[s.id]);
  const roll = r();
  let m;
  if (land.length && roll < 0.6) {
    const g = land[Math.floor(r() * land.length)];
    m = { id: 'yk-' + g.id, title: M.yokaiTitle.replace('{place}', g.where || '臺北府城').replace('{name}', g.name), href: './game.html#yokai&at=' + encodeURIComponent(g.id), done: !!caught[g.id] && dayOf(caught[g.id]) === luck, say: g.say };
  } else if (roll < 0.85 || !land.length) {
    const n = Object.entries(caught).filter(([id, t]) => id.startsWith('st-') && dayOf(t) === luck).length;
    m = { id: 'yk-street', title: M.streetTitle.replace('{n}', M.streetCount), href: './game.html#yokai', done: n >= M.streetCount, progress: [Math.min(n, M.streetCount), M.streetCount] };
  } else {
    m = { id: 'tc-today', title: M.taichungTitle, href: './game.html', done: !!gsave.days?.[luck] };
  }
  const days = { ...(mstore.days || {}) };
  if (m.done) days[luck] = m.id;
  return { ...m, luck, days, streak: streak(days, date) };
}

/** 連續完成幾天（今天還沒完成時，從昨天往回算） */
export function streak(days, date = new Date()) {
  const d = new Date(date); let n = 0;
  if (!days[dailyLuck(d)]) d.setDate(d.getDate() - 1);
  while (days[dailyLuck(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

// ───────── 畫面（瀏覽器） ─────────
const esc = s => String(s ?? '').replace(/[&<>"']/g, k => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[k]));
const read = (k, store = globalThis.localStorage) => { try { return JSON.parse(store?.getItem(k) || '{}') || {}; } catch { return {}; } };
let cache = null;
const load = () => cache ||= Promise.all([INVITES_URL, YOKAI_URL].map(u => fetch(new URL(u, document.baseURI)).then(r => r.json())));
const CHIP = 'display:flex;gap:10px;align-items:center;margin:8px 0;padding:10px 12px;border-radius:12px;background:#1f2a55;color:#fffdf5;text-decoration:none;font:14px/1.5 "PingFang TC","Microsoft JhengHei","Noto Sans TC",sans-serif;box-shadow:0 2px 0 #141a38';
const SEAL = 'flex:none;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:#f7d748;color:#3a2e28;font:700 20px Georgia,"Noto Serif TC",serif';
const GO = 'flex:none;font-size:12px;background:#f7d748;color:#3a2e28;padding:2px 9px;border-radius:9px;white-space:nowrap';

/** 在容器裡放一個「這裡有一隻鬼」的邀請；這個地點沒有遊戲就什麼都不放。回傳 a 元素或 null */
export async function mountInvite(el, where) {
  if (!el) return null;
  try {
    const [inv, yokai] = await load(), e = resolveInvite(inv, where); if (!e) return null;
    const s = inviteState(e, yokai, read('tw-yokai-v1'));
    const a = document.createElement('a'); a.href = inviteHref(e); a.className = 'game-invite'; a.style.cssText = CHIP;
    const head = s.spirit ? (s.caught ? `已收服「${s.spirit.name}」✓　臺北府城還有 ${s.left} 隻地點鬼` : `這裡有一隻年代殘影：「${s.spirit.name}」`) : '時光走讀：在這裡玩找不同';
    a.innerHTML = `<b style="${SEAL}" aria-hidden="true">${e.game === 'yokai' ? '伏' : '走'}</b><span style="flex:1"><strong>${esc(head)}</strong><small style="display:block;opacity:.85">${esc(e.line)}</small></span><em style="${GO};font-style:normal">${e.game === 'yokai' ? (s.caught ? '繼續夜巡 →' : '去夜巡 →') : '去玩 →'}</em>`;
    el.append(a); return a;
  } catch { return null; }
}

/** 在容器裡放今日任務卡片（完成會記連續天數）。回傳 a 元素或 null */
export async function mountMission(el, { date = new Date() } = {}) {
  if (!el) return null;
  try {
    const [inv, yokai] = await load(), mstore = read(MISSION_KEY);
    const m = todayMission({ inv, yokai, ysave: read('tw-yokai-v1'), gsave: read('tw-game-v1'), mstore, date });
    if (m.done && !mstore.days?.[m.luck]) try { localStorage.setItem(MISSION_KEY, JSON.stringify({ days: m.days })); } catch { }
    const a = document.createElement('a'); a.href = m.href; a.className = 'game-mission'; a.style.cssText = CHIP + (m.done ? ';background:#3f6b4f' : '');
    a.innerHTML = `<b style="${SEAL}" aria-hidden="true">${m.done ? '✓' : '今'}</b><span style="flex:1"><small style="display:block;opacity:.85">今日任務${m.streak ? `・連續 ${m.streak} 天` : ''}</small><strong>${esc(m.title)}</strong>${m.progress ? `<small style="opacity:.85">（${m.progress[0]}／${m.progress[1]}）</small>` : ''}</span><em style="${GO};font-style:normal">${m.done ? '完成了' : '出發 →'}</em>`;
    el.append(a); return a;
  } catch { return null; }
}
