// 產生 public/legacy-landmarks.js：舊街景引擎（public/app.js）各地點的定位點。
// 城市圖資改成按需載入後（index.html loadLegacyCity），app.js 開場就要知道所有城市的地點位置，
// 所以把五份圖資裡的 landmarks 抽成這個小檔（幾 KB）。改了任何城市圖資就重跑：node tools/maps/legacy-landmarks.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

// 順序要和 app.js 的 places 對得上（臺中 3、彰化 2、臺北車站 1、高雄 1、臺北府城 5、大稻埕 1）
export const ORDER = [['GEODATA', 'geodata.js'], ['CHANGHUA', 'changhua-map.js'], ['TAIPEI', 'taipei-map.js'], ['KAOHSIUNG', 'kaohsiung-map.js'], ['TAIPEICITY', 'taipeicity-map.js'], ['DADAOCHENG', 'dadaocheng-map.js']];

export function collect(read = (f) => readFileSync(new URL('../../public/' + f, import.meta.url), 'utf8')) {
  const ctx = { window: {} };
  for (const [, file] of ORDER) vm.runInNewContext(read(file), ctx);
  return ORDER.flatMap(([k]) => ctx.window[k]?.landmarks || []);
}

export const render = (list) => '// 由 tools/maps/legacy-landmarks.mjs 產生，請勿手改。OpenStreetMap contributors, ODbL 1.0。\nwindow.LEGACY_LANDMARKS=' + JSON.stringify(list) + ';\n';

if (import.meta.url === `file://${process.argv[1]}`) {
  const list = collect();
  writeFileSync(new URL('../../public/legacy-landmarks.js', import.meta.url), render(list));
  console.log(`legacy-landmarks.js：${list.length} 個地點`);
}
