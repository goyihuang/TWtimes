// 全臺立體地景的「圓山式」大氣：與圓山・劍潭場景（src/yuanshan/atmosphere.js）同一套光色語彙，放大到數十公里尺度。
//   ‧ 依太陽高度角內插的光色表（主光、天光、霾色、霧色）
//   ‧ 遠景空氣透視：越遠越淡、越高越稀薄，朝太陽方向帶暖色散射
//   ‧ 貼地低霧：以焦點地面高度為霧底，山谷與盆地先被填滿，山脊露出（晨昏更濃）
//   ‧ 雲層：跟著鏡頭的公告板雲，鏡頭飛高時淡出
// 只有呼叫 atmo(material) 的材質才走這套霧（以 USE_ATMO 區分），其餘材質照 three.js 原本的霧。
import * as T from 'three';

export const AU = {
  uSunDir: { value: new T.Vector3(0, 1, 0) },
  uSunScatter: { value: new T.Color('#ffd6a0') },
  uHaze: { value: 0.00004 },
  uMist: { value: new T.Vector4(0.0008, 10, 60, 0) }, // 密度（每公尺）、霧底高度、霧厚（指數衰減尺度）、未用
  uMistCol: { value: new T.Color('#d8e0e4') },
};

const C = h => new T.Color(h);
// 依太陽高度角（度）取得光色；色票取自圓山場景，強度依全臺地景的曝光重新校過
export function palette(elev) {
  const keys = [
    [-14, { sun: C('#1d2a44'), sunI: 0.0, hemiS: C('#3c4f80'), hemiG: C('#151a24'), hemiI: 0.8, fog: C('#121a28'), mist: C('#1c2638'), scat: C('#1a2236') }],
    [-4, { sun: C('#5e5a8a'), sunI: 0.0, hemiS: C('#4a4f78'), hemiG: C('#1a1820'), hemiI: 0.5, fog: C('#4a4a66'), mist: C('#5f5f78'), scat: C('#7a5a6a') }],
    [1, { sun: C('#ff7a3d'), sunI: 1.4, hemiS: C('#8f88a8'), hemiG: C('#3d2f28'), hemiI: 0.6, fog: C('#c98c6c'), mist: C('#d8a888'), scat: C('#ff9a58') }],
    [7, { sun: C('#ffb36b'), sunI: 2.5, hemiS: C('#93a3c0'), hemiG: C('#4a3e30'), hemiI: 0.52, fog: C('#dcb894'), mist: C('#ead4bc'), scat: C('#ffc888') }],
    [20, { sun: C('#fff0d8'), sunI: 2.7, hemiS: C('#9fbad8'), hemiG: C('#5a5242'), hemiI: 0.55, fog: C('#b4c4d2'), mist: C('#d5dee2'), scat: C('#ffe6c4') }],
    [60, { sun: C('#fffaf0'), sunI: 2.8, hemiS: C('#a4c0e0'), hemiG: C('#5d5848'), hemiI: 0.58, fog: C('#a9c0d6'), mist: C('#d8e2e8'), scat: C('#fff2dc') }],
  ];
  let i = 0; while (i < keys.length - 2 && elev > keys[i + 1][0]) i++;
  const [e0, a] = keys[i], [e1, b] = keys[i + 1], t = T.MathUtils.clamp((elev - e0) / (e1 - e0), 0, 1);
  const out = {}; for (const k of Object.keys(a)) out[k] = typeof a[k] === 'number' ? a[k] + (b[k] - a[k]) * t : a[k].clone().lerp(b[k], t);
  return out;
}

// 天氣：霾、低霧、雲量、陰暗
export const WEATHER_ATMO = {
  clear: { haze: 1, mist: 0.35, cloud: 0.3, dark: 0 },
  cloudy: { haze: 1.4, mist: 0.6, cloud: 0.8, dark: 0.35 },
  rain: { haze: 2.2, mist: 1.3, cloud: 1, dark: 0.6 },
  fog: { haze: 3.2, mist: 3.5, cloud: 0.5, dark: 0.25 },
};

T.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
varying float vFogDepth;
#ifdef USE_ATMO
varying vec3 vAtWorld;
#endif
#endif`;
T.ShaderChunk.fog_vertex = `#ifdef USE_FOG
vFogDepth = - mvPosition.z;
#ifdef USE_ATMO
vAtWorld = transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz);
#endif
#endif`;
T.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor;
varying float vFogDepth;
#ifdef FOG_EXP2
uniform float fogDensity;
#else
uniform float fogNear;
uniform float fogFar;
#endif
#ifdef USE_ATMO
varying vec3 vAtWorld;
uniform vec3 uSunDir; uniform vec3 uSunScatter; uniform float uHaze; uniform vec4 uMist; uniform vec3 uMistCol;
#endif
#endif`;
T.ShaderChunk.fog_fragment = `#ifdef USE_FOG
#ifdef USE_ATMO
{
  vec3 dv = vAtWorld - cameraPosition; float dist = length(dv); vec3 dir = dv / max(dist, 1e-3);
  // 空氣透視：大氣密度隨高度指數遞減（尺度 2.6 km）
  float hAvg = max(0.0, (vAtWorld.y + cameraPosition.y) * 0.5);
  float haze = 1.0 - exp(-uHaze * dist * exp(-hAvg / 2600.0));
  // 低霧：沿視線積分 exp(-(y - 霧底) / 霧厚)
  float k = 1.0 / uMist.z, y0 = max(cameraPosition.y - uMist.y, 0.0), y1 = max(vAtWorld.y - uMist.y, 0.0), dy = y1 - y0;
  float avg = abs(dy) > 1.0 ? (exp(-y0 * k) - exp(-y1 * k)) / (dy * k) : exp(-y0 * k);
  float mist = 1.0 - exp(-uMist.x * dist * clamp(avg, 0.0, 1.0));
  float toSun = pow(max(dot(dir, uSunDir), 0.0), 5.0);
  vec3 hazeCol = mix(fogColor, uSunScatter, toSun * 0.75);
  vec3 c = mix(gl_FragColor.rgb, hazeCol, clamp(haze, 0.0, 1.0));
  c = mix(c, mix(uMistCol, uSunScatter, toSun * 0.35), clamp(mist, 0.0, 0.97));
  gl_FragColor.rgb = c;
}
#else
#ifdef FOG_EXP2
float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
#else
float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
#endif
gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif
#endif`;

