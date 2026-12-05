// 全站共用的三個名詞與數字（2026-12-01 統一；2026-12-05 改名今昔時光／全臺街景）：
//   今昔時光：scene-registry.json 裡 status=live 的景點，可拖時間軸看不同年代
//   全臺街景：places-101.json 的地點，用 OpenStreetMap 自動生成今日街景
//   年代記故事：chronicle.json 的每一則故事
// 頁面上的數字一律用 siteCounts() 算，不要自己數。tests/terms.test.mjs 檢查各頁用的是這些詞。
export const TERMS = { scene3d: '今昔時光', street: '全臺街景', story: '年代記故事' };

/** registry、places、chronicle 都可省略（各自算得到的就算） */
export function siteCounts({ registry, places, chronicle } = {}) {
  const scenes = registry?.scenes || [];
  return {
    scene3d: scenes.filter(s => s.status === 'live').length,
    planned: scenes.filter(s => s.status !== 'live').length,
    street: (places?.places || places || []).length,
    story: (chronicle?.stories || chronicle || []).length,
  };
}

/** 瀏覽器用：一次讀齊三份清單（讀不到的當 0） */
export async function loadSiteCounts(base = document.baseURI) {
  const get = f => fetch(new URL('data/' + f, base)).then(r => r.ok ? r.json() : null).catch(() => null);
  const [registry, places] = await Promise.all([get('scene-registry.json'), get('places-101.json')]);
  return siteCounts({ registry, places });
}
