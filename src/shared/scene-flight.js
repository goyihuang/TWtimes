// 街景空拍：每個 3D 街景（臺南、安平、圓山、彰化、現代街景、臺中／臺北／大稻埕／高雄舊引擎）都能開空拍機或小飛機。
// 飛行手感與儀表沿用全臺地圖的空拍模式（src/world/flight.js、flight-ui.js），這裡只把各場景的相機接成同一個 api.flight。
//   現代引擎（OrbitControls）：飛行時暫停 controls.update，每幀直接擺相機；結束後把焦點放回前方地面。
//   舊引擎（public/app.js）：render() 看到 window.skyCam.on 就改用 skyCam.apply(camera) 擺相機。
// 打卡：街景裡只有一個地標＝這個景點（起飛時的焦點），蓋的章與全臺地圖同一枚（air-<景點 id>）。
import * as T from 'three';
import { currentScene } from './registry.js';
import { loadPlaces } from './places.js';
import { createPilot, cameraPose, makeCraft, poseCraft, AIRFRAMES, VIEWS } from '../world/flight.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 街景範圍：飛出這個半徑就被擋回來（街景只建了約 1 公里見方）
export const SKY_RANGE = { radius: 900, ceiling: 420 };

/** 起飛位置：焦點後方、略高。純函式，可測試。 */
export function launchPose(kind, cam, target) {
  const d = { x: target.x - cam.x, z: target.z - cam.z }, yaw = Math.atan2(d.x, d.z);
  const alt = kind === 'plane' ? 120 : clamp((cam.y - target.y) * 0.6 + 25, 25, 120), back = kind === 'plane' ? 260 : alt * 0.9;
  return { x: target.x - Math.sin(yaw) * back, z: target.z - Math.cos(yaw) * back, y: target.y + alt, yaw };
}
/** 擋在範圍內（水平半徑、天花板）。回傳是否撞到邊界。 */
export function keepInside(pos, center, { radius, ceiling } = SKY_RANGE) {
  const dx = pos.x - center.x, dz = pos.z - center.z, r = Math.hypot(dx, dz); let hit = false;
  if (r > radius) { pos.x = center.x + dx / r * radius; pos.z = center.z + dz / r * radius; hit = true; }
  if (pos.y > center.y + ceiling) { pos.y = center.y + ceiling; hit = true; }
  return hit;
}

let current = null, mounted = null, regP = null;
// 目前這處：今昔景點（scene-registry）或現代街景（places-101 的 id）
async function whereAmI(search = location.search) {
  regP ||= Promise.all([
    fetch(new URL('data/scene-registry.json', document.baseURI)).then(r => r.json()).then(d => d.scenes).catch(() => []),
    loadPlaces().then(d => d.places).catch(() => []),
  ]);
  const [scenes, places] = await regP, q = new URLSearchParams(search);
  const s = currentScene(scenes, search) || (q.get('place') === 'osm' ? places.find(p => p.id === q.get('id')) : null);
  return s ? { sceneId: s.id, name: s.name, lat: s.lat, lng: s.lng } : { sceneId: null, name: q.get('name') || '這裡', lat: +q.get('lat') || null, lng: +q.get('lng') || null };
}
/** scene-panel.bind 每次換場景都會呼叫；只掛一次介面，之後換掉目前的場景 API。 */
export async function mountSceneFlight(api) {
  const cam = api.camera || api.app?.camera; if (!cam || api.flight?.native) return null;
  if (api.flight?.on) return mounted;
  current = { api, ...(await whereAmI()) };
  if (!api.flight) defineFlight(api); else api.flight.reset?.();
  if (mounted) return mounted;
  const { mountFlightUI } = await import('../world/flight-ui.js');
  mounted = mountFlightUI(api, { street: true });
  return mounted;
}

