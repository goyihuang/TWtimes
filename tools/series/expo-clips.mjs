// 大稻埕「老好」聯展（2027/1）素材：同一組鏡位、每個年代各拍一支 16:9 運鏡片＋首幀／尾幀（乾淨畫面，不含按鈕與字）。
// 首幀可直接當可靈等 AI 影片的首尾幀；運鏡片可直接剪進展覽輪播或當 AI 影片的運鏡參考。
// 用法：npm run build && npx vite preview --port 4173 &
//       node tools/series/expo-clips.mjs [--shot=aerial,temple] [--era=1884,1930] [--stills] [--test]
//   --stills 只出首幀（快）；--test 每支只算 0.5 秒。
// 鏡位：tools/series/expo-shots.json（座標是大稻埕場景世界公尺；s＝沿迪化街中心線由南往北的距離）。
// 輸出：out/expo/<鏡位>/<年代>.mp4（1920×1080、30 fps、無聲）、<年代>-first.jpg、<年代>-last.jpg；out/expo/00_首幀總覽.jpg
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DIHUA } from '../maps/dadaocheng-osm.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const args = process.argv.slice(2), arg = k => args.find(a => a.startsWith(`--${k}=`))?.split('=')[1]?.split(',');
const STILLS = args.includes('--stills'), TEST = args.includes('--test');
const BASE = process.env.BASE || 'http://localhost:4173/';
const CFG = JSON.parse(readFileSync('tools/series/expo-shots.json', 'utf8'));
const shots = CFG.shots.filter(s => !arg('shot') || arg('shot').includes(s.id));
const eras = CFG.eras.filter(e => !arg('era') || arg('era').includes(e.year));
const OUT = resolve('out/expo'); mkdirSync(OUT, { recursive: true });
const FPS = 30, W = 1280, H = 720;

// 迪化街中心線上的點：s 沿線距離（南→北），side 往東（+）／西（−）偏移，y 高度
function onStreet(s, side = 0, y = 1.7) {
  let acc = 0;
  for (let i = 0; i < DIHUA.length - 1; i++) {
    const [ax, az] = DIHUA[i], [bx, bz] = DIHUA[i + 1], l = Math.hypot(bx - ax, bz - az);
    if (s <= acc + l || i === DIHUA.length - 2) { const t = (s - acc) / l, ux = (bx - ax) / l, uz = (bz - az) / l; return [ax + ux * l * t - uz * side, y, az + uz * l * t + ux * side]; }
    acc += l;
  }
}
const pt = p => Array.isArray(p) ? p : onStreet(p.s, p.side, p.y);
const ease = u => u * u * (3 - 2 * u);
function camAt(shot, u) {
  if (shot.orbit) { const o = shot.orbit, a = (o.from + (o.to - o.from) * ease(u)) * Math.PI / 180; return { eye: [o.center[0] + Math.sin(a) * o.radius, o.height, o.center[2] + Math.cos(a) * o.radius], look: o.center, fov: shot.fov }; }
  const k = ease(u), mix = (a, b) => a.map((v, i) => v + (b[i] - v) * k);
  return { eye: mix(pt(shot.from.eye), pt(shot.to.eye)), look: mix(pt(shot.from.look), pt(shot.to.look)), fov: shot.fov };
}

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const CLEAN = `#stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:2147483000!important;margin:0!important;border-radius:0!important;aspect-ratio:auto!important;max-height:none!important}
body *{visibility:hidden!important}#stage,#stage>canvas{visibility:visible!important}`;
async function open(era, w, h) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.log('頁面錯誤', e.message));
  await page.goto(new URL(`./?place=dadaocheng&year=${era.year}&w=clear&t=${era.t ?? CFG.t}`, BASE).href, { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('loading')?.hidden && window.streetAtlas, null, { timeout: 180000 });
  await page.addStyleTag({ content: CLEAN });
  await page.evaluate(() => dispatchEvent(new Event('resize')));
  await page.waitForTimeout(4000);
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
  await page.waitForTimeout(300);
  return page;
}
const shoot = (page, cam, time) => page.evaluate(({ cam, time }) => {
  const a = window.streetAtlas, T = window.THREE, c = a.camera, r = a.renderer;
  window.eraSceneTick?.(time);
  c.position.set(...cam.eye); c.up.set(0, 1, 0); c.lookAt(new T.Vector3(...cam.look)); c.fov = cam.fov; c.near = Math.min(8, Math.max(.2, cam.eye[1] * .02)); c.far = 20000; c.updateProjectionMatrix();
  const fog = a.scene.fog; if (fog && fog.density) { window.__fog0 ??= fog.density; fog.density = window.__fog0 * Math.min(1, Math.max(.15, 45 / cam.eye[1])); }
  if (a.post) { a.post.grade.uniforms.uFade.value = 0; a.post.composer.render(0); } else r.render(a.scene, c);
  return r.domElement.toDataURL('image/jpeg', .93);
}, { cam, time });
const save = (data, file) => writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));

for (const era of eras) {
  // 首幀、尾幀：直接用 1920×1080 算，畫質比較好
  const still = await open(era, 1920, 1080);
  for (const shot of shots) {
    if (shot.skip?.includes(era.year)) continue;
    const dir = join(OUT, shot.id); mkdirSync(dir, { recursive: true });
    save(await shoot(still, camAt(shot, 0), 0), join(dir, `${era.year}-first.jpg`));
    save(await shoot(still, camAt(shot, 1), shot.secs), join(dir, `${era.year}-last.jpg`));
    console.log('首尾幀', shot.id, era.year);
  }
  await still.close();
  if (STILLS) continue;
  const page = await open(era, W, H);
  for (const shot of shots) {
    if (shot.skip?.includes(era.year)) continue;
    const n = Math.round((TEST ? .5 : shot.secs) * FPS), work = join(tmpdir(), `expo-${shot.id}-${era.year}`);
    rmSync(work, { recursive: true, force: true }); mkdirSync(work, { recursive: true });
    const t0 = Date.now();
    for (let i = 0; i < n; i++) save(await shoot(page, camAt(shot, i / (n - 1)), i / FPS), join(work, String(i).padStart(4, '0') + '.jpg'));
    const mp4 = join(OUT, shot.id, `${era.year}.mp4`);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(work, '%04d.jpg'), '-vf', 'scale=1920:1080:flags=lanczos,setsar=1',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-crf', '18', '-movflags', '+faststart', mp4]);
    rmSync(work, { recursive: true, force: true });
    console.log('運鏡片', shot.id, era.year, `${n} 格`, `${((Date.now() - t0) / 1000).toFixed(0)} 秒`);
  }
  await page.close();
}
await browser.close();

// 首幀總覽：每列一個鏡位、每欄一個年代
const cols = CFG.eras.map(e => e.year), rows = CFG.shots.map(s => s.id), tiles = [];
for (const r of rows) for (const c of cols) tiles.push(join(OUT, r, `${c}-first.jpg`));
try {
  const inputs = tiles.flatMap(f => ['-i', f]);
  const lay = tiles.map((_, i) => `${(i % cols.length) * 480}_${Math.floor(i / cols.length) * 270}`).join('|');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', tiles.map((_, i) => `[${i}:v]scale=480:270[t${i}]`).join(';') + ';' + tiles.map((_, i) => `[t${i}]`).join('') + `xstack=inputs=${tiles.length}:layout=${lay}`, '-q:v', '3', join(OUT, '00_首幀總覽.jpg')]);
  console.log('總覽', join(OUT, '00_首幀總覽.jpg'));
} catch (e) { console.log('總覽沒做（有鏡位或年代沒拍齊）'); }
