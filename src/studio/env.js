// 片場環境：天空（Sky）、太陽與陰影、時刻、天氣（晴／陰／雨／霧／揚塵）、地面、夜間路燈，以及鏡頭的後製（景深、年代調色、暗角、顆粒）。
// 方位：+X 東、+Z 南（太陽從南邊照，正面朝 +Z 的建物白天受光）。
import * as T from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { LUTPass } from 'three/addons/postprocessing/LUTPass.js';
import { lutData } from '../shared/look.js';

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 時刻 → 太陽仰角、方位（度）。6 點東昇、12 點最高（約 62°，臺灣中緯度）、18 點西落 */
export function sunAt(hour) {
  const k = (hour - 6) / 12, below = k < 0 ? -k : k - 1; // 夜裡離日出／日落多遠（半天為 1）
  const elevation = k >= 0 && k <= 1 ? 62 * Math.sin(Math.PI * k) : -18 * Math.sin(Math.PI * Math.min(1, below));
  const azimuth = 90 + 180 * k; // 從東（90）經南（180）到西（270）
  return { elevation, azimuth };
}

const WEATHER = {
  clear: { turb: 2.5, ray: 1.2, sun: 1, amb: 1, fog: 0, tint: '#ffffff' },
  cloudy: { turb: 14, ray: 3, sun: 0.28, amb: 1.25, fog: 0.004, tint: '#c9ccd0' },
  rain: { turb: 18, ray: 3.5, sun: 0.12, amb: 1.05, fog: 0.009, tint: '#a9b0b6' },
  fog: { turb: 10, ray: 2, sun: 0.35, amb: 1.2, fog: 0.022, tint: '#d4d6d4' },
  dust: { turb: 12, ray: 0.6, sun: 0.6, amb: 1.1, fog: 0.012, tint: '#d9c39c' },
};

