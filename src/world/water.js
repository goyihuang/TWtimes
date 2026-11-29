// 水面、地表細節與雲海（全臺立體地景）：
//   ‧ patchWater(m)：海面與年代湖面加上程序生成的波紋法線（兩組隨時間漂移的雜訊），遠處自動變平，避免閃爍
//   ‧ patchTerrain(m)：地形材質——貼圖上的河川、水庫、魚塭（偏藍的像素）變成會反光、有波紋的水；
//                     陡坡露出岩壁色；近看加細部明暗，遠看加大尺度色塊，山不再像一張平貼的照片
//   ‧ createCloudSea()：指定高度的雲海（數層雜訊平面疊出厚度），晨昏被染色，山頭從雲裡露出
// 都沿用 onBeforeCompile 串接（先呼叫原本的 patch），與古地圖、時代層、大氣霧可以同時使用。
import * as T from 'three';
import { AU } from './atmo.js';

export const WU = {
  uTime: { value: 0 },
  uWave: { value: 1 },        // 波紋強度（風雨大時加大）
  uDetail: { value: 1 },      // 地表細節強度（古地圖疊上時減弱，免得把地圖洗色）
  uExag: { value: 1 },        // 地形起伏倍率（換算真實海拔）
  uCanopy: { value: 1 },      // 山區林冠色（遠看大片樹林；樹木關閉時為 0）
};

// 共用 GLSL：值雜訊、fbm、波紋高度場的梯度
const NOISE = `
float wn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453), b = fract(sin(dot(i + vec2(1., 0.), vec2(127.1, 311.7))) * 43758.5453);
  float c = fract(sin(dot(i + vec2(0., 1.), vec2(127.1, 311.7))) * 43758.5453), d = fract(sin(dot(i + vec2(1., 1.), vec2(127.1, 311.7))) * 43758.5453);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
float wfbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * wn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
// 波紋：兩組不同方向、速度的雜訊，回傳高度梯度（世界 xz）
vec2 ripple(vec2 w, float t){
  vec2 e = vec2(.35, 0.);
  vec2 p1 = w / 9. + vec2(t * .25, t * .11), p2 = w / 23. - vec2(t * .07, t * .19);
  float h = wfbm(p1) + .7 * wfbm(p2);
  float hx = wfbm(p1 + e.xy) + .7 * wfbm(p2 + e.xy / 2.55), hz = wfbm(p1 + e.yx) + .7 * wfbm(p2 + e.yx / 2.55);
  return vec2(hx - h, hz - h) / e.x;
}`;

function chain(m, key, fn) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => { prev?.call(m, sh, r); fn(sh); };
  const key0 = m.customProgramCacheKey?.bind(m);
  m.customProgramCacheKey = () => (key0 ? key0() : '') + '|' + key;
  m.needsUpdate = true;
  return m;
}
const addWorldPos = sh => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
    .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.)).xyz;');
};
// 把世界空間的波紋梯度轉成視空間法線擾動，距離越遠越平（像素塞不下波紋時會閃）
const PERTURB = (mask) => `{
  float dd = length(vWPos - cameraPosition), fade = ${mask} * uWave / (1. + dd / 2500.);
  if (fade > .002) { vec2 g = ripple(vWPos.xz, uTime) * .16 * fade;
    vec3 nw = normalize(vec3(-g.x, 1., -g.y)); vec3 nv = normalize(mat3(viewMatrix) * nw);
    normal = normalize(mix(normal, nv, clamp(fade * 3., 0., .85))); }
}`;