/** 讓材質使用全臺大氣（保留原本的 onBeforeCompile） */
export function atmo(m) {
  if (m.userData.atmo) return m; m.userData.atmo = true;
  m.defines = { ...(m.defines || {}), USE_ATMO: '' };
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => { prev?.call(m, sh, r); Object.assign(sh.uniforms, AU); };
  const key0 = m.customProgramCacheKey?.bind(m);
  m.customProgramCacheKey = () => (key0 ? key0() : '') + '|atmo';
  m.needsUpdate = true;
  return m;
}

// ── 雲：跟著鏡頭的公告板雲（圓山場景的雲放大），鏡頭高於約 40 km 淡出 ──
function cloudTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  let s = 3; const r = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 46; i++) {
    const px = 128 + (r() - 0.5) * 150, py = 140 + (r() - 0.5) * 60 - Math.abs(px - 128) * 0.15, rad = 22 + r() * 46;
    const g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.6, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(px, py, rad, 0, 7); x.fill();
  }
  return new T.CanvasTexture(c);
}
export function makeClouds(N = 70) {
  const U = { tCloud: { value: cloudTexture() }, uSunCol: { value: new T.Color() }, uAmb: { value: new T.Color() }, uSunDir: AU.uSunDir, uCover: { value: 0.3 }, uDark: { value: 0 }, uFog: { value: new T.Color() }, uTime: { value: 0 }, uCenter: { value: new T.Vector3() }, uScale: { value: 1 }, uFade: { value: 1 } };
  const geo = new T.PlaneGeometry(1, 1);
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: U, fog: false,
    vertexShader: `attribute vec4 aCloud; uniform float uTime; uniform vec3 uCenter; uniform float uScale; varying vec2 vUv; varying float vSeed; varying vec3 vW;
      void main(){ vUv = uv; vSeed = aCloud.w; vec3 c = instanceMatrix[3].xyz;
        c.x = mod(c.x * uScale + uTime * (5.0 + aCloud.w * 4.0) - uCenter.x + 1.0e7, 2.0 * 15000.0 * uScale) - 15000.0 * uScale + uCenter.x;
        c.z = mod(c.z * uScale - uCenter.z + 1.0e7, 2.0 * 15000.0 * uScale) - 15000.0 * uScale + uCenter.z;
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 p = c + (right * position.x * aCloud.x + up * position.y * aCloud.y) * mix(1.0, uScale, 0.6); vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform sampler2D tCloud; uniform vec3 uSunCol; uniform vec3 uAmb; uniform vec3 uSunDir; uniform float uCover; uniform float uDark; uniform vec3 uFog; uniform float uFade; uniform float uScale; varying vec2 vUv; varying float vSeed; varying vec3 vW;
      void main(){ vec4 t = texture2D(tCloud, vUv); float a = t.a * smoothstep(1.0 - uCover, 1.0 - uCover + 0.25, vSeed * 0.85 + 0.15);
        if (a < 0.01) discard;
        float top = smoothstep(0.2, 0.9, vUv.y);
        vec3 toC = normalize(vW - cameraPosition); float fwd = pow(max(dot(toC, uSunDir), 0.0), 6.0);
        vec3 col = mix(uAmb * 0.85, uSunCol, 0.35 + 0.45 * top) + uSunCol * fwd * 0.8 * (1.0 - t.a);
        col = mix(col, col * 0.45 + uAmb * 0.2, uDark);
        float d = length(vW - cameraPosition); col = mix(col, uFog, smoothstep(6000.0 * uScale, 18000.0 * uScale, d) * 0.75);
        gl_FragColor = vec4(col, a * 0.88 * uFade); }`,
  });
  const mesh = new T.InstancedMesh(geo, mat, N), a = new Float32Array(N * 4), m4 = new T.Matrix4();
  let s = 9; const R = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < N; i++) {
    const sz = 1400 + R() * 3000;
    m4.makeTranslation((R() - 0.5) * 30000, 1700 + R() * 1400, (R() - 0.5) * 30000); mesh.setMatrixAt(i, m4); a.set([sz, sz * (0.32 + R() * 0.22), 0, R()], i * 4);
  }
  geo.setAttribute('aCloud', new T.InstancedBufferAttribute(a, 4)); mesh.frustumCulled = false; mesh.renderOrder = 5;
  mesh.userData.U = U;
  return mesh;
}
