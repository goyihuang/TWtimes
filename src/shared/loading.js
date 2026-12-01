// 載入畫面：預覽縮圖＋進度條＋目前步驟（以前只有一行小字，圓山要等 15–20 秒看不出有沒有在動）。
// showProgress(標題, 步驟說明, 百分比 0–100, 縮圖網址?)；同一個 #loading 重複呼叫只更新文字與進度。
export function showProgress(title, msg, pct, thumb) {
  const l = document.getElementById('loading'); if (!l) return;
  l.hidden = false;
  let box = l.querySelector('.ld-box');
  if (!box) {
    l.textContent = '';
    l.insertAdjacentHTML('beforeend', `<div class="ld-box">${thumb ? `<img class="ld-thumb" src="${thumb}" alt="">` : ''}<strong class="ld-title"></strong><span class="ld-msg" role="status"></span><div class="ld-bar"><i></i></div></div>`);
    box = l.querySelector('.ld-box');
  }
  box.querySelector('.ld-title').textContent = title;
  box.querySelector('.ld-msg').textContent = msg;
  box.querySelector('.ld-bar i').style.width = Math.max(3, Math.min(100, pct)) + '%';
}
