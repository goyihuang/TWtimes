// 車站系列直式 Reel（9:16）：從 3D 場景逐格算出「同一個機位、穿越年代」＋配置圖段落＋片頭片尾字卡，配上使用者自己的配樂。
// 用法：npm run build && npx vite preview --port 4173 &
//       node tools/series/reel.mjs tainan-station [--aspect 16:9|9:16] [--music 路徑.mp3] [--out 資料夾] [--test]
// 預設 16:9 橫式（網站、FB 貼文、YouTube）；--aspect 9:16 出直式（IG、限動、Reels、Shorts）。
// 分鏡：tools/series/reels.json。需要 ffmpeg。字卡用 Noto Serif TC（Google Fonts，讀不到時退回系統字型）。
// 輸出：<out>/<id>-<16x9|9x16>.mp4（30 fps）、同名 -cover.jpg（封面）
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const args = process.argv.slice(2);
const id = args.find(a => !a.startsWith('--')) || 'tainan-station';
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const TEST = args.includes('--test');
const BASE = process.env.BASE || 'http://localhost:4173/';
const R = JSON.parse(readFileSync('tools/series/reels.json', 'utf8')).reels[id]; if (!R) throw Error('tools/series/reels.json 沒有 ' + id);
const OUT = resolve(opt('out', `out/series/${id}`)); mkdirSync(OUT, { recursive: true });
const TALL = opt('aspect', '16:9') === '9:16', TAG = TALL ? '9x16' : '16x9';
const FPS = 30, W = TALL ? 720 : 1280, H = TALL ? 1280 : 720, OW = TALL ? 1080 : 1920, OH = TALL ? 1920 : 1080, sec = s => Math.round(s * FPS * (TEST ? 0.1 : 1)) || 1;
const work = join(tmpdir(), `reel-${id}`); rmSync(work, { recursive: true, force: true }); mkdirSync(join(work, 'f'), { recursive: true });

// ── 時間表：每格要的年代進度、鏡頭 ──
const n = R.eras.length, frames = [], cues = [];
const orbitAt = u => { const o = { ...R.orbit, ...(TALL ? {} : R.orbitWide) }, a = (o.from + (o.to - o.from) * u) * Math.PI / 180, [cx, cy, cz] = R.center; return { eye: [cx + Math.sin(a) * o.radius, o.height, cz + Math.cos(a) * o.radius], look: R.center, fov: o.fov }; };
let orbitFrames = sec(R.firstHold) + (n - 1) * (sec(R.trans) + sec(R.hold));
let f = 0;
const push = (scrub, cam, cue) => { frames.push({ scrub, cam }); if (cue) cues.push({ ...cue, at: frames.length - 1 }); };
for (let i = 0; i < n; i++) {
  if (i > 0) for (let k = 0; k < sec(R.trans); k++) push([i - 1, i, (k + 1) / sec(R.trans)], orbitAt(f++ / orbitFrames));
  const hold = i === 0 ? sec(R.firstHold) : sec(R.hold);
  for (let k = 0; k < hold; k++) push(i < n - 1 ? [i, i + 1, 0] : [n - 2, n - 1, 1], orbitAt(f++ / orbitFrames), k === 0 ? { kind: 'era', i } : null);
}
const P = R.plan, planCam = { eye: P.eye, look: P.look, fov: TALL ? P.fov : (P.fovWide || P.fov) };
const planStart = frames.length;
for (let k = 0; k < sec(P.hold); k++) push([P.from, P.to, 0], planCam, k === 0 ? { kind: 'plan', era: P.from } : null);
for (let k = 0; k < sec(P.trans); k++) push([P.from, P.to, (k + 1) / sec(P.trans)], planCam);
for (let k = 0; k < sec(P.hold); k++) push([P.from, P.to, 1], planCam, k === 0 ? { kind: 'plan2', era: P.to } : null);
const planEnd = frames.length;
for (let k = 0; k < sec(R.end.secs); k++) push([n - 2, n - 1, 1], { eye: R.end.eye, look: R.end.look, fov: TALL ? R.end.fov : (R.end.fovWide || R.end.fov) }, k === 0 ? { kind: 'end' } : null);
console.log(`共 ${frames.length} 格（${(frames.length / FPS).toFixed(1)} 秒）`);

