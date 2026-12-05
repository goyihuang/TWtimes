// 衣櫥頁「3D 試衣間」：同一套服裝件（src/shared/outfits.js）把一格年代的人物排成一列，慢慢轉身、可原地走路；
// 可加入固定主角（小臺依年代自動換學生服），和片場、3D 街景的行人是同一份資料。
// 進入畫面才載入 three.js；減少動態效果時不轉、不走。網址 ?fit=年代格id 直接打開那一格。
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, k => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[k]));
const YEAR = { dutch: '1650', ming: '1670', 'qing-early': '1800', 'qing-late': '1885', 'jp-early': '1910', 'jp-modern': '1930', 'jp-war': '1942', postwar: '1955', today: '2026' };

export function mountFitting(data, { calm = false } = {}) {
  const host = $('fit'); if (!host) return null;
  const periods = data.periods.filter(g => data.personas.some(p => p.period === g.id && p.kit));
  const q = new URLSearchParams(location.search);
  let cur = periods.some(g => g.id === q.get('fit')) ? q.get('fit') : 'jp-modern', walk = !calm, lead = 'xiaotai', focusId = '';
  host.innerHTML = `<header><div><p class="eyebrow">3D FITTING ROOM</p><h2>3D 試衣間</h2>
    <p>同一格年代的人物穿上同一套服裝件（Blender 手工素體＋綁骨）：街景路人、片場人物都是這一套。旁邊是固定主角，會依年代換上那個年代的衣服。</p></div></header>
    <div class="fit-bar" role="toolbar" aria-label="選年代">${periods.map(g => `<button data-fit="${esc(g.id)}" aria-pressed="${g.id === cur}"><b>${esc(g.no)}</b>${esc(g.name)}</button>`).join('')}</div>
    <div class="fit-stage"><canvas id="fitCanvas" aria-label="3D 試衣間：年代人物一列轉身"></canvas><p class="fit-wait" id="fitWait">3D 載入中…</p></div>
    <div class="fit-opts"><label>固定主角 <select id="fitLead"><option value="">不放</option><option value="xiaotai" selected>小臺（依年代自動換裝）</option><option value="xiaotai:uniform">小臺（穿越版現代制服）</option></select></label>
    <label><input type="checkbox" id="fitWalk" ${walk ? 'checked' : ''}> 原地走路</label><span class="fit-hint">拖曳可轉視角</span></div>
    <ol class="fit-names" id="fitNames"></ol>`;
  let three = null;
  const start = async () => {
    if (three) return three;
    three = (async () => {
      const [T, { OrbitControls }, { createCrowd }, O] = await Promise.all([import('three'), import('three/addons/controls/OrbitControls.js'), import('../shared/crowd.js'), import('../shared/outfits.js')]);
      const cast = await fetch('data/cast.json').then(r => r.json()).catch(() => null);
      const canvas = $('fitCanvas'), renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
      const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 2, 0.1, 100);
      scene.add(new T.HemisphereLight('#fff8ec', '#8d8473', 1.6));
      const sun = new T.DirectionalLight('#fff2dc', 2.2); sun.position.set(3, 6, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
      Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 4, bottom: -4 }); scene.add(sun);
      scene.fog = new T.Fog('#ece5d6', 9, 26);
      const floor = new T.Mesh(new T.CircleGeometry(40, 64), new T.MeshStandardMaterial({ color: '#d9d1bd', roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
      const ctl = new OrbitControls(cam, canvas); ctl.enableDamping = true; ctl.enablePan = false; ctl.minDistance = 2; ctl.maxDistance = 16; ctl.maxPolarAngle = Math.PI * 0.49;
      let crowd = null, spin = 0, list = [];
      function build() {
        if (crowd) { scene.remove(crowd.group); crowd.dispose(); }
        const ps = data.personas.filter(p => p.period === cur && p.kit);
        list = ps.map(p => ({ look: O.personaLook(p, Math.random, { exact: true }), name: p.name, id: p.id }));
        if (lead && cast) {
          const [id, look] = lead.split(':'), L = O.leadLook(cast, data, id, look || 'auto', YEAR[cur]);
          if (L) list.splice(Math.floor(list.length / 2), 0, { look: L, name: `${L.name}・${L.outfit}`, id: 'lead', lead: true });
        }
        const gap = 0.82, x0 = -(list.length - 1) * gap / 2;
        crowd = createCrowd({ spots: list.map((_, i) => ({ x: x0 + i * gap, z: 0, yaw: 0, walk })), looks: list.map(l => l.look) });
        scene.add(crowd.group);
        const w = list.length * gap + 0.6; cam.position.set(0, 1.25, Math.max(3.4, w * 0.98)); ctl.target.set(0, 0.88, 0); ctl.update();
        $('fitNames').innerHTML = list.map(l => `<li class="${l.lead ? 'lead' : ''}${l.id === focusId ? ' on' : ''}">${esc(l.name)}</li>`).join('');
      }
      const resize = () => { const r = canvas.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; cam.updateProjectionMatrix(); };
      new ResizeObserver(resize).observe(canvas); resize();
      build(); $('fitWait').hidden = true;
      let last = performance.now(), visible = true;
      new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(canvas);
      renderer.setAnimationLoop(now => {
        if (!visible || document.hidden) { last = now; return; }
        const dt = Math.min(0.1, (now - last) / 1000); last = now;
        if (!calm) spin += dt * 0.5;
        crowd.people.forEach((p, i) => { p.S.yaw = calm ? 0 : spin + i * 0.35; p.S.walk = walk; });
        crowd.update(dt); ctl.update(); renderer.render(scene, cam);
      });
      return { build };
    })();
    return three;
  };
  const rebuild = () => three?.then(t => t.build());
  host.addEventListener('click', e => {
    const b = e.target.closest('[data-fit]'); if (!b) return;
    cur = b.dataset.fit; focusId = '';
    host.querySelectorAll('[data-fit]').forEach(x => x.setAttribute('aria-pressed', x === b));
    const u = new URL(location.href); u.searchParams.set('fit', cur); history.replaceState(null, '', u);
    rebuild();
  });
  $('fitLead').onchange = e => { lead = e.target.value; rebuild(); };
  $('fitWalk').onchange = e => { walk = e.target.checked; };
  new IntersectionObserver((es, io) => { if (es[0].isIntersecting) { io.disconnect(); start(); } }, { rootMargin: '200px' }).observe(host);
  /** 從人物卡「3D 試穿」過來：切到那一格並標出那個人 */
  return {
    show(periodId, personaId) {
      cur = periodId; focusId = personaId;
      host.querySelectorAll('[data-fit]').forEach(x => x.setAttribute('aria-pressed', x.dataset.fit === cur));
      host.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
      start().then(t => t.build());
    },
  };
}
