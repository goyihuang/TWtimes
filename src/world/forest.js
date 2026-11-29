// 遠景大片樹林：tile-worker 的 forest() 在 z11–14 山區撒點，這裡畫成「看板樹」（impostor）。
// 每棵是一張朝向鏡頭的四邊形，樹形在片段著色器裡程序生成（不需要貼圖）：
//   ‧ 海拔 1800 m 以上多針葉（尖塔形），以下為闊葉（團狀樹冠），1800–2600 m 混生
//   ‧ 以假法線（球面／圓錐）做受光，跟著太陽與天光變色；套用全臺大氣霧（USE_ATMO）
//   ‧ 遠的圖磚一棵代表一叢樹（尺寸隨層級放大），所以從全臺俯瞰到山腰都看得到連片林相
// 新增樹種或季節色只要改 SPECIES／uniforms，不用動圖磚程式。
import * as T from 'three';
import { AU } from './atmo.js';

// 各層級一棵看板樹的代表高度（公尺）：越遠的圖磚樹越大，連成一片
export const FOREST_SIZE = { 11: 85, 12: 46, 13: 26, 14: 15 };

export function createForest({ sun, hemi }) {
  const U = {
    uSun: { value: new T.Color() }, uSky: { value: new T.Color() }, uGround: { value: new T.Color() },
    uLightDir: { value: new T.Vector3(0, 1, 0) }, uExag: { value: 1 }, uTint: { value: new T.Color(1, 1, 1) },
  };
  const mat = new T.ShaderMaterial({
    uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, {}]), fog: true, defines: { USE_ATMO: '' }, side: T.DoubleSide,
    vertexShader: `attribute vec2 corner; attribute vec4 aT; uniform float uExag;
      varying vec2 vUv; varying float vSeed; varying float vKind; varying vec3 vRight; varying vec3 vUp; varying vec3 vFwd;
      #include <fog_pars_vertex>
      float h1(vec3 p){ return fract(sin(dot(p.xz, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec4 wp = modelMatrix * vec4(aT.xyz, 1.); vSeed = h1(wp.xyz);
        float elev = aT.y / uExag; vKind = smoothstep(1800., 2600., elev + (vSeed - .5) * 700.);   // 0 闊葉、1 針葉
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        // 平視時直立，俯視時漸漸躺向畫面（從上方看就是一團樹冠）
        vec3 up = normalize(mix(vec3(0., 1., 0.), camUp, .55));
        float H = aT.w * mix(1., 1.35, vKind), W = H * mix(.95, .62, vKind);
        vec3 p = wp.xyz + right * corner.x * W + up * (corner.y * H - H * .08);
        vUv = corner; vRight = right; vUp = up; vFwd = normalize(cameraPosition - wp.xyz);
        vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 uSun; uniform vec3 uSky; uniform vec3 uGround; uniform vec3 uLightDir; uniform vec3 uTint;
      varying vec2 vUv; varying float vSeed; varying float vKind; varying vec3 vRight; varying vec3 vUp; varying vec3 vFwd;
      #include <fog_pars_fragment>
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5), b = fract(sin(dot(i + vec2(1, 0), vec2(127.1, 311.7))) * 43758.5);
        float c = fract(sin(dot(i + vec2(0, 1), vec2(127.1, 311.7))) * 43758.5), d = fract(sin(dot(i + vec2(1, 1), vec2(127.1, 311.7))) * 43758.5);
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
      void main(){
        vec2 q = vec2(vUv.x * 2., vUv.y);          // x −1..1，y 0..1（底到頂）
        float lump = n2(q * 6. + vSeed * 40.) - .5;
        // 闊葉：橢圓樹冠（中心 y .58）＋短幹；針葉：鋸齒圓錐
        vec2 c0 = vec2(q.x, (q.y - .58) / .45); float broad = length(c0) + lump * .28;
        float cw = (1. - q.y) * .95 * (.85 + .3 * abs(sin(q.y * 23. + vSeed * 9.))) ; float coni = q.y > .12 ? abs(q.x) / max(cw, .001) : 9.;
        float shape = mix(broad, coni + lump * .18, vKind);
        bool trunk = abs(q.x) < .07 && q.y < .22;
        if (shape > 1. && !trunk) discard;
        // 假法線：闊葉用球面、針葉用圓錐側面
        float nz = sqrt(max(0., 1. - min(1., dot(c0, c0)))); vec3 nb = normalize(vRight * c0.x + vUp * c0.y + vFwd * (nz + .2));
        vec3 nc = normalize(vRight * q.x * 1.2 + vUp * .45 + vFwd * sqrt(max(0., 1. - q.x * q.x)));
        vec3 n = normalize(mix(nb, nc, vKind));
        float dif = max(dot(n, uLightDir), 0.), hemi = n.y * .5 + .5;
        float self = mix(.55, 1., smoothstep(.05, .9, q.y)) * (.82 + lump * .45);     // 樹冠底部、內部較暗
        vec3 broadC = mix(vec3(.20, .31, .12), vec3(.30, .40, .16), vSeed), coniC = mix(vec3(.13, .22, .14), vec3(.19, .28, .17), vSeed);
        vec3 alb = mix(broadC, coniC, vKind) * uTint;
        if (trunk && shape > 1.) { alb = vec3(.2, .15, .1); self = .6; }
        vec3 col = alb * (uSun * dif + mix(uGround, uSky, hemi)) * self;
        gl_FragColor = vec4(col, 1.);
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  Object.assign(mat.uniforms, U, AU);
  mat.extensions = {};

  // 共用四邊形：corner = (−.5..+.5, 0..1)
  const quad = new T.BufferGeometry();
  quad.setAttribute('corner', new T.BufferAttribute(new Float32Array([-0.5, 0, 0.5, 0, 0.5, 1, -0.5, 1]), 2));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  // 讓 three.js 不抱怨沒有 position：給一份同大小的假座標
  quad.setAttribute('position', new T.BufferAttribute(new Float32Array(12), 3));

  const L = new T.Vector3();
  return {
    material: mat, uniforms: U,
    /** arr：[x, y, z, 尺寸]…（圖磚本地座標）；z：圖磚層級 */
    build(arr, z) {
      const n = arr.length / 4; if (!n) return null;
      const g = new T.InstancedBufferGeometry(); g.setIndex(quad.index.clone()); g.setAttribute('corner', quad.attributes.corner.clone()); g.setAttribute('position', quad.attributes.position.clone());   // 各圖磚自己一份，丟棄圖磚時才不會連帶清掉別人的
      // aT.w 乘上該層級的代表高度（公尺）；aT.y 是畫面高度（含地形誇張），著色器除以 uExag 還原海拔判斷針闊葉
      const a = new Float32Array(arr), size = FOREST_SIZE[z] || 14; for (let i = 3; i < a.length; i += 4) a[i] *= size;
      g.setAttribute('aT', new T.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
      g.boundingSphere = new T.Sphere(); { const b = new T.Box3(); for (let i = 0; i < n; i++) b.expandByPoint(L.set(a[i * 4], a[i * 4 + 1], a[i * 4 + 2])); b.getBoundingSphere(g.boundingSphere); g.boundingSphere.radius += size * 2; }
      const m = new T.Mesh(g, mat); m.name = 'forest'; m.userData.forestZ = z;
      m.castShadow = false; m.receiveShadow = false; m.renderOrder = 3;
      return m;
    },
    /** 每次天氣、時刻改變時呼叫：受光跟著主光與天光 */
    sync(lightDir, exaggeration = 1) {
      U.uExag.value = exaggeration;
      U.uSun.value.copy(sun.color).multiplyScalar(sun.intensity * 0.55);
      U.uSky.value.copy(hemi.color).multiplyScalar(hemi.intensity * 1.1); U.uGround.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity * 0.9);
      U.uLightDir.value.copy(lightDir).normalize();
    },
  };
}
