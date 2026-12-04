// 空拍模式：小飛機或空拍機在全臺立體地景上飛，飛到地標拍照打卡。
// 飛行手感借鏡站長自己的作品 SKY FRONTIER（滑鼠指哪飛哪、按住加速、追尾鏡頭、自動駕駛、像素風畫面），
// 程式為本專案重寫接 three.js；不射擊，改成拍照與收集空拍章。
// 這個檔只放「純計算」與模型、濾鏡，可在 Node 測試（tests/flight.test.mjs）；畫面上的儀表與按鍵在 flight-ui.js。
import * as T from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const approach = (v, to, k, dt) => v + (to - v) * (1 - Math.exp(-k * dt));

/** 兩種機體。速度 m/s；clear：離地最低高度 */
export const AIRFRAMES = {
  plane: { label: '小飛機', cruise: 55, boost: 2.6, slow: 0.45, clear: 30, ceiling: 9000 },
  drone: { label: '空拍機', cruise: 16, boost: 3.2, slow: 0.35, clear: 3, ceiling: 3000 },
};
export const VIEWS = {
  plane: [['chase', '追尾'], ['nose', '機首'], ['down', '俯拍']],
  drone: [['gimbal', '雲台'], ['chase', '追尾'], ['down', '正俯']],
};

/**
 * 飛行狀態。座標同全臺地景：x 東、z 南（世界座標公尺），yaw 0 朝 +z，增加往左轉（同漫步）。
 * input（每幀由 flight-ui 填）：
 *   x：-1 左 … 1 右（飛機：壓坡度轉彎；空拍機：左右平移）
 *   y：-1 … 1（飛機：1 爬升、-1 俯衝；空拍機：1 前進、-1 後退）
 *   turn：-1 … 1（空拍機：右轉為 1）；lift：-1 … 1（空拍機升降）；look：雲台俯仰變化量（弧度）
 *   throttle：1 加速、-1 減速、0 巡航；auto：自動駕駛（飛機保持高度直飛、空拍機緩慢環繞）
 */
export function createPilot({ kind = 'plane', x = 0, y = 300, z = 0, yaw = 0, heightAt = () => 0 } = {}) {
  const A = AIRFRAMES[kind] || AIRFRAMES.plane;
  const p = {
    kind, A, pos: new T.Vector3(x, y, z), yaw, pitch: 0, roll: 0, speed: kind === 'plane' ? A.cruise : 0,
    vel: new T.Vector3(), gimbal: kind === 'drone' ? -0.35 : 0, holdAlt: null, t: 0,
    forward(out = new T.Vector3()) { return out.set(Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), Math.cos(p.yaw) * Math.cos(p.pitch)); },
    ground() { return heightAt(p.pos.x, p.pos.z); },
    agl() { return p.pos.y - heightAt(p.pos.x, p.pos.z); },
    step(dt, inp = {}) { dt = clamp(dt, 0, 0.1); p.t += dt; return kind === 'drone' ? drone(dt, inp) : plane(dt, inp); },
  };
  const f = new T.Vector3();
  function plane(dt, i) {
    let ix = clamp(i.x || 0, -1, 1), iy = clamp(i.y || 0, -1, 1);
    if (i.auto) {
      // 自動駕駛：翼面改平、保持高度（離地至少 150 m），慢慢沿著原方向飛
      if (p.holdAlt == null) p.holdAlt = Math.max(p.pos.y, p.ground() + 150);
      const ahead = heightAt(p.pos.x + Math.sin(p.yaw) * 600, p.pos.z + Math.cos(p.yaw) * 600);
      p.holdAlt = Math.max(p.holdAlt, ahead + 150);
      ix = -p.roll * 1.5; iy = clamp((p.holdAlt - p.pos.y) / 120, -0.6, 0.6);
    } else p.holdAlt = null;
    p.roll = approach(p.roll, -ix * 0.95, 3.2, dt);
    p.pitch = clamp(approach(p.pitch, iy * 0.62, 2.4, dt), -0.95, 0.95);
    p.yaw += Math.sin(p.roll) * 0.9 * dt * (0.6 + 0.4 * clamp(p.speed / A.cruise, 0, 2));
    const target = A.cruise * (i.throttle > 0 ? A.boost : i.throttle < 0 ? A.slow : 1);
    // 俯衝會加速、爬升會減速一點
    p.speed = approach(p.speed, target * (1 - p.pitch * 0.25), 1.4, dt);
    p.forward(f); p.pos.addScaledVector(f, p.speed * dt);
    return terrain(dt);
  }
  function drone(dt, i) {
    let ix = clamp(i.x || 0, -1, 1), iy = clamp(i.y || 0, -1, 1), turn = clamp(i.turn || 0, -1, 1), lift = clamp(i.lift || 0, -1, 1);
    if (i.auto) { iy = 0.35; turn = -0.12; ix = 0; lift = 0; }   // 緩慢環繞，拍環景用
    p.yaw -= turn * 0.9 * dt;
    p.gimbal = clamp(p.gimbal + (i.look || 0), -1.5, 0.3);
    const sp = A.cruise * (i.throttle > 0 ? A.boost : i.throttle < 0 ? A.slow : 1);
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    // 右邊 = 前方順時針 90°：(-cos, sin)
    const want = new T.Vector3((fx * iy - fz * ix) * sp, lift * sp * 0.6, (fz * iy + fx * ix) * sp);
    p.vel.x = approach(p.vel.x, want.x, 2.2, dt); p.vel.y = approach(p.vel.y, want.y, 2.6, dt); p.vel.z = approach(p.vel.z, want.z, 2.2, dt);
    p.pos.addScaledVector(p.vel, dt);
    p.speed = p.vel.length();
    // 機身隨移動微微傾斜（只影響模型）
    p.pitch = approach(p.pitch, -iy * 0.18, 4, dt); p.roll = approach(p.roll, -ix * 0.18, 4, dt);
    return terrain(dt);
  }
  function terrain() {
    const g = p.ground(), floor = g + A.clear;
    let bump = false;
    if (p.pos.y < floor) { p.pos.y = floor; bump = true; if (p.kind === 'plane') p.pitch = Math.max(p.pitch, 0.12); else p.vel.y = Math.max(0, p.vel.y); }
    if (p.pos.y > A.ceiling + g * 0.2 + 2000) { p.pos.y = A.ceiling + g * 0.2 + 2000; if (p.kind === 'plane') p.pitch = Math.min(p.pitch, 0); else p.vel.y = Math.min(0, p.vel.y); }
    return { bump };
  }
  return p;
}

