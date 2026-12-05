// 空拍模式（src/world/flight.js）：飛行計算、不鑽地、方位、拍照打卡判定
import assert from 'node:assert/strict';
import * as T from 'three';
import { createPilot, cameraPose, bearingOf, bearingTo, relAngle, framedLandmarks, AIRFRAMES, VIEWS, makeCraft } from '../src/world/flight.js';

const flat = () => 10;
// 飛機：沒輸入就朝 +z（南）直飛，速度接近巡航
{ const p = createPilot({ kind: 'plane', y: 300, heightAt: flat });
  for (let i = 0; i < 120; i++) p.step(1 / 60, {});
  assert.ok(p.pos.z > 100 && Math.abs(p.pos.x) < 1, '直飛');
  assert.ok(Math.abs(p.speed - AIRFRAMES.plane.cruise) < 5, '巡航速度');
  assert.equal(Math.round(bearingOf(p.yaw)), 180, 'yaw 0 朝南'); }
// 往右壓坡度：方位角增加（右轉）
{ const p = createPilot({ kind: 'plane', y: 300, heightAt: flat }); const h0 = bearingOf(p.yaw);
  for (let i = 0; i < 120; i++) p.step(1 / 60, { x: 1 });
  assert.ok(relAngle(bearingOf(p.yaw), h0) > 10, '右轉'); assert.ok(p.roll < 0); }
// 加速、爬升
{ const p = createPilot({ kind: 'plane', y: 300, heightAt: flat });
  for (let i = 0; i < 180; i++) p.step(1 / 60, { throttle: 1, y: 1 });
  assert.ok(p.speed > AIRFRAMES.plane.cruise * 1.5, '加速'); assert.ok(p.pos.y > 320, '爬升'); }
// 俯衝撞不到地：維持離地最低高度
{ const hill = (x, z) => 200 + z * 0.5; const p = createPilot({ kind: 'plane', y: 260, heightAt: hill });
  for (let i = 0; i < 600; i++) p.step(1 / 60, { y: -1 });
  assert.ok(p.agl() >= AIRFRAMES.plane.clear - 0.01, '不鑽地'); }
// 自動駕駛：放手後保持在地面 150 m 以上
{ const p = createPilot({ kind: 'plane', y: 60, heightAt: flat });
  for (let i = 0; i < 1200; i++) p.step(1 / 60, { auto: true });
  assert.ok(p.agl() > 120, '自動駕駛爬到安全高度'); assert.ok(Math.abs(p.roll) < 0.05, '翼面改平'); }
// 空拍機：沒輸入會停住；前進往機頭方向；升降
{ const p = createPilot({ kind: 'drone', y: 100, heightAt: flat });
  for (let i = 0; i < 60; i++) p.step(1 / 60, {});
  assert.ok(p.pos.length() < 100.5, '懸停');
  for (let i = 0; i < 120; i++) p.step(1 / 60, { y: 1, lift: 1 });
  assert.ok(p.pos.z > 10 && p.pos.y > 105, '前進並上升');
  const x0 = p.pos.x; for (let i = 0; i < 120; i++) p.step(1 / 60, { x: 1 });
  assert.ok(p.pos.x < x0 - 5, '朝南時往右平移是往西（-x）'); }
// 鏡頭：追尾在機身後上方、機首與雲台隱藏機體
{ const p = createPilot({ kind: 'plane', y: 300, heightAt: flat });
  const c = cameraPose(p, 'chase'); assert.ok(c.pos.z < p.pos.z && c.pos.y > p.pos.y && c.showCraft);
  assert.equal(cameraPose(p, 'nose').showCraft, false);
  const d = cameraPose(p, 'down'); assert.ok(d.look.y < p.pos.y - 50, '俯拍往下看');
  for (const k of Object.keys(VIEWS)) assert.ok(VIEWS[k].length >= 2); }
// 方位
assert.equal(Math.round(bearingTo(0, 0, 100, 0)), 90, '東');
assert.equal(Math.round(bearingTo(0, 0, 0, -100)), 0, '北');
assert.equal(relAngle(350, 10), -20); assert.equal(relAngle(10, 350), 20);
// 拍照打卡：畫面中間、距離內才算
{ const cam = new T.PerspectiveCamera(50, 16 / 9, 1, 100000); cam.position.set(0, 300, 0); cam.lookAt(0, 0, 400); cam.updateMatrixWorld();
  const lm = [{ id: 'a', x: 0, y: 0, z: 400 }, { id: 'behind', x: 0, y: 0, z: -400 }, { id: 'far', x: 0, y: 0, z: 9000 }, { id: 'side', x: 3000, y: 0, z: 400 }];
  const hit = framedLandmarks(lm, cam, { maxD: 3000 }).map(h => h.id);
  assert.deepEqual(hit, ['a']); }
// 模型
for (const k of ['plane', 'drone']) { const g = makeCraft(k); assert.ok(g.children.length > 4 && typeof g.userData.spin === 'function'); }
console.log('flight ok');

// 每個街景的「飛行」（src/shared/scene-flight.js）：起飛位置、邊界
{
  const { launchPose, keepInside, SKY_RANGE } = await import('../src/shared/scene-flight.js');
  const L = launchPose('drone', { x: 0, y: 30, z: -100 }, { x: 0, y: 0, z: 0 });
  if (!(L.y > 0 && L.z < 0 && Math.abs(L.yaw) < 1e-9)) throw new Error('空拍機從焦點後方、離地起飛，機頭朝焦點');
  const pos = { x: SKY_RANGE.radius * 2, y: 9999, z: 0 };
  if (!keepInside(pos, { x: 0, y: 0, z: 0 }) || Math.abs(pos.x - SKY_RANGE.radius) > 1e-6 || pos.y !== SKY_RANGE.ceiling) throw new Error('飛出街景範圍會被擋回來');
  const fs = await import('fs');
  const panel = fs.readFileSync('src/shared/scene-panel.js', 'utf8'), ui = fs.readFileSync('src/world/flight-ui.js', 'utf8'), app = fs.readFileSync('public/app.js', 'utf8');
  if (!/import\('\.\/scene-flight\.js'\)/.test(panel)) throw new Error('共用面板替每個街景掛上飛行');
  if (!/<\/svg>飛行'/.test(ui) || /空拍章/.test(ui)) throw new Error('入口與章名叫「飛行」');
  if (!/window\.skyCam\?\.on/.test(app)) throw new Error('舊引擎（臺中、臺北、大稻埕、高雄）render 讓飛行接手相機');
  console.log('scene-flight ok');
}
