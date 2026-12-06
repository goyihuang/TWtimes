// 建物解剖：buildings.json 有 anatomy 的建物，在檢視器多一排工具——透視外殼、拆層、只看某一層、編號標籤解說。
// 模型約定（tools/blender/zhongshan_hall_1936.py）：GLB 節點名 shell_L1…L4（外殼）、in_L1…L4（內部）；L 是樓層段。
// 標籤座標用 Blender 座標（x 東西、y 正面方向、z 上），這裡換成 three 的 (x, z, −y)，再跟著模型的位移與拆層走。
const LV = /^(shell|in)_L(\d)$/;

/** 從模型找出分層節點 → [{ node, kind, level, y0 }] */
export function layerNodes(root) {
  const out = [];
  root.traverse(o => { const m = LV.exec(o.name); if (m && !out.some(x => x.node === o)) out.push({ node: o, kind: m[1], level: +m[2], y0: o.position.y }); });
  return out;
}

/** 拆層位移：第 L 層往上抬 (L−1)×gap×k（k 0～1） */
export const explodeOffset = (level, k, gap = 9) => (level - 1) * gap * k;

/** 某個「只看第 n 層」狀態下，這個節點要不要顯示、外殼要不要透明 */
export function layerState(kind, level, floor, xray) {
  if (floor && level > floor) return { visible: false, ghost: false };
  return { visible: true, ghost: kind === 'shell' && (xray || (floor && level === floor)) };
}

export function mountAnatomy({ T, model, spec, stage, camera }) {
  const nodes = layerNodes(model);
  if (!nodes.length) return null;
  const ghostMats = new Map();
  const ghost = m => { if (!ghostMats.has(m)) { const g = m.clone(); g.transparent = true; g.opacity = 0.14; g.depthWrite = false; ghostMats.set(m, g); } return ghostMats.get(m); };
  const st = { xray: false, floor: 0, explode: 0, labels: true, pick: null };
  const floors = spec.floors || [];
  const ui = document.createElement('div'); ui.className = 'bv-anat';
  ui.innerHTML = `<div class="bv-anat-row" role="group" aria-label="解剖">
      <button data-x="xray" aria-pressed="false" title="外牆變半透明，看得到裡面">透視</button>
      ${floors.map(f => `<button data-f="${f.n}" aria-pressed="false" title="只看到這一層">${f.label}</button>`).join('')}
      <button data-x="labels" aria-pressed="true" title="顯示編號標籤">標籤</button></div>
    <label class="bv-anat-slider">拆層<input type="range" min="0" max="100" value="0" aria-label="樓層拆開的距離"></label>
    <div class="bv-anat-card" hidden><b></b><p></p></div>`;
  stage.appendChild(ui);
  const pins = document.createElement('div'); pins.className = 'bv-pins'; stage.appendChild(pins);
  const labels = (spec.labels || []).map(l => {
    const el = document.createElement('button'); el.className = 'bv-pin'; el.innerHTML = `<i>${l.n}</i><span>${l.title}</span>`;
    el.onclick = () => show(l); pins.appendChild(el); return { l, el };
  });
  const card = ui.querySelector('.bv-anat-card');
  function show(l) {
    st.pick = st.pick === l ? null : l; card.hidden = !st.pick;
    if (st.pick) { card.querySelector('b').textContent = `${l.n}. ${l.title}`; card.querySelector('p').textContent = l.text; }
    for (const x of labels) x.el.classList.toggle('on', x.l === st.pick);
  }
  function apply() {
    for (const n of nodes) {
      const s = layerState(n.kind, n.level, st.floor, st.xray);
      n.node.visible = s.visible; n.node.position.y = n.y0 + explodeOffset(n.level, st.explode);
      n.node.traverse(o => {
        if (!o.isMesh) return;
        const m = o.userData.anatMat ??= o.material;
        o.material = s.ghost ? (Array.isArray(m) ? m.map(ghost) : ghost(m)) : m; o.castShadow = !s.ghost;
      });
    }
    for (const b of ui.querySelectorAll('[data-f]')) b.setAttribute('aria-pressed', String(+b.dataset.f === st.floor));
    ui.querySelector('[data-x=xray]').setAttribute('aria-pressed', String(st.xray));
    ui.querySelector('[data-x=labels]').setAttribute('aria-pressed', String(st.labels));
    pins.hidden = !st.labels;
  }
  ui.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.x === 'xray') st.xray = !st.xray;
    if (b.dataset.x === 'labels') st.labels = !st.labels;
    if (b.dataset.f) { const f = +b.dataset.f; st.floor = st.floor === f || f >= 4 ? 0 : f; }
    apply();
  });
  ui.querySelector('input').oninput = e => { st.explode = e.target.value / 100; apply(); };
  apply();
  const v = new T.Vector3();
  return {
    update() {
      if (!st.labels) return;
      const w = stage.clientWidth, h = stage.clientHeight;
      for (const { l, el } of labels) {
        const hidden = (st.floor && l.level > st.floor) || (l.inside && !st.xray && !st.floor && st.explode < .15);   // 裡面的標籤要透視、選樓層或拆開才出現
        v.set(l.at[0], l.at[2] + explodeOffset(l.level, st.explode), -l.at[1]);
        model.localToWorld(v); v.project(camera);
        const off = hidden || v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05;
        el.hidden = off;
        if (!off) el.style.transform = `translate(${(v.x + 1) / 2 * w}px, ${(1 - v.y) / 2 * h}px)`;
      }
    },
    dispose() { ui.remove(); pins.remove(); for (const n of nodes) { n.node.position.y = n.y0; n.node.visible = true; } },
  };
}