/** 鏡頭擺位：回傳 { pos, look, roll, showCraft }（look 為看的點；roll 弧度，畫面隨機身傾斜） */
export function cameraPose(p, view, out = { pos: new T.Vector3(), look: new T.Vector3(), roll: 0, showCraft: true }) {
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), f = p.forward(new T.Vector3());
  const s = p.kind === 'drone' ? 0.35 : 1;
  if (view === 'nose') {
    out.pos.copy(p.pos).addScaledVector(f, 4); out.look.copy(out.pos).addScaledVector(f, 100); out.roll = p.roll; out.showCraft = false;
  } else if (view === 'gimbal') {
    const g = p.gimbal; out.pos.copy(p.pos).y -= 0.3;
    out.look.set(out.pos.x + fx * Math.cos(g) * 100, out.pos.y + Math.sin(g) * 100, out.pos.z + fz * Math.cos(g) * 100); out.roll = 0; out.showCraft = false;
  } else if (view === 'down') {
    // 俯拍：在機身上方往下看、略朝前，畫面上方是前進方向
    out.pos.copy(p.pos).y += 6 * s; out.look.set(p.pos.x + fx * 12, p.pos.y - 100, p.pos.z + fz * 12); out.roll = 0; out.showCraft = p.kind === 'plane';
  } else {
    const back = 34 * s, up = 9 * s;
    out.pos.set(p.pos.x - fx * back, p.pos.y + up - Math.sin(p.pitch) * back * 0.6, p.pos.z - fz * back);
    out.look.copy(p.pos).addScaledVector(f, 40 * s).y += 2 * s; out.roll = p.roll * 0.35; out.showCraft = true;
  }
  return out;
}

/** 方位角（度，0 北、90 東）：世界 -z 為北 */
export const bearingOf = yaw => ((Math.atan2(Math.sin(yaw), -Math.cos(yaw)) * 180 / Math.PI) + 360) % 360;
/** 從 (x,z) 看 (tx,tz) 的方位角（度） */
export const bearingTo = (x, z, tx, tz) => ((Math.atan2(tx - x, -(tz - z)) * 180 / Math.PI) + 360) % 360;
/** 相對機頭的角度（-180–180，正為右邊） */
export const relAngle = (b, h) => ((b - h) % 360 + 540) % 360 - 180;

/**
 * 拍照打卡：哪些地標在這張照片裡。lm：[{ id, x, z, y }]（世界座標），camera 已更新矩陣。
 * 條件：在畫面中間 80% 範圍、在鏡頭前方、距離不超過 maxD（預設依離地高度，低空近拍、高空遠拍都算）。
 */
export function framedLandmarks(lm, camera, { maxD = 3000 } = {}) {
  const v = new T.Vector3(), hit = [];
  for (const m of lm) {
    v.set(m.x, m.y ?? 0, m.z);
    const d = v.distanceTo(camera.position); if (d > maxD) continue;
    v.project(camera);
    if (v.z < -1 || v.z > 1 || Math.abs(v.x) > 0.8 || Math.abs(v.y) > 0.8) continue;
    hit.push({ ...m, d, sx: v.x, sy: v.y });
  }
  return hit.sort((a, b) => Math.hypot(a.sx, a.sy) - Math.hypot(b.sx, b.sy));
}

