// 故事頁「捲動穿越年代」影片：從 3D 場景逐格算出一鏡到底的飛行，鏡頭由高空滑到人眼高度，途中依序長出每個年代。
// 用法：npm run build && npx vite preview --port 4173 &
//       node tools/story/render-flight.mjs taichung-station [--frames 180] [--test]
// 輸出：public/story/<id>/flight.mp4（桌機 16:9）、flight-tall.mp4（手機 9:16）、poster.jpg、poster-tall.jpg；
//       flights.json 有 hero 時另出 hero.mp4＋hero.jpg（影片頁頂部背景，中段來回播）
// 需要 ffmpeg。影片每 4 格一個關鍵格，捲動時跳格才會順。
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const args = process.argv.slice(2);
const id = args.find(a => !a.startsWith('--')) || 'taichung-station';
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? Number(args[i + 1]) : d; };
const TEST = args.includes('--test');
const FRAMES = TEST ? 6 : opt('frames', 240);
const BASE = process.env.BASE || 'http://localhost:4173/';
const { flights } = JSON.parse(readFileSync('tools/story/flights.json', 'utf8'));
const F = flights[id]; if (!F) throw Error('tools/story/flights.json 沒有 ' + id);

const out = `public/story/${id}`; mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const CLEAN = `#stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:2147483000!important;margin:0!important;border-radius:0!important;aspect-ratio:auto!important;max-height:none!important}
body *{visibility:hidden!important}#stage,#stage>canvas{visibility:visible!important}`;

for (const [tag, W, H, path] of [['', 1280, 720, F.path], ['-tall', 540, 960, F.pathTall || F.path]]) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.log('頁面錯誤', e.message));
  await page.goto(new URL(F.url, BASE).href, { waitUntil: 'load' });
  await page.waitForFunction(() => window.stationScene || window.tainan || (document.getElementById('loading')?.hidden && window.streetAtlas?.ready), null, { timeout: 180000 });
  await page.addStyleTag({ content: CLEAN });
  await page.evaluate(() => dispatchEvent(new Event('resize')));
  await page.waitForTimeout(3000);
  // 停掉場景自己的動畫迴圈，改由這裡逐格決定年代進度與鏡頭
  await page.evaluate(() => { (window.stationScene || window.tainan)?.renderer.setAnimationLoop(null); window.requestAnimationFrame = () => 0; });
  await page.waitForTimeout(500);
  const dir = join(tmpdir(), `flight-${id}${tag}`); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir);
  const t0 = Date.now();
  for (let i = 0; i < FRAMES; i++) {
    const u = FRAMES === 1 ? 0 : i / (FRAMES - 1);
    const data = await page.evaluate(({ u, path, eras, hold }) => {
      // 臺中驛等 app.js 場景用 window.streetAtlas；臺南驛（src/tainan）用 window.tainan，介面不同
      const a = window.stationScene || window.tainan || window.streetAtlas, T = a.THREE || window.THREE, cam = a.camera, r = a.renderer;
      // 年代：n 個年代 n-1 段，每段先停留 hold，再長出下一個年代
      const segs = eras - 1, s = Math.min(segs - 1, Math.floor(u * segs)), lk = u * segs - s;
      const k = lk < hold ? 0 : (lk - hold) / (1 - hold);
      (a.scrubTc || a.scrub)(s, s + 1, Math.min(1, k * 1.0001));
      // 鏡頭：Catmull-Rom 穿過各航點，速度兩端放慢
      const e = u * u * (3 - 2 * u);
      const pts = path.map(p => new T.Vector3(...p.eye)), tgs = path.map(p => new T.Vector3(...p.look));
      const eye = new T.CatmullRomCurve3(pts, false, 'centripetal').getPoint(e);
      const look = new T.CatmullRomCurve3(tgs, false, 'centripetal').getPoint(e);
      cam.fov = path[0].fov + (path[path.length - 1].fov - path[0].fov) * e;
      // 高空時霧要淡，不然整片灰白；降到人眼高度回到場景原本的霧
      const fog = a.scene.fog; if (fog) { window.__fog0 ??= fog.density; fog.density = window.__fog0 * Math.min(1, Math.max(0.3, 40 / eye.y)); }
      cam.position.copy(eye); cam.lookAt(look); cam.near = Math.min(8, Math.max(.3, eye.y * .04)); cam.updateProjectionMatrix();
      if (a.post) { a.post.grade.uniforms.uFade.value = 0; a.post.composer.render(0); } else r.render(a.scene, cam);
      return r.domElement.toDataURL('image/jpeg', 0.92);
    }, { u, path, eras: F.eras, hold: F.hold ?? 0.35 });
    writeFileSync(join(dir, String(i).padStart(4, '0') + '.jpg'), Buffer.from(data.split(',')[1], 'base64'));
    if (i % 10 === 0) console.log(`${tag || 'wide'} ${i + 1}/${FRAMES}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  await page.close();
  const mp4 = `${out}/flight${tag}.mp4`;
  // 30fps、每 4 格一個關鍵格、無聲、faststart：捲動跳格順、檔案小
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', join(dir, '%04d.jpg'),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'slow', '-crf', String(F.crf ?? 26), '-g', '4', '-keyint_min', '4', '-sc_threshold', '0',
    '-movflags', '+faststart', '-an', mp4]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(dir, '0000.jpg'), '-q:v', '5', `${out}/poster${tag}.jpg`]);
  // 影片頁頂部的背景：取中段來回播（往前再倒回，接縫不跳），960 寬、24fps、無聲，檔案小
  if (!tag && F.hero) {
    const [a, b] = F.hero.map(x => Math.round(x * (FRAMES - 1)));
    const flt = `[0:v]trim=start_frame=${a}:end_frame=${b},setpts=PTS-STARTPTS,scale=960:-2,split[f][r];[r]reverse[rv];[f][rv]concat=n=2:v=1[o]`;
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '24', '-i', join(dir, '%04d.jpg'), '-filter_complex', flt, '-map', '[o]',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'slow', '-crf', '30', '-movflags', '+faststart', '-an', `${out}/hero.mp4`]);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(dir, String(a).padStart(4, '0') + '.jpg'), '-vf', 'scale=1280:-2', '-q:v', '5', `${out}/hero.jpg`]);
  }
  if (TEST) execFileSync('cp', ['-r', dir, `/tmp/claude-0/s/test${tag}`]);
  console.log('完成', mp4);
}
await browser.close();