export function createEnv(scene, renderer) {
  const sky = new Sky(); sky.scale.setScalar(9000); scene.add(sky);
  const su = sky.material.uniforms; su.mieCoefficient.value = 0.005; su.mieDirectionalG.value = 0.8;
  const sun = new T.DirectionalLight('#fff2dc', 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 600 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const hemi = new T.HemisphereLight('#dfe8f0', '#8a7d68', 1); scene.add(hemi);
  scene.fog = new T.FogExp2('#c8cdd0', 0);
  // 星空：夜晚才出現
  const sg = new T.BufferGeometry(), sp = [];
  for (let i = 0; i < 1800; i++) { const a = Math.random() * Math.PI * 2, e = Math.asin(Math.random()) , r = 4000; sp.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r + 50, Math.sin(a) * Math.cos(e) * r); }
  sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3));
  const stars = new T.Points(sg, new T.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })); scene.add(stars);
  // 雨絲：跟著鏡頭的一團線段
  const RN = 5000, rg = new T.BufferGeometry(), rp = new Float32Array(RN * 6), seeds = new Float32Array(RN * 3);
  for (let i = 0; i < RN; i++) { seeds[i * 3] = (Math.random() - 0.5) * 70; seeds[i * 3 + 1] = Math.random() * 40; seeds[i * 3 + 2] = (Math.random() - 0.5) * 70; }
  rg.setAttribute('position', new T.BufferAttribute(rp, 3));
  const rain = new T.LineSegments(rg, new T.LineBasicMaterial({ color: '#c9d3da', transparent: true, opacity: 0.45, depthWrite: false })); rain.frustumCulled = false; rain.visible = false; scene.add(rain);
  // 地面
  const ground = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshStandardMaterial({ color: '#b9a483', roughness: 0.97 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.name = '地面'; ground.userData.isGround = true; scene.add(ground);
  const GROUND = { dirt: ['#b5a07f', 'gravel', 6], grass: ['#7c955a', 'gravel', 5], asphalt: ['#8a8985', 'asphalt', 8], pavers: ['#cdb39d', 'pavers', 3], concrete: ['#bdb7aa', 'concrete', 5], studio: ['#9a9a96', null, 1] };
  let groundKey = '', state = { hour: 15, weather: 'clear', fog: 0, lights: true }, night = 0;

  function setGround(kind, size) {
    if (groundKey !== kind + size) {
      groundKey = kind + size; const [c, tex, per] = GROUND[kind] || GROUND.dirt;
      ground.scale.set(size, size, 1); ground.material.color.set(c);
      ground.material.map?.dispose(); ground.material.map = null;
      if (tex && window.streetTexture) { const t = window.streetTexture(tex).clone(); t.needsUpdate = true; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(size / per, size / per); ground.material.map = t; }
      ground.material.needsUpdate = true;
    }
  }
  function apply(env) {
    state = { ...state, ...env }; const W = WEATHER[state.weather] || WEATHER.clear;
    const { elevation, azimuth } = sunAt(state.hour), phi = T.MathUtils.degToRad(90 - elevation), th = T.MathUtils.degToRad(azimuth);
    // 方位角從北順時針量：東＝+X、南＝+Z
    const dir = new T.Vector3(Math.sin(th) * Math.sin(phi), Math.cos(phi), -Math.cos(th) * Math.sin(phi));
    su.sunPosition.value.copy(dir); su.turbidity.value = W.turb; su.rayleigh.value = W.ray;
    night = smoothstep(4, -7, elevation); const golden = smoothstep(25, 4, elevation) * (1 - night);
    sun.color.set('#fff3e0').lerp(new T.Color('#ffb46e'), golden);
    sun.intensity = 3.1 * W.sun * smoothstep(-3, 6, elevation);
    sun.userData.dir = dir;
    hemi.intensity = (0.55 + 0.6 * (1 - night)) * W.amb * (1 - night * 0.75);
    hemi.color.set(night > 0.5 ? '#6e7f9e' : '#dfe8f0'); hemi.groundColor.set(night > 0.5 ? '#2c2f36' : '#8a7d68');
    const fogC = new T.Color(W.tint).multiplyScalar(1 - night * 0.82).lerp(new T.Color('#e0b48a'), golden * 0.35);
    scene.fog.color.copy(fogC); scene.fog.density = W.fog + state.fog * 0.04;
    stars.material.opacity = night * (state.weather === 'clear' ? 0.9 : 0.15);
    rain.visible = state.weather === 'rain';
    renderer.toneMappingExposure = 0.62 + 0.25 * (1 - night) - (state.weather === 'clear' ? 0 : 0.04);
    setGround(state.ground || 'dirt', state.groundSize || 240);
    scene.traverse(o => { const L = o.userData?.nightLight; if (!L) return; const on = state.lights !== false ? night : 0; L.light.intensity = L.power * on; L.glow.emissiveIntensity = 3.5 * on; });
  }
  /** 每幀：太陽陰影跟著焦點、雨絲跟著鏡頭 */
  function tick(camera, focus, t) {
    const dir = sun.userData.dir || new T.Vector3(0, 1, 0);
    sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(dir, 300);
    if (rain.visible) {
      const c = camera.position;
      for (let i = 0; i < RN; i++) {
        const x = c.x + seeds[i * 3], z = c.z + seeds[i * 3 + 2], y = ((seeds[i * 3 + 1] - t * 18) % 40 + 40) % 40 + c.y - 15;
        rp.set([x, y, z, x - 0.05, y + 0.7, z + 0.02], i * 6);
      }
      rg.attributes.position.needsUpdate = true;
    }
  }
  return { apply, tick, sky, sun, ground, get night() { return night; } };
}

// ── 鏡頭後製 ──
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.3 }, uGrain: { value: 0.1 }, uTime: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uVig, uGrain, uTime; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec2 q = vUv - 0.5; c *= 1.0 - uVig * smoothstep(0.25, 0.85, length(q * vec2(1.15, 1.0)));
      c += (h(vUv * 917.0 + uTime) - 0.5) * uGrain * 0.16;
      gl_FragColor = vec4(c, 1.0);
    }`,
};
const lutCache = new Map();
function lutTex(key) {
  if (lutCache.has(key)) return lutCache.get(key);
  const N = 32, t = new T.Data3DTexture(lutData(key, N), N, N, N);
  Object.assign(t, { format: T.RGBAFormat, type: T.UnsignedByteType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, wrapS: T.ClampToEdgeWrapping, wrapT: T.ClampToEdgeWrapping, wrapR: T.ClampToEdgeWrapping, unpackAlignment: 1, needsUpdate: true });
  lutCache.set(key, t); return t;
}
/** 光圈 f 值、焦距、對焦距離 → BokehPass 參數（經驗值：f 越小、焦距越長越糊） */
export const bokehAperture = (fstop, focal) => fstop > 0 ? 0.00016 * Math.pow(focal / 35, 1.6) * (2.8 / fstop) : 0;

export function createPost(renderer, scene, camera) {
  const comp = new EffectComposer(renderer), render = new RenderPass(scene, camera);
  const bokeh = new BokehPass(scene, camera, { focus: 20, aperture: 0, maxblur: 0.012 }); bokeh.enabled = false;
  const out = new OutputPass(), lut = new LUTPass({ lut: lutTex('none'), intensity: 1 }); lut.enabled = false;
  const grade = new ShaderPass(GradeShader);
  [render, bokeh, out, lut, grade].forEach(p => comp.addPass(p));
  return {
    composer: comp,
    set({ fstop = 0, focal = 35, focus = 20, lut: key = 'none', lutAmt = 1, vignette = 0.3, grain = 0.1 }) {
      const ap = bokehAperture(fstop, focal); bokeh.enabled = ap > 0;
      bokeh.uniforms.focus.value = focus; bokeh.uniforms.aperture.value = ap; bokeh.uniforms.maxblur.value = 0.014;
      lut.enabled = key !== 'none' && lutAmt > 0; lut.lut = lutTex(key); lut.intensity = lutAmt;
      grade.uniforms.uVig.value = vignette; grade.uniforms.uGrain.value = grain;
    },
    render(t) { grade.uniforms.uTime.value = t % 10; comp.render(); },
    setSize(w, h) { comp.setSize(w, h); },
  };
}
