// 臺南驛站房：全站共用的同一組模型與外觀（3D 年代場景、全臺街景、圖鑑對照都從這裡取）。
// 改站房外觀（招牌、漆色、鷹架）只改這個檔，所有用到臺南驛的地方一起更新。
// 本地座標：x 沿站房長軸（面向正面往右為 +x）、z 朝站前；原點為 OSM relation 6477070 外框中心。
import * as T from 'three';
import { signTexture, canvasTex } from '../tainan/kit.js';

export * from './tainan-station-geo.js';

// 依年代外觀（era.skin、era.sign、era.scaffold）把站房模型穿上衣服
// hooks.glass / hooks.wet / hooks.clocks：場景要控制夜燈、雨濕、電子鐘時傳入陣列收集
export function dressStation(src, era, hooks = {}) {
  if (!src) return new T.Group();
  const glassMats = hooks.glass || [], stationWet = hooks.wet || [], clockFaces = hooks.clocks || [];
  const s = src.clone(true); const swap = new Map();
  s.traverse(o => {
    if (!o.isMesh) return; o.castShadow = o.receiveShadow = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const out = mats.map(m => {
      if (!swap.has(m)) {
        const c = m.clone();
        if (c.name === 'tn_tile' && era.skin === 'paint') { c.color.set(era.id === '1970' ? 0xe9e3d2 : 0xf1efe8); c.map = null; c.roughness = 0.82; }
        if (c.name === 'tn_trim' && era.skin === 'paint') c.color.set(0xf6f4ee);
        if (c.name === 'tn_plinth' && era.skin === 'paint') c.color.set(era.id === '1970' ? 0xbab3a2 : 0xd2cfc6);
        if (/glass/.test(c.name)) { c.emissive = new T.Color(0xffc887); c.emissiveMap = c.map; c.emissiveIntensity = 0; c.envMapIntensity = 1.4; glassMats.push(c); }
        if (/tile|trim|plinth|kawara|roof/.test(c.name)) stationWet.push({ m: c, rough: c.roughness, color: c.color.clone() });
        swap.set(m, c);
      }
      return swap.get(m);
    });
    o.material = Array.isArray(o.material) ? out : out[0];
  });
  const grp = new T.Group(); grp.add(s);
  if (era.sign === '1970') {
    const b = new T.Mesh(new T.BoxGeometry(13, 1.9, 0.3), new T.MeshStandardMaterial({ map: signTexture('臺南車站', { w: 1024, h: 150, font: '900 120px serif', fg: '#9b1c1c', bg: '#f3efe3' }), roughness: 0.6 }));
    b.position.set(-4, 16.0, 14.4); grp.add(b);
  }
  if (era.sign === '2019') {
    const chars = ['台', '南', '車', '站'];
    chars.forEach((ch, i) => { const m = new T.Mesh(new T.BoxGeometry(2.2, 2.2, 0.5), new T.MeshStandardMaterial({ map: signTexture(ch, { fg: '#1f4fa8' }), emissiveMap: signTexture(ch, { fg: '#1f4fa8' }), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.5 })); m.position.set(-4 + (i - 1.5) * 5.6, 16.6, 13.6); grp.add(m); glassMats.push(m.material); m.material.userData.sign = true; });
    const logo = new T.Mesh(new T.BoxGeometry(1.9, 1.9, 0.5), new T.MeshStandardMaterial({ map: signTexture('㊣', { fg: '#1f4fa8', font: '900 150px sans-serif' }) })); logo.position.set(-17.2, 16.4, 13.6); grp.add(logo);
    const en = new T.Mesh(new T.BoxGeometry(3.2, 1.6, 0.5), new T.MeshStandardMaterial({ map: signTexture('TAINAN STATION', { w: 512, h: 256, fg: '#1f4fa8', font: '900 64px sans-serif' }) })); en.position.set(9.2, 16.3, 13.6); grp.add(en);
    const clkTex = canvasTex(256, 96, () => {}); clockFaces.push(clkTex);
    const clk = new T.Mesh(new T.BoxGeometry(4.8, 1.6, 0.6), new T.MeshStandardMaterial({ color: 0x111111, emissive: 0xff3a2a, emissiveIntensity: 0.8, emissiveMap: clkTex }));
    clk.position.set(-4, 12.6, 14.9); grp.add(clk);
    const pole = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 6), new T.MeshStandardMaterial({ color: 0xdddddd, metalness: 0.7 })); pole.position.set(-4, 18, 8); grp.add(pole);
  }
  if (era.scaffold) grp.add(scaffold());
  return grp;
}

export function scaffold() {
  // 修復停擺期間的鷹架與帆布（依 2024 新聞稿照片：主體包覆、門廊外露）
  const g = new T.Group(), parts = [], pole = new T.CylinderGeometry(0.05, 0.05, 1, 6);
  const boxes = [[-20.4, 12.4, -17.9, 14.9, 16.6], [12.4, 24.9, -17.9, 6.3, 12.2], [-27.6, -20.4, -17.9, 3.1, 12.2]];
  const sheetTex = canvasTex(256, 256, (c) => { c.fillStyle = '#eef0ee'; c.fillRect(0, 0, 256, 256); c.strokeStyle = 'rgba(120,130,130,.45)'; c.lineWidth = 2; for (let k = 0; k <= 256; k += 32) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k, 256); c.moveTo(0, k); c.lineTo(256, k); c.stroke(); } });
  sheetTex.repeat.set(1, 1);
  const sheet = new T.MeshStandardMaterial({ map: sheetTex, transparent: true, opacity: 0.86, roughness: 0.6, side: T.DoubleSide });
  const ms = [];
  for (const [x0, x1, z0, z1, h] of boxes) {
    for (const [ax, az, bx, bz] of [[x0, z1, x1, z1], [x1, z0, x1, z1], [x0, z0, x0, z1], [x0, z0, x1, z0]]) {
      const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 1.8);
      for (let k = 0; k <= n; k++) { const t = k / n; ms.push(new T.Matrix4().compose(new T.Vector3(ax + (bx - ax) * t, h / 2, az + (bz - az) * t), new T.Quaternion(), new T.Vector3(1, h, 1))); }
      const p = new T.Mesh(new T.PlaneGeometry(L, h - 2.6), sheet); p.position.set((ax + bx) / 2, 2.6 + (h - 2.6) / 2, (az + bz) / 2); p.rotation.y = Math.atan2(-(bz - az), bx - ax); p.castShadow = true; g.add(p);
      sheet.map.repeat.set(L / 4, h / 4);
      const tin = new T.Mesh(new T.PlaneGeometry(L, 2.6), new T.MeshStandardMaterial({ color: 0x8fa3a0, metalness: 0.5, roughness: 0.5, side: T.DoubleSide })); tin.position.set((ax + bx) / 2, 1.3, (az + bz) / 2); tin.rotation.y = p.rotation.y; tin.castShadow = true; g.add(tin);
    }
  }
  const im = new T.InstancedMesh(pole, new T.MeshStandardMaterial({ color: 0x7d8486, metalness: 0.7, roughness: 0.4 }), ms.length); ms.forEach((m, i) => im.setMatrixAt(i, m)); g.add(im);
  return g;
}

