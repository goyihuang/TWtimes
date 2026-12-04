// 建造日誌固定機位拍照：同一個地標、同一組機位（public/data/build-log.json 的 shots），每次升級拍一輪。
// 可以回到 git 舊版本補拍（--ref），所以「升級前」的樣子也拍得到。
//
// 用法（在 repo 根目錄）：
//   node tools/build-log/capture.mjs --landmark=taipei-101 --step=s4-model        拍某一步（用該步登記的 git 版本）
//   node tools/build-log/capture.mjs --landmark=taipei-101 --all                   每一步都拍（補齊歷史）
//   node tools/build-log/capture.mjs --landmark=taipei-101 --step=s6-xxx --ref=work 用目前工作目錄（還沒 commit 的改動）拍
//   --osm=<景點id>=<檔案>  街區資料用本機檔（雲端連不到網站時；預設讀 public/data/osm/<id>.json，沒有就讓頁面自己查 Overpass）
//   --shot=hero,street   只拍某幾個機位
//   --size=1280x720       截圖大小（預設 1280×720，16:9 可直接當社群素材）
// 產出：public/build-log/<地標>/<步驟>-<機位>.jpg，以及 public/build-log/index.json（每張的面數、繪圖次數、建物數，給效能關卡與網頁用）。
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { stepUrl } from '../../src/buildlog/log.js';
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const args = process.argv.slice(2), opt = (k, d) => args.find(a => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=') ?? d;
const LOG = JSON.parse(readFileSync(join(ROOT, 'public/data/build-log.json'), 'utf8'));
const L = LOG.landmarks.find(l => l.id === opt('landmark'));
if (!L) { console.error('找不到地標，--landmark= 可用：' + LOG.landmarks.map(l => l.id).join('、')); process.exit(1); }
const steps = args.includes('--all') ? L.steps : L.steps.filter(s => s.id === opt('step'));
if (!steps.length) { console.error('找不到步驟，--step= 可用：' + L.steps.map(s => s.id).join('、')); process.exit(1); }
const [W, H] = opt('size', '1280x720').split('x').map(Number);
const osmFiles = Object.fromEntries(args.filter(a => a.startsWith('--osm=')).map(a => a.slice(6).split('=')));
const osmFile = osmFiles[L.place] || (existsSync(join(ROOT, `public/data/osm/${L.place}.json`)) ? join(ROOT, `public/data/osm/${L.place}.json`) : null);
const outDir = join(ROOT, 'public/build-log', L.id); mkdirSync(outDir, { recursive: true });
const indexFile = join(ROOT, 'public/build-log/index.json');
const index = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : {};

/** 準備某個 git 版本的網站目錄：work＝目前目錄；其他就 git worktree 到暫存資料夾，node_modules 共用 */
function checkout(ref) {
  if (ref === 'work') return { dir: ROOT, sha: 'work', done() { } };
  const sha = execFileSync('git', ['rev-parse', '--short', ref + '^{commit}'], { cwd: ROOT }).toString().trim();
  const dir = join(tmpdir(), `twtimes-buildlog-${sha}`);
  if (!existsSync(dir)) execFileSync('git', ['worktree', 'add', '--detach', dir, sha], { cwd: ROOT, stdio: 'ignore' });
  if (!existsSync(join(dir, 'node_modules'))) symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'), 'dir');
  return { dir, sha, done() { try { execFileSync('git', ['worktree', 'remove', '--force', dir], { cwd: ROOT, stdio: 'ignore' }); } catch { rmSync(dir, { recursive: true, force: true }); } } };
}
/** 在該目錄開 vite 開發伺服器，回傳網址 */
async function serve(dir, port) {
  const p = spawn(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: dir, stdio: 'ignore' });
  const url = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 120; i++) { try { if ((await fetch(url)).ok) return { url, stop: () => p.kill() }; } catch { } await new Promise(r => setTimeout(r, 500)); }
  p.kill(); throw new Error('vite 沒有啟動');
}

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let port = 5600;
for (const step of steps) {
  const ref = opt('ref', step.ref);
  const co = checkout(ref), srv = await serve(co.dir, port++);
  console.log(`▶ ${L.name}・${step.title}（${co.sha}）`);
  try {
    for (const shot of L.shots.filter(s => !opt('shot') || opt('shot').split(',').includes(s.id))) {
      const page = await browser.newPage({ viewport: { width: W, height: H } });
      page.on('pageerror', e => console.log('  [頁面錯誤]', e.message));
      if (osmFile) await page.route(`**/data/osm/${L.place}.json`, r => r.fulfill({ status: 200, contentType: 'application/json', body: readFileSync(osmFile, 'utf8') }));
      // 外部網路（字型、Overpass…）一律擋掉：截圖只靠本機資料，結果才穩定
      await page.route(u => !/^http:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
      await page.goto(new URL(stepUrl(L, shot, { debug: true }), srv.url).href, { waitUntil: 'load', timeout: 120000 });
      await page.waitForFunction(() => window.__streetscape?.street?.() && window.streetscape?.post, null, { timeout: 240000, polling: 500 });
      // 鏡頭直接擺（不受軌道控制「不能低於目標」的限制，街口仰望才拍得到；舊版本也通用）
      await page.evaluate(({ cam, mm }) => {
        document.body.classList.add('clean-view');
        const { camera, controls } = window.__streetscape;
        controls.maxPolarAngle = Math.PI * 0.98; controls.minDistance = 0.1;
        camera.position.set(cam[0], cam[1], cam[2]); controls.target.set(cam[3], cam[4], cam[5]);
        camera.fov = 2 * Math.atan(12 / mm) * 180 / Math.PI; camera.updateProjectionMatrix(); controls.update();
      }, { cam: shot.cam, mm: shot.mm || 28 });
      await page.waitForTimeout(2500);   // 等環境反射、陰影
      const shotData = await page.evaluate(({ w, h }) => {
        const s = window.streetscape, r = s.renderer, info = r.info;
        const st = window.__streetscape.street().stats;
        info.autoReset = false; info.reset(); r.render(s.scene, s.camera); const tris = info.render.triangles, calls = info.render.calls; info.autoReset = true;
        s.post.composer.render(0);
        const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(r.domElement, 0, 0, w, h);
        return { url: c.toDataURL('image/jpeg', 0.84), tris, calls, buildings: st.buildings, landmarks: (st.landmarks || []).map(l => l.id || l.name) };
      }, { w: W, h: H });
      const file = `${step.id}-${shot.id}.jpg`;
      writeFileSync(join(outDir, file), Buffer.from(shotData.url.split(',')[1], 'base64'));
      (index[L.id] ||= {})[`${step.id}/${shot.id}`] = { file: `build-log/${L.id}/${file}`, sha: co.sha, tris: shotData.tris, calls: shotData.calls, buildings: shotData.buildings, landmarks: shotData.landmarks, at: new Date().toISOString().slice(0, 10) };
      console.log(`  ${shot.name}：${shotData.tris.toLocaleString('en')} 面、${shotData.calls} 次繪圖、${shotData.buildings} 棟${shotData.landmarks.length ? '、地標 ' + shotData.landmarks.join('/') : ''}`);
      await page.close();
    }
  } finally { srv.stop(); co.done(); }
}
await browser.close();
writeFileSync(indexFile, JSON.stringify(index, null, 1) + '\n');
console.log('完成：' + outDir);