function defineFlight(api) {
  const S = { pilot: null, craft: null, view: 'gimbal', input: {}, pose: null, center: new T.Vector3(), origin: null, savedUpdate: null, raf: 0, last: 0, wall: 0 };
  const camera = () => api.camera || api.app?.camera;
  const controls = () => api.controls || api.app?.controls || null;
  const scene = () => api.scene || api.app?.scene || null;
  const legacy = !!api.legacySky;
  const heightAt = (x, z) => api.groundAt?.(x, z) ?? 0;
  const M_PER_DEG = 111320;
  function target() {
    const c = controls(); if (c?.target) return c.target.clone();
    const cm = camera(), d = new T.Vector3(); cm.getWorldDirection(d);
    const k = d.y < -0.05 ? (cm.position.y - 0) / -d.y : 60; return cm.position.clone().addScaledVector(d, clamp(k, 10, 400)).setY(0);
  }
  function enter(kind = 'drone') {
    if (!AIRFRAMES[kind]) kind = 'drone';
    if (api.state?.walk) api.toggleWalk?.();
    if (S.pilot) exit(true);
    const cm = camera(), tg = target();
    if (!S.origin) S.origin = tg.clone();
    S.center.copy(S.origin);
    const L = launchPose(kind, cm.position, tg);
    S.pilot = createPilot({ kind, ...L, heightAt });
    if (kind === 'plane') { S.pilot.A = { ...S.pilot.A, clear: 25 }; }
    S.view = VIEWS[kind][0][0];
    const sc = scene();
    if (sc && !legacy) { S.craft = makeCraft(kind); sc.add(S.craft); }
    const c = controls();
    if (c) { c.enabled = false; c.autoRotate = false; S.savedUpdate = c.update; c.update = () => false; }
    if (legacy) window.skyCam = { on: true, apply: placeCamera };
    S.last = performance.now(); cancelAnimationFrame(S.raf); S.raf = requestAnimationFrame(loop);
    document.body.classList.add('sky-flying');
  }
  function exit(silent) {
    if (!S.pilot) return;
    const p = S.pilot, f = p.forward(new T.Vector3());
    cancelAnimationFrame(S.raf);
    if (S.craft) { S.craft.parent?.remove(S.craft); S.craft.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); S.craft = null; }
    S.pilot = null; const cm = camera(); cm.up.set(0, 1, 0);
    const c = controls();
    if (c) {
      if (S.savedUpdate) { c.update = S.savedUpdate; S.savedUpdate = null; }
      const dist = clamp(p.agl() * 1.5, 30, 400);
      c.target.set(p.pos.x + Math.sin(p.yaw) * dist * 0.6, 0, p.pos.z + Math.cos(p.yaw) * dist * 0.6);
      cm.position.copy(p.pos).addScaledVector(f, -6); cm.position.y += 6;
      c.enabled = true; c.update();
    }
    if (legacy && window.skyCam) { window.skyCam.on = false; api.legacyRedraw?.(); }
    document.body.classList.remove('sky-flying');
    if (!silent) api.ui?.onFlight?.(null);
  }
  function placeCamera(cm = camera()) {
    const pose = S.pose; if (!pose) return;
    cm.position.copy(pose.pos); cm.up.set(0, 1, 0); cm.lookAt(pose.look);
    if (pose.roll) { const fw = new T.Vector3().subVectors(pose.look, pose.pos).normalize(); cm.up.set(0, 1, 0).applyAxisAngle(fw, -pose.roll); cm.lookAt(pose.look); }
  }
  function loop(t) {
    S.raf = requestAnimationFrame(loop);
    const p = S.pilot; if (!p) return;
    const dt = Math.min(0.1, (t - S.last) / 1000); S.last = t;
    p.step(dt, S.input); S.input.look = 0;
    if (keepInside(p.pos, S.center)) {
      // 撞到邊界：飛機掉頭、空拍機停住
      if (p.kind === 'plane') { const back = Math.atan2(S.center.x - p.pos.x, S.center.z - p.pos.z); p.yaw += clamp(((back - p.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI, -1, 1) * dt * 2.5; }
      if (t - S.wall > 4000) { S.wall = t; api.ui?.status?.('到街景邊界了：這一區只建了約 1 公里見方，往回飛吧'); }
    }
    if (S.craft) { S.craft.userData.spin?.(dt); poseCraft(S.craft, p); }
    const pose = S.pose = cameraPose(p, S.view, S.pose || undefined);
    if (pose.pos.y < heightAt(pose.pos.x, pose.pos.z) + 1.5) pose.pos.y = heightAt(pose.pos.x, pose.pos.z) + 1.5;
    if (S.craft) S.craft.visible = pose.showCraft;
    if (!legacy) placeCamera(); else api.legacyRedraw?.();
  }
  // 經緯度：以景點座標為起飛焦點，公尺換算（街景尺度誤差可忽略）
  const toLngLat = (x, z) => { const c = current || {}, o = S.origin || { x: 0, z: 0 }; return [(c.lng ?? 121) + (x - o.x) / (M_PER_DEG * Math.cos((c.lat ?? 24) * Math.PI / 180)), (c.lat ?? 24) - (z - o.z) / M_PER_DEG]; };
  api.heightAt ||= heightAt;
  api.flight = {
    street: true, enter, exit: () => exit(), get on() { return !!S.pilot; }, get pilot() { return S.pilot; }, get input() { return S.input; },
    get view() { return S.view; }, setView(v) { if (S.pilot && VIEWS[S.pilot.kind].some(([k]) => k === v)) S.view = v; },
    pixel: false, setPixel: null, toLngLat, toWorld: () => [S.origin?.x ?? 0, S.origin?.z ?? 0],
    // 打卡地標：只有這個景點，位置＝起飛時的焦點
    landmarks() { const c = current || {}; if (!S.origin) S.origin = target(); return c.sceneId ? [{ id: c.sceneId, name: c.name || c.sceneId, city: '', x: S.origin.x, z: S.origin.z }] : []; },
    kinds: ['drone', 'plane'],
    reset() { if (!S.pilot) S.origin = null; },
  };
}
