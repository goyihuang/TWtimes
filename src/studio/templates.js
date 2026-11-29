// 片場範本：打開就有一個能拍的場景。每個範本是一個產生場景檔的函式（座標公尺，+Z 南、+X 東）。
import { emptyDoc, newId } from './doc.js';

const it = (asset, at, yaw = 0, params = {}, extra = {}) => ({ id: newId(), asset, at, y: 0, yaw, scale: 1, params, ...extra });
const key = (t, pos, target, focal = 35, roll = 0) => ({ t, pos, target, focal, roll });

export const TEMPLATES = {
  showa: {
    name: '日治站前街（臺中驛）', note: '1917 紅磚站房、泥土大街、兩排騎樓街屋、人力車與鑄鐵路燈。鏡頭沿大街推向站房。',
    make() {
      const d = emptyDoc('日治站前街');
      d.env = { ...d.env, hour: 16.2, ground: 'dirt', lut: 'showa', lutAmt: 0.55, grain: 0.3, vignette: 0.35 };
      d.items = [
        it('taichung-1917', [0, -78]),
        it('road', [0, 8], 0, { length: 110, width: 14, walk: 0, surface: 'dirt' }),
        it('shop-row', [-13.5, 12], 90, { era: 'old', count: 9, width: 5.5, depth: 12, floors: 2, vary: 1, arcade: 2.25, seed: 11 }),
        it('shop-row', [13.5, 12], -90, { era: 'old', count: 9, width: 5.5, depth: 12, floors: 2, vary: 1, arcade: 2.25, seed: 37 }),
        ...[-20, 0, 20, 40].flatMap(z => [it('lamp', [-6.4, z], 90, { style: 'showa' }), it('lamp', [6.4, z + 10], -90, { style: 'showa' })]),
        ...[-28, 2, 32].map(z => it('pole', [7.2, z], 0, { kind: 'wood' })),
        it('rickshaw', [-4, -34], 160), it('rickshaw', [-1.8, -35], 175), it('rickshaw', [3.5, -31], -150, { hood: false }),
        it('crowd-old', [0, 16]),
        it('standin', [1.2, 28], 180, { label: 'A', color: '#d2573c' }), it('standin', [-1.4, 30], 160, { label: 'B', color: '#3c7bd2', h: 1.6 }),
        it('palm', [-10, -52], 0, { scale: 1.3 }), it('palm', [10, -52], 0, { scale: 1.3 }),
      ];
      d.shot = { ...d.shot, aspect: '2.39', focal: 35, fstop: 0, focus: 0, keys: [key(0, [0, 1.6, 52], [0, 4.5, -40], 35), key(10, [0, 2.2, 22], [0, 6, -70], 40)], cam: { pos: [0, 1.6, 52], target: [0, 4.5, -40], focal: 35, roll: 0 } };
      return d;
    },
  },
  qing: {
    name: '府城北門外（清末）', note: '承恩門、城牆、護城河與城外稻田。鏡頭從田埂升起越過護城河看城樓。',
    make() {
      const d = emptyDoc('府城北門外');
      d.env = { ...d.env, hour: 7.4, ground: 'grass', fog: 0.15, lut: 'qing', lutAmt: 0.7, grain: 0.35, vignette: 0.4 };
      d.items = [
        it('gate-beimen', [0, 0]),
        it('city-wall', [-30, 0], 0, { length: 44, h: 6 }), it('city-wall', [30, 0], 0, { length: 44, h: 6 }),
        it('water', [0, 16], 90, { length: 140, width: 12, bank: 'stone' }),
        it('road', [0, 40], 0, { length: 60, width: 5, walk: 0, surface: 'dirt' }),
        it('paddy', [-26, 44], 0, { w: 36, d: 30, stage: 'water' }), it('paddy', [26, 44], 0, { w: 36, d: 30, stage: 'green' }),
        it('tree', [-16, 30], 0, { scale: 1.5 }), it('tree', [9, 58], 0, { scale: 1.2 }),
        it('standin', [0.6, 50], 180, { label: '挑夫', color: '#8a6a3c' }),
      ];
      d.shot = { ...d.shot, aspect: '1.85', focal: 28, keys: [key(0, [-6, 1.2, 70], [0, 4, 20], 28), key(6, [-3, 6, 52], [0, 7, 0], 28), key(12, [2, 18, 36], [0, 6, -6], 32)], cam: { pos: [-6, 1.2, 70], target: [0, 4, 20], focal: 28, roll: 0 } };
      return d;
    },
  },
  now: {
    name: '現代站前（臺中車站）', note: '舊站房與高架新站、柏油大道、現代街屋、公車汽車與椰子樹。鏡頭沿站前橫移。',
    make() {
      const d = emptyDoc('現代站前');
      d.env = { ...d.env, hour: 17.3, weather: 'clear', ground: 'asphalt', lut: 'now', lutAmt: 0.6, grain: 0.08 };
      d.items = [
        it('taichung-2016', [0, -70]),
        it('road', [0, 12], 0, { length: 120, width: 18, walk: 3, surface: 'asphalt', lines: true }),
        it('shop-row', [-19.5, 14], 90, { era: 'new', count: 8, width: 6, depth: 14, floors: 5, vary: 2, arcade: 2, seed: 5 }),
        it('shop-row', [19.5, 14], -90, { era: 'new', count: 8, width: 6, depth: 14, floors: 5, vary: 2, arcade: 2, seed: 23 }),
        it('block', [-30, 60], 0, { w: 24, d: 20, h: 60, kind: 'glass', wall: '#9aa6a8' }),
        it('bus', [-3.5, 0], 0, { color: '#3f6f8a' }), it('car', [3.5, 18], 180, { color: '#b8b4aa' }), it('car', [-3.5, 30], 0, { color: '#7a2a22' }),
        ...[-20, 5, 30].flatMap(z => [it('lamp', [-10, z], 90, { style: 'modern', h: 8 }), it('lamp', [10, z + 12], -90, { style: 'modern', h: 8 })]),
        ...[-40, -50].flatMap(z => [it('palm', [-12, z]), it('palm', [12, z])]),
        it('crowd-now', [0, 22]),
      ];
      d.shot = { ...d.shot, aspect: '16:9', focal: 50, fstop: 2.8, focus: 0, keys: [key(0, [-7, 1.7, 44], [-4, 4, 0], 50), key(9, [7, 1.7, 44], [4, 4, 0], 50)], cam: { pos: [-7, 1.7, 44], target: [-4, 4, 0], focal: 50, roll: 0 } };
      return d;
    },
  },
  blank: {
    name: '空白片場', note: '只有一條路。從左邊建物庫拖進來開始搭。',
    make() { const d = emptyDoc('空白片場'); d.items = [it('road', [0, 0], 0, { length: 80, width: 10, walk: 2, surface: 'dirt' })]; d.shot.keys = []; d.shot.cam = { pos: [0, 1.7, 36], target: [0, 3, 0], focal: 35, roll: 0 }; return d; },
  },
};
