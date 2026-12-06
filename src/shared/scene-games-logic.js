// 3D 現場任務的純邏輯（Node 可測）；畫面在 scene-games.js。說明 docs/scene-games.md。
import { eraLabel } from '../game/logic.js';

/** 這個地點的現場任務與完成狀態。done：tw-game-v1 的 done；stamps：tw-stamps-v1；wonders：wonders.json 這個地點的章 */
export function sceneTasks(level, cfg = {}, { done = {}, stamps = {}, wonders = [] } = {}) {
  const seals = cfg.seals || {}, list = [];
  for (const d of level?.diffs || []) list.push({ type: 'diff', id: d.id, title: d.title, sub: `找不同・${eraLabel(d.from)} → ${eraLabel(d.to)}・${d.spots.length} 處`, seal: seals[d.id] || d.title[0], year: d.to, done: !!done[d.id] });
  if (level?.quiz) {
    const host = (level.guides || []).find(g => g.id === level.quiz.host);
    list.push({ type: 'quiz', id: level.quiz.id, title: host ? `${host.name}的問題` : '時代人物問答', sub: `問答・${level.quiz.items.length} 題答對 ${level.quiz.pass} 題`, seal: seals[level.quiz.id] || '答', done: !!done[level.quiz.id] });
  }
  if (level?.hunt && wonders.length) {
    const got = wonders.filter(s => stamps[s.id]).length;
    list.push({ type: 'hunt', id: 'hunt', title: '在 3D 裡找章', sub: `找章・在畫面裡點點看（${got}／${wonders.length}）`, seal: seals.hunt || '章', year: level.hunt.year, progress: [got, wonders.length], done: !!done.hunt || got === wonders.length });
  }
  return list;
}

/** 完成度 */
export const progressOf = tasks => { const got = tasks.filter(t => t.done).length; return { got, total: tasks.length, all: tasks.length > 0 && got === tasks.length }; };

/** 年代 id（'1960'）→ 場景年代的索引；找不到回 -1 */
export function eraIndexOf(eras = [], year) {
  const y = String(year ?? '');
  let i = eras.findIndex(e => String(e?.id ?? '') === y);
  if (i < 0) i = eras.findIndex(e => String(e?.year ?? '') === y);
  return i;
}

