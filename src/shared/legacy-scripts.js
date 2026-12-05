// 載入 public/ 裡 app.js 街景引擎用的一般 <script>（建物建構函式掛在 window 上，都收 T＝three 命名空間當參數）。
// 片場（src/studio/legacy.js）與地點共用資產（src/sites/）共用這支：同一支腳本只載一次。
import * as THREE from 'three';

const loaded = new Map();
const one = src => {
  if (!loaded.has(src)) loaded.set(src, new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.async = false; s.onload = res; s.onerror = () => { loaded.delete(src); rej(new Error('載入失敗 ' + src)); }; document.head.append(s); }));
  return loaded.get(src);
};
// async=false：同時下載、依清單順序執行。少數腳本在載入時用全域 THREE（surfaces.js），先掛上。
export function loadScripts(files) {
  if (!window.THREE) window.THREE = THREE;
  // shophouse.js 用目前街區地圖找「面向道路的那一面」；沒有地圖時給一張空的（片場另設 __studioMap）
  if (!window.activeMap) window.activeMap = () => window.__studioMap || { roads: [], buildings: [] };
  return Promise.all(files.map(one)).then(() => window);
}