/** 低面數機體模型（原創造型）；機頭朝 +z */
export function makeCraft(kind) {
  const g = new T.Group(); g.name = 'craft';
  const M = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.1, flatShading: true, ...o });
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  if (kind === 'drone') {
    const body = M(0xe9e4d8), dark = M(0x2b2f33), red = M(0xb5462f, { emissive: 0x5a1a10 });
    add(new T.BoxGeometry(0.34, 0.12, 0.46), body);
    add(new T.BoxGeometry(0.1, 0.1, 0.08), dark, 0, -0.1, 0.2);                      // 雲台
    const rotors = [];
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const arm = add(new T.BoxGeometry(0.42, 0.035, 0.045), dark, sx * 0.2, 0.02, sz * 0.2); arm.rotation.y = sx * sz * Math.PI / 4;
      add(new T.CylinderGeometry(0.03, 0.03, 0.08, 6), dark, sx * 0.34, 0.06, sz * 0.34);
      const r = add(new T.CylinderGeometry(0.17, 0.17, 0.01, 10), M(0x9aa3a8, { transparent: true, opacity: 0.45 }), sx * 0.34, 0.11, sz * 0.34); rotors.push(r);
    }
    add(new T.BoxGeometry(0.06, 0.03, 0.03), red, 0, 0.07, 0.24);
    g.userData.spin = dt => rotors.forEach((r, i) => { r.rotation.y += dt * 40 * (i % 2 ? 1 : -1); });
    g.scale.setScalar(2.2);
    return g;
  }
  const cream = M(0xf1e8d2), teal = M(0x2f6f6a), red = M(0xb5462f), dark = M(0x2a2d30);
  const fus = add(new T.CylinderGeometry(0.55, 0.32, 7.2, 8), cream); fus.rotation.x = Math.PI / 2;
  add(new T.ConeGeometry(0.55, 1.2, 8), red, 0, 0, 4.2).rotation.x = Math.PI / 2;           // 機鼻
  add(new T.BoxGeometry(11.5, 0.16, 1.5), teal, 0, 0.35, 0.9);                              // 主翼（高翼）
  add(new T.BoxGeometry(0.8, 0.5, 1.6), M(0x9fc3c9, { metalness: 0.4, roughness: 0.2 }), 0, 0.55, 1.6);   // 座艙窗
  add(new T.BoxGeometry(3.8, 0.12, 0.9), teal, 0, 0.15, -3.2);                              // 水平尾翼
  add(new T.BoxGeometry(0.12, 1.4, 1.1), red, 0, 0.8, -3.3);                                // 垂直尾翼
  for (const s of [-1, 1]) add(new T.BoxGeometry(0.18, 0.18, 0.5), dark, s * 5.6, 0.35, 0.9);  // 翼尖燈座
  const prop = add(new T.BoxGeometry(2.4, 0.18, 0.06), dark, 0, 0, 4.85);
  g.userData.spin = dt => { prop.rotation.z += dt * 55; };
  return g;
}

/** 把機體擺到飛行狀態上 */
export function poseCraft(craft, p) {
  craft.position.copy(p.pos);
  craft.rotation.set(-p.pitch, p.yaw, -p.roll, 'YXZ');
}

/**
 * 像素風畫面（借鏡 SKY FRONTIER 的大像素＋色階）：畫面切成方塊、顏色量化成幾階、4×4 有序抖動。
 * uBlock：方塊大小（螢幕像素）；uLevels：每個色版的階數。
 */
export const PixelShader = {
  uniforms: { tDiffuse: { value: null }, uRes: { value: new T.Vector2(1, 1) }, uBlock: { value: 4 }, uLevels: { value: 9 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uBlock, uLevels; varying vec2 vUv;
    float bayer(vec2 p){ int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0)); int i = x + y * 4;
      float m[16]; m[0]=0.;m[1]=8.;m[2]=2.;m[3]=10.;m[4]=12.;m[5]=4.;m[6]=14.;m[7]=6.;m[8]=3.;m[9]=11.;m[10]=1.;m[11]=9.;m[12]=15.;m[13]=7.;m[14]=13.;m[15]=5.;
      for (int k = 0; k < 16; k++) if (k == i) return m[k] / 16.0 - 0.5; return 0.0; }
    void main(){
      vec2 cell = floor(vUv * uRes / uBlock), uv = (cell + 0.5) * uBlock / uRes;
      vec3 c = texture2D(tDiffuse, uv).rgb;
      c = floor(c * uLevels + 0.5 + bayer(cell) * 0.45) / uLevels;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};
