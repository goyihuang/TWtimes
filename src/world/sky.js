// 夜空：真實星空（d3-celestial 6 等星表，約五千顆，依星等定大小、依色指數上色）與依月相畫的月亮。
// 位置由 astro.js 依日期、時刻、經緯度算出；天黑才淡入，地形會遮住地平線下的星。
import * as T from 'three';
import { toHorizon, dirOf } from './astro.js';

// B−V 色指數 → 顏色（藍白到橘紅）
function bvColor(bv) {
  const t = Math.max(0, Math.min(1, (bv + 0.3) / 2.0));
  return new T.Color().setRGB(0.72 + 0.28 * Math.min(1, t * 2), 0.8 + 0.15 * (1 - Math.abs(t - 0.35) * 2), 1 - 0.55 * t);
}
function moonTexture(phase) {
  // phase：0 新月、180 滿月（度）。逐像素算球面受光：光源方向 (sin φ, 0, −cos φ)，盈月右亮、虧月左亮
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = S * 0.4, cx = S / 2;
  const img = g.createImageData(S, S), P = phase * Math.PI / 180, L = [Math.sin(P), 0, -Math.cos(P)];
  const mare = (x, y) => [[-.25, -.2, .22], [.12, -.3, .16], [.2, .05, .2], [-.1, .25, .14], [-.35, .15, .1]].some(([a, b, rr]) => (x - a) ** 2 + (y - b) ** 2 < rr * rr);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = (i + 0.5 - cx) / r, y = (j + 0.5 - cx) / r, d2 = x * x + y * y, k = (j * S + i) * 4;
    if (d2 > 1) { const gl = Math.max(0, 1 - (Math.sqrt(d2) - 1) / 0.22); img.data.set([220, 230, 255, 70 * gl * gl], k); continue; }
    const z = Math.sqrt(1 - d2), lit = Math.max(0, x * L[0] + z * L[2]), s = Math.min(1, lit * 4);
    const base = mare(x, y) ? 0.78 : 1, v = 30 + (232 * base - 30) * s;
    img.data.set([v * 1.0, v * 0.99, v * 0.95, 255 * Math.min(1, 0.55 + s)], k);
  }
  g.putImageData(img, 0, 0);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}

export async function createNightSky(scene, base = document.baseURI) {
  const doc = await fetch(new URL('data/sky/stars.json', base)).then(r => r.json());
  const S = doc.stars, n = S.length / 4;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
  for (let i = 0; i < n; i++) { const m = S[i * 4 + 2], c = bvColor(S[i * 4 + 3]); col.set([c.r, c.g, c.b], i * 3); size[i] = Math.max(1.4, 7 - m * 1.0); }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3)); geo.setAttribute('aSize', new T.BufferAttribute(size, 1));
  const uVis = { value: 0 }, uPx = { value: Math.min(2, devicePixelRatio || 1) }, uTime = { value: 0 };
  const mat = new T.ShaderMaterial({
    uniforms: { uVis, uPx, uTime }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false,
    vertexShader: `attribute vec3 color; attribute float aSize; uniform float uPx; uniform float uTime; varying vec3 vC; varying float vA;
      void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv;
        float alt = normalize(position).y; float ext = smoothstep(-.02, .18, alt);            // 地平線附近大氣消光
        float tw = .85 + .15 * sin(uTime * 3. + position.x * 1e-3 + position.z * 7e-4);      // 閃爍
        vA = ext * tw; gl_PointSize = aSize * uPx * (.7 + .3 * ext); }`,
    fragmentShader: `uniform float uVis; varying vec3 vC; varying float vA;
      void main(){ float r = length(gl_PointCoord * 2. - 1.); float a = smoothstep(1., .15, r); gl_FragColor = vec4(vC * a * vA * uVis, 1.); }`,
  });
  const stars = new T.Points(geo, mat); stars.frustumCulled = false; stars.renderOrder = -1; stars.name = 'stars'; scene.add(stars);
  const moon = new T.Sprite(new T.SpriteMaterial({ map: null, color: new T.Color(1.35, 1.32, 1.25), transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: T.NormalBlending }));
  moon.frustumCulled = false; moon.renderOrder = -1; scene.add(moon);
  let lastKey = '', lastPhase = -99;
  return {
    stars, moon, count: n,
    /** sk：astro.sky() 結果；vis：0–1 星空可見度；R：天球半徑；cam：鏡頭位置 */
    update(sk, lat, vis, R, cam, time) {
      uVis.value = vis; uTime.value = time; stars.visible = vis > 0.01;
      stars.position.copy(cam); stars.scale.setScalar(R);
      const key = sk.lst.toFixed(2) + lat.toFixed(2);
      if (stars.visible && key !== lastKey) {
        lastKey = key;
        for (let i = 0; i < n; i++) { const h = toHorizon(S[i * 4], S[i * 4 + 1], lat, sk.lst), v = dirOf(h.az, h.alt); pos.set(v, i * 3); }
        geo.attributes.position.needsUpdate = true;
      }
      // 月亮：視直徑放大約 3 倍，畫面上才看得出月相
      const up = sk.moon.alt > -1;
      moon.visible = up && sk.illum > 0.02;
      if (moon.visible) {
        if (Math.abs(sk.phase - lastPhase) > 2) { moon.material.map?.dispose(); moon.material.map = moonTexture(sk.phase); moon.material.needsUpdate = true; lastPhase = sk.phase; }
        const d = R * 0.98; moon.position.set(cam.x + sk.moon.v[0] * d, cam.y + sk.moon.v[1] * d, cam.z + sk.moon.v[2] * d);
        moon.scale.setScalar(d * 0.03); moon.material.opacity = Math.min(1, 0.6 + vis * 0.6);
      }
    },
  };
}