/** 海面、年代湖面 */
export function patchWater(m) {
  return chain(m, 'water', sh => {
    Object.assign(sh.uniforms, WU); addWorldPos(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWPos; uniform float uTime; uniform float uWave;\n${NOISE}`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + PERTURB('1.'));
  });
}

/** 地形：水體反光＋波紋、陡坡岩壁、細部與大尺度色塊 */
export function patchTerrain(m) {
  return chain(m, 'terrain', sh => {
    Object.assign(sh.uniforms, WU); addWorldPos(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWPos; uniform float uTime; uniform float uWave; uniform float uDetail; uniform float uExag; uniform float uCanopy; float vWater;\n${NOISE}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      {
        float dd = length(vWPos - cameraPosition);
        // 水：貼圖藍色明顯高於紅色的像素（與時代層 uLand 的判斷相同）
        vWater = smoothstep(.03, .09, diffuseColor.b - diffuseColor.r);
        roughnessFactor = mix(roughnessFactor, .14, vWater * .9);
        // 陡坡岩壁：世界法線 y 小的地方混入岩色（保留原本明暗）
        vec3 wn0 = normalize(transpose(mat3(viewMatrix)) * normalize(vNormal));
        float steep = smoothstep(.82, .6, abs(wn0.y)) * (1. - vWater) * uDetail;
        float l = dot(diffuseColor.rgb, vec3(.299, .587, .114));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.50, .47, .42) * (.55 + .9 * l), steep * .55);
        // 林冠：海拔 150–3000 m、偏綠的山坡染成深綠帶斑駁，遠看就是連片的樹林（近處交給看板樹與立體樹）
        float elev = vWPos.y / uExag, green = smoothstep(.0, .05, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
        float canopy = smoothstep(150., 400., elev) * (1. - smoothstep(2900., 3400., elev)) * green * (1. - vWater) * (1. - steep) * uCanopy * uDetail;
        float blot = wfbm(vWPos.xz / 90.);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.035, .07, .02), vec3(.075, .12, .04), blot) * (.8 + 1.2 * l), canopy * mix(.35, .6, smoothstep(1500., 9000., dd)));
        // 細部：近看 6–40 m 尺度的明暗，遠看 2–8 km 尺度的色塊
        float nearK = 1. - smoothstep(600., 3500., dd), farK = smoothstep(2000., 12000., dd);
        float fine = wfbm(vWPos.xz / 7.) - .5, macro = wfbm(vWPos.xz / 2600.) - .5;
        diffuseColor.rgb *= 1. + (fine * .22 * nearK + macro * .18 * farK) * (1. - vWater * .8) * uDetail;
      }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + PERTURB('vWater'));
  });
}

/**
 * 雲海：height 為海拔（公尺，畫面座標已乘地形倍率），0 = 關閉。CU：雲的光色 uniforms（makeClouds 的 userData.U）。
 * 四層半透明雜訊平面疊出厚度，跟著鏡頭水平移動；遠處交給大氣霧。
 */
export function createCloudSea(CU) {
  const U = { uH: { value: 0 }, uLayer: { value: 0 }, uCover: { value: 0.55 }, uSunCol: CU.uSunCol, uAmb: CU.uAmb, uTime: WU.uTime };
  const mat = new T.ShaderMaterial({
    uniforms: Object.assign(T.UniformsUtils.merge([T.UniformsLib.fog]), U, AU), fog: true, defines: { USE_ATMO: '' },
    transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: `attribute float aLayer; varying vec3 vW; varying float vL;
      #include <fog_pars_vertex>
      void main(){ vL = aLayer; vec4 wp = modelMatrix * vec4(position, 1.); vW = wp.xyz;
        vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uCover; uniform vec3 uSunCol; uniform vec3 uAmb; uniform float uTime; varying vec3 vW; varying float vL;
      #include <fog_pars_fragment>
      ${NOISE}
      void main(){
        vec2 p = vW.xz / 2400. + vec2(uTime * .004, uTime * .0015);
        float n = wfbm(p) * .65 + wfbm(p * 3.1 + 5.) * .35;
        float th = uCover + (vL - 1.5) * .06;                 // 上層較稀
        float a = smoothstep(1. - th - .08, 1. - th + .18, n);
        float dd = length(vW.xz - cameraPosition.xz); a *= 1. - smoothstep(45000., 90000., dd);
        if (a < .01) discard;
        float top = vL / 3.;
        vec3 toC = normalize(vW - cameraPosition); float fwd = pow(max(dot(toC, uSunDir), 0.), 4.);
        vec3 col = mix(uAmb * .9, uSunCol * 1.05, .45 + .4 * top) + uSunCol * fwd * .5;
        gl_FragColor = vec4(col, a * (.42 + .18 * top));
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  // 四層平面合成一個幾何（各層差 14 m）
  const g = new T.BufferGeometry(), N = 4, pos = [], lay = [], idx = [];
  for (let k = 0; k < N; k++) { const y = k * 14, b = k * 4; pos.push(-1, y, -1, 1, y, -1, 1, y, 1, -1, y, 1); lay.push(k, k, k, k); idx.push(b, b + 2, b + 1, b, b + 3, b + 2); }
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aLayer', new T.Float32BufferAttribute(lay, 1)); g.setIndex(idx);
  const mesh = new T.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false; mesh.name = 'cloud-sea';
  return {
    mesh, uniforms: U,
    /** h：畫面座標的雲頂高度（0 關閉）；cam：鏡頭 */
    update(h, cam) {
      mesh.visible = h > 0; if (!mesh.visible) return;
      mesh.position.set(cam.position.x, h - 42, cam.position.z); mesh.scale.set(90000, 1, 90000);
    },
  };
}
