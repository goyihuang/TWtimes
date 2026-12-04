// 讀 public/data/scene-qa.json 的年代場景規則；groupsFrom 的資料檔（例：taipei-station 借 taipei-walls 的群組）合併兩份規則
import { readFileSync } from 'node:fs';
const cfg = JSON.parse(readFileSync(new URL('../../public/data/scene-qa.json', import.meta.url), 'utf8'));
export const qaConfig = cfg;
export function qaRules(id) {
  const def = JSON.parse(readFileSync(new URL(`../../public/data/eras/${id}.json`, import.meta.url), 'utf8'));
  const parts = [cfg.eras?.[id], def.groupsFrom && cfg.eras?.[def.groupsFrom]].filter(Boolean);
  const cat = k => parts.flatMap(p => p[k] || []);
  return { allow: cat('allow'), known: cat('known'), underground: cat('underground'), hanging: cat('hanging') };
}
