// 景點效能預算：網址加 ?qa=1，畫面左下角即時顯示這一張的面數、繪圖次數、每張毫秒，和預算比（綠＝OK、黃＝超過八成、紅＝超過）。
// 預算在 public/data/scene-qa.json 的 budget（default ＋ scenes.<景點 id> 覆寫）。量測方式見 frame-probe.js；說明 docs/scene-qa.md。
// tools/qa/scene-budget.mjs 用同一套量測逐景點、逐年代跑一遍。
import { installFrameProbe, summarize } from './frame-probe.js';
import { budgetFor, budgetCheck } from './scene-qa.js';
import { currentScene } from './registry.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** 目前景點的預算鍵：scene-registry 的 id，找不到就用 place */
export function sceneKey(scenes, search) {
  const s = currentScene(scenes || [], search);
  return s?.id || new URLSearchParams(search).get('place') || 'home';
}

export async function mountBudgetHud({ win = window, base = new URL('./', win.location.href) } = {}) {
  const probe = installFrameProbe(win);
  const get = p => fetch(new URL(p, base)).then(r => r.json()).catch(() => null);
  const [cfg, reg] = await Promise.all([get('data/scene-qa.json'), get('data/scene-registry.json')]);
  const key = sceneKey(reg?.scenes, win.location.search), budget = budgetFor(cfg?.budget, key);
  win.__sceneBudget = () => ({ key, budget, now: summarize(probe.frames) });
  const doc = win.document, box = doc.createElement('aside');
  box.className = 'qa-hud'; box.setAttribute('aria-live', 'off');
  box.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;background:rgba(29,49,41,.9);color:#fffdf5;font:12px/1.45 var(--sans,sans-serif);padding:7px 10px;border-radius:3px;min-width:210px;pointer-events:none;box-shadow:0 2px 8px #0004';
  doc.body.append(box);
  const col = ok => ok === true ? '#9fd3a8' : ok === 'warn' ? '#f2cf72' : '#ff8f7a';
  const paint = () => {
    const m = summarize(probe.frames, { last: 30 });
    const checks = m ? budgetCheck(m, budget) : [];
    box.innerHTML = `<b style="font-family:var(--serif,serif)">效能預算</b> <span style="opacity:.7">${esc(key)}</span>`
      + (m ? checks.map(c => `<div><span style="color:${col(c.ok)}">●</span> ${esc(c.label)}　${esc(c.detail)}</div>`).join('') : '<div style="opacity:.7">等待畫面…</div>')
      + '<div style="opacity:.6;font-size:11px">最近 30 張：面數取最大、毫秒取中位數</div>';
  };
  paint(); win.setInterval(paint, 700);
  return { key, budget };
}