// ── 逐格算圖 ──
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on('pageerror', e => console.log('頁面錯誤', e.message));
await page.goto(new URL(R.url, BASE).href, { waitUntil: 'load' });
await page.waitForFunction(() => window.stationScene || window.tainan || (document.getElementById('loading')?.hidden && window.streetAtlas?.ready), null, { timeout: 180000 });
await page.addStyleTag({ content: `#stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:2147483000!important;margin:0!important;border-radius:0!important;aspect-ratio:auto!important;max-height:none!important}
body *{visibility:hidden!important}#stage,#stage>canvas{visibility:visible!important}` });
await page.evaluate(() => dispatchEvent(new Event('resize')));
await page.waitForTimeout(3000);
await page.evaluate(() => { (window.stationScene || window.tainan)?.renderer.setAnimationLoop(null); window.requestAnimationFrame = () => 0; });
await page.waitForTimeout(500);
// 配置圖標籤：把世界座標投影到畫面（用配置圖機位）
const labelPos = await page.evaluate(({ cam, labels }) => {
  const a = window.stationScene || window.tainan || window.streetAtlas, T = a.THREE || window.THREE, c = a.camera.clone();
  c.position.set(...cam.eye); c.lookAt(...cam.look); c.fov = cam.fov; c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); c.updateMatrixWorld();
  return labels.map(([t, x, y, z]) => { const v = new T.Vector3(x, y, z).project(c); return [t, (v.x + 1) / 2, (1 - v.y) / 2]; });
}, { cam: planCam, labels: P.labels });
const t0 = Date.now();
for (let i = 0; i < frames.length; i++) {
  const { scrub, cam } = frames[i];
  const data = await page.evaluate(({ scrub, cam, fogScale }) => {
    const a = window.stationScene || window.tainan || window.streetAtlas, T = a.THREE || window.THREE, c = a.camera, r = a.renderer;
    (a.scrubTc || a.scrub)(scrub[0], scrub[1], Math.min(1, scrub[2] * 1.0001));
    c.position.set(...cam.eye); c.lookAt(...cam.look); c.fov = cam.fov; c.near = Math.min(8, Math.max(.3, cam.eye[1] * .02)); c.updateProjectionMatrix();
    const fog = a.scene.fog; if (fog) { window.__fog0 ??= fog.density; fog.density = window.__fog0 * Math.min(1, Math.max(0.15, 45 / cam.eye[1])) * fogScale; }
    if (a.post) { a.post.grade.uniforms.uFade.value = 0; a.post.composer.render(0); } else r.render(a.scene, c);
    return r.domElement.toDataURL('image/jpeg', 0.93);
  }, { scrub, cam, fogScale: R.fogScale ?? 1 });
  writeFileSync(join(work, 'f', String(i).padStart(4, '0') + '.jpg'), Buffer.from(data.split(',')[1], 'base64'));
  if (i % 30 === 0) console.log(`${i + 1}/${frames.length}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
await page.close();

// ── 字卡（透明 PNG，1080×1920）──
const FONT = `<link href="https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@500;900&family=Noto+Sans+TC:wght@500;700&display=block" rel="stylesheet">`;
const CSS = `*{margin:0;box-sizing:border-box}html,body{width:${OW}px;height:${OH}px;background:transparent;font-family:'Noto Serif TC',serif;color:#fbf6ea}
.shade{position:absolute;left:0;right:0;height:760px}.bot{bottom:0;background:linear-gradient(to top,rgba(16,22,20,.82),rgba(16,22,20,0))}.top{top:0;background:linear-gradient(to bottom,rgba(16,22,20,.7),rgba(16,22,20,0))}
.box{position:absolute;left:84px;right:84px}.k{font:700 40px 'Noto Sans TC',sans-serif;letter-spacing:.12em;color:#f0c98a}.y{font-weight:900;font-size:190px;line-height:1;letter-spacing:.02em;text-shadow:0 6px 30px rgba(0,0,0,.45)}
.t{font-weight:900;font-size:86px;line-height:1.2;text-shadow:0 4px 20px rgba(0,0,0,.5)}.s{font:500 48px/1.45 'Noto Sans TC',sans-serif;margin-top:22px;text-shadow:0 2px 10px rgba(0,0,0,.6)}
.n{position:absolute;left:0;right:0;bottom:70px;text-align:center;font:500 30px 'Noto Sans TC',sans-serif;color:rgba(251,246,234,.8)}
.lab{position:absolute;transform:translate(-50%,-50%);font:700 44px 'Noto Sans TC',sans-serif;background:rgba(20,30,26,.78);padding:10px 22px;border-radius:40px;border:3px solid #f0c98a;white-space:nowrap}
${TALL ? '' : '.shade{height:520px}.y{font-size:150px}.t{font-size:68px}.s{font-size:38px;margin-top:14px}.k{font-size:32px}.box{left:110px;right:auto;max-width:1300px}.lab{font-size:36px}.n{bottom:40px;font-size:26px}'}
.u{display:inline-block;margin-top:28px;font:700 64px 'Noto Sans TC',sans-serif;background:#a74e35;padding:18px 40px;border-radius:18px}`;
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const card = c => {
  const e = R.eras[c.i];
  if (c.kind === 'era' && c.i === 0) return `<div class="shade top"></div><div class="box" style="top:${TALL ? 150 : 70}px"><div class="k">${esc(R.hook.kicker)}</div><div class="t" style="font-size:${TALL ? 150 : 110}px;margin-top:10px">${esc(R.hook.title)}</div><div class="s">${esc(R.hook.sub)}</div></div>
    <div class="shade bot"></div><div class="box" style="bottom:${TALL ? 200 : 110}px"><div class="y">${esc(e.label)}</div><div class="t">${esc(e.name)}</div><div class="s">${esc(e.line)}</div></div><div class="n">${esc(R.outro.note)}</div>`;
  if (c.kind === 'era') return `<div class="shade bot"></div><div class="box" style="bottom:${TALL ? 200 : 110}px"><div class="y">${esc(e.label)}</div><div class="t">${esc(e.name)}</div><div class="s">${esc(e.line)}</div></div><div class="n">${esc(R.outro.note)}</div>`;
  if (c.kind === 'plan' || c.kind === 'plan2') { const yr = R.eras[c.era].label; return `<div class="shade top"></div><div class="box" style="top:${TALL ? 140 : 60}px"><div class="k">${esc(P.sub)}</div><div class="t" style="font-size:70px;margin-top:12px">${esc(P.title)}</div><div class="y" style="font-size:150px;margin-top:16px">${esc(yr)}</div></div>
    ${labelPos.map(([t, x, y]) => `<div class="lab" style="left:${x * OW}px;top:${y * OH}px">${esc(t)}</div>`).join('')}`; }
  if (c.kind === 'end') return `<div class="shade bot" style="height:${TALL ? 1100 : 700}px"></div><div class="box" style="bottom:${TALL ? 260 : 140}px;text-align:center;left:0;right:0;max-width:none"><div class="t">${esc(R.outro.title)}</div><div class="u">${esc(R.outro.url)}</div><div class="s">${esc(R.outro.sub)}</div></div><div class="n">${esc(R.outro.note)}</div>`;
};
const cp = await browser.newPage({ viewport: { width: OW, height: OH }, deviceScaleFactor: 1 });
for (const [k, c] of cues.entries()) {
  await cp.setContent(`<!doctype html><html><head><meta charset="utf-8">${FONT}<style>${CSS}</style></head><body>${card(c)}</body></html>`, { waitUntil: 'networkidle' }).catch(() => { });
  await cp.evaluate(() => document.fonts.ready);
  await cp.screenshot({ path: join(work, `cue${k}.png`), omitBackground: true });
}
await browser.close();

// ── 合成：放大到 1080×1920、字卡依時間淡入、配樂淡入淡出 ──
const dur = frames.length / FPS, inputs = ['-framerate', String(FPS), '-i', join(work, 'f', '%04d.jpg')];
cues.forEach((_, k) => inputs.push('-loop', '1', '-t', String(dur), '-i', join(work, `cue${k}.png`)));
const music = opt('music', R.music && existsSync(join(OUT, R.music)) ? join(OUT, R.music) : null);
if (music) inputs.push('-i', music);
let flt = `[0:v]scale=${OW}:${OH}:flags=lanczos,setsar=1[v0]`, last = 'v0';
cues.forEach((c, k) => {
  const s = c.at / FPS, e = (cues[k + 1] ? cues[k + 1].at : frames.length) / FPS - (c.kind === 'era' && cues[k + 1]?.kind === 'era' ? R.trans * 0.6 : 0);
  flt += `;[${k + 1}:v]format=rgba,fade=t=in:st=${s.toFixed(2)}:d=0.35:alpha=1,fade=t=out:st=${Math.max(s, e - 0.35).toFixed(2)}:d=0.35:alpha=1[c${k}];[${last}][c${k}]overlay=0:0:enable='between(t,${s.toFixed(2)},${e.toFixed(2)})'[v${k + 1}]`;
  last = `v${k + 1}`;
});
const mp4 = join(OUT, `${id}-${TAG}.mp4`);
const a = cues.length + 1;
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', flt + (music ? `;[${a}:a]atrim=0:${dur.toFixed(2)},afade=t=in:d=0.8,afade=t=out:st=${(dur - 2).toFixed(2)}:d=2[au]` : ''),
  '-map', `[${last}]`, ...(music ? ['-map', '[au]', '-c:a', 'aac', '-b:a', '160k'] : []), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-crf', '20', '-r', String(FPS), '-movflags', '+faststart', mp4]);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '1.5', '-i', mp4, '-frames:v', '1', '-q:v', '3', join(OUT, `${id}-${TAG}-cover.jpg`)]);
console.log('完成', mp4, `${dur.toFixed(1)} 秒`, music ? '有配樂' : '無配樂');
