// 全站快捷鍵一覽：說明（?）視窗、側欄「快捷鍵」區塊都讀這一份。新增快捷鍵時記得加在這裡。
// 按 ?（Shift＋/）任何頁面都會跳出快捷鍵表；場景頁的「?」說明按鈕也會在說明下面附上這張表。
import './shortcuts.css';
export const SHORTCUTS = {
  scene: [
    ['Ctrl＋K　/', '景點目錄：搜尋、換景點'],
    ['[　]', '上一個／下一個年代'],
    ['P', '依序播放各年代'],
    ['← →（時間軸上）', '拖動時間軸'],
    ['H', '純畫面（隱藏按鈕與標題）'],
    ['W A S D／方向鍵', '漫步時前後左右走'],
    ['拖曳／右鍵／滾輪', '旋轉／平移／縮放'],
    ['?', '開啟這張快捷鍵表'],
    ['Esc', '關閉視窗、故事模式'],
  ],
  world: [
    ['/', '搜尋地名、舊名、車站'],
    ['↑ ↓　Enter', '在搜尋結果中選擇、飛過去'],
    ['← →', '故事導覽：上一站／下一站'],
  ],
  buildings: [
    ['/', '搜尋建物'],
    ['空白鍵', '開始／停止旋轉'],
    ['← →', '切換年代版本'],
    ['Esc', '回到清單'],
  ],
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function shortcutsTable(...groups) {
  const rows = groups.flatMap(g => SHORTCUTS[g] || []);
  return `<table class="kbd-table">${rows.map(([k, d]) => `<tr><td>${k.split('　').map(x => `<kbd>${esc(x)}</kbd>`).join(' ')}</td><td>${esc(d)}</td></tr>`).join('')}</table>`;
}

/** 按 ? 開快捷鍵表；場景頁的說明（#help）打開後附上同一張表 */
export function mountShortcuts(...groups) {
  if (mountShortcuts.done) return; mountShortcuts.done = true;
  const show = () => {
    let d = document.getElementById('kbdDialog');
    if (!d) {
      d = document.createElement('dialog'); d.id = 'kbdDialog'; d.className = 'kbd-dialog';
      d.innerHTML = `<form method="dialog"><h2>快捷鍵</h2>${shortcutsTable(...groups)}<button>關閉</button></form>`;
      d.addEventListener('click', e => { if (e.target === d) d.close(); });
      document.body.append(d);
    }
    if (!d.open) d.showModal();
  };
  addEventListener('keydown', e => {
    if (e.key !== '?' || e.ctrlKey || e.metaKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    e.preventDefault(); show();
  });
  document.getElementById('help')?.addEventListener('click', () => setTimeout(() => {
    const body = document.getElementById('dialogBody');
    if (body && !body.querySelector('.kbd-table')) body.insertAdjacentHTML('beforeend', `<h3>快捷鍵</h3>${shortcutsTable(...groups)}`);
  }, 0));
}
