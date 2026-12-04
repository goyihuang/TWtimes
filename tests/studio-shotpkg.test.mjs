// 片場 ↔ 劇本工具鏡頭包：年代比對、網址參數、shot.json 匯入、運鏡路徑、zip
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { matchEra, studioParams, fromShotJSON, cameraPath, zipStore, crc32 } from '../src/studio/shot-package.js';

const eras = [{ id: 'qing', year: '1891' }, { id: '1901', year: '1901' }, { id: 'e3', year: '1941 昭和' }, { id: 'now', year: '2025' }, { id: 'x', year: '1960', goto: 'other' }];
assert.equal(matchEra(eras, 'e3', '1941'), 'e3', 'id 相同直接用');
assert.equal(matchEra(eras, '1901'), '1901');
assert.equal(matchEra(eras, '1936', '1936'), '1901', '1936 → 不晚於它的最後一個（1901）');
assert.equal(matchEra(eras, '1945', '1945'), 'e3');
assert.equal(matchEra(eras, '1960', '1960'), 'e3', 'goto 的年代不算');
assert.equal(matchEra(eras, '1800', '1800'), 'qing', '都比它晚 → 最接近');
assert.equal(matchEra(eras, null, null), null);
assert.equal(matchEra([], '1936', '1936'), '1936');

const q = new URLSearchParams('set=place%3Dtaipei&era=1901&year=1901&t=17.5&w=clear&mm=35&move=dolly&aspect=16:9&sec=15&shot=SC07-01&view=shot');
assert.deepEqual(studioParams(q), { code: 'SC07-01', move: 'dolly', aspect: '16:9', sec: 15, focal: 35, hour: 17.5, weather: 'clear' });
assert.deepEqual(studioParams(new URLSearchParams('move=fly&aspect=3:2&sec=999')), { code: '', move: null, aspect: null, sec: 120, focal: null, hour: null, weather: null });

const pkg = { format: 'twscript-shot', version: 1, scene: { code: 'SC01', summary: '主角走出車站' }, shot: { code: 'SC01-01', title: '出站', seconds: 12, aspect: '9:16' },
  prompt: { parts: { action: '主角提著皮箱走出站房' } }, era: { year: '1936' }, characters: [{ id: 'c1', name: '阿明', outfit: 'wearing a linen suit', lockedDescription: 'young man' }],
  locations: [{ id: 'l1', name: '臺南驛', set: 'place=tainan' }], camera: { text: '推軌', move: 'dolly', lens: 50 }, studio: { src: 'place=tainan', year: '1936', hour: 17.5, weather: 'rain' } };
const s = fromShotJSON(pkg);
assert.equal(s.name, 'SC01-01 出站'); assert.equal(s.code, 'SC01-01'); assert.equal(s.move, 'dolly'); assert.equal(s.focal, 50); assert.equal(s.aspect, '9:16'); assert.equal(s.sec, 12);
assert.deepEqual(s.set, { src: 'place=tainan', name: '臺南驛', year: '1936', era: '1936' }); assert.equal(s.hour, 17.5); assert.equal(s.weather, 'rain');
assert.match(s.note, /主角提著皮箱/); assert.equal(s.characters[0].outfit, 'wearing a linen suit');
assert.equal(fromShotJSON({ format: 'twtimes-studio' }), null);
assert.equal(fromShotJSON({ format: 'twscript-shot', studio: { src: 'javascript:alert(1)' } }).set, null, '不合法的景點不收');

const K = (t, x) => ({ t, pos: [x, 2, 10], target: [x, 2, 0], focal: 35 });
const cp = cameraPath({ name: 'SC01-01', aspect: '16:9', keys: [K(0, 0), K(4, 4)], in: 1, out: 3, ease: 'linear', cam: {} }, { fps: 24, extra: { code: 'SC01-01', hour: 17 }, orient: () => [0, 0, 0, 1] });
assert.equal(cp.format, 'twtimes-camera-path'); assert.equal(cp.seconds, 2); assert.equal(cp.frames.length, 49);
assert.deepEqual(cp.frames[0].pos, [1, 2, 10], '從入點開始'); assert.deepEqual(cp.frames.at(-1).pos, [3, 2, 10]); assert.deepEqual(cp.frames[0].quat, [0, 0, 0, 1]);
assert(cp.frames[0].vfov > 0 && cp.frames[0].vfov < 90);
assert.equal(cameraPath({ name: 'x', aspect: '16:9', keys: [], cam: { pos: [0, 1, 2], target: [0, 1, 0], focal: 24, roll: 0 } }).frames.length, 1, '沒有運鏡 → 一格');

// zip：系統 unzip 讀得開、內容一致、中文檔名
assert.equal(crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
const files = [{ name: 'SC01-01/set/camera-path.json', data: new TextEncoder().encode('{"a":1}') }, { name: '鏡頭/set/x.bin', data: new Uint8Array([0, 1, 2, 255]) }];
const dir = mkdtempSync(join(tmpdir(), 'zip-')), zp = join(dir, 'a.zip'); writeFileSync(zp, zipStore(files));
const py = `import zipfile,sys\nz=zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\nprint(sorted(z.namelist()))\nprint(z.read('SC01-01/set/camera-path.json').decode())`;
try { const out = execFileSync('python3', ['-c', py, zp]).toString(); assert.match(out, /鏡頭\/set\/x\.bin/); assert.match(out, /\{"a":1\}/); } catch (e) { if (e.code !== 'ENOENT') throw e; }

console.log('studio-shotpkg ok');
