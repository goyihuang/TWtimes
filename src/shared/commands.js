// 規則式中文指令（OSIRIS 語音／文字操控地圖的借鏡，免金鑰、不用 AI）：搜尋框打字或按麥克風說話，
// 「飛到臺南驛」「臺北車站的今昔檔案」「這裡有什麼」「開古地圖 1904」「切到晚上」「下雨」「打開文資」「全臺俯瞰」「我附近」「隨便帶我去一個地方」。
// parseCommand 只拆出意圖與參數；要飛去哪裡由呼叫端用全站搜尋的資料去找（site-search.js 的 searchAll）。
// 純函式，Node 可測（tests/place-dossier.test.mjs）。

// 開頭的客套話與結尾語助詞
const POLITE = /^(請你?|麻煩你?|幫我|我想要?|我要|可以|能不能|帶我)+/;
const TAIL = /[，,。．.!！?？~～\s]*(吧|嗎|好嗎|一下|謝謝|啦|呢)*[，,。．.!！?？~～\s]*$/;
export function clean(text) {
  return String(text ?? '').normalize('NFKC').replace(/台/g, '臺').trim().replace(TAIL, '').replace(/^[，,。\s]+/, '').trim();
}

export const HOURS = [
  { re: /^(深夜|半夜|午夜)$/, h: 23.5, label: '深夜' },
  { re: /^(晚上|夜晚|夜裡|夜景|天黑|夜間)$/, h: 20.5, label: '晚上' },
  { re: /^(黃昏|傍晚|日落|夕陽|晚霞)$/, h: 17.2, label: '黃昏' },
  { re: /^(下午)$/, h: 15.5, label: '下午' },
  { re: /^(中午|正午|白天|大白天)$/, h: 12, label: '中午' },
  { re: /^(早上|上午|早晨)$/, h: 8.5, label: '早上' },
  { re: /^(清晨|日出|天亮|黎明)$/, h: 5.8, label: '清晨' },
];
export const WEATHERS = [
  { re: /^(下雨|雨天|下大雨|雨)$/, w: 'rain', label: '雨天' },
  { re: /^(晴天|放晴|晴朗|天晴|出太陽)$/, w: 'clear', label: '晴天' },
  { re: /^(多雲|陰天|雲多)$/, w: 'cloudy', label: '多雲' },
  { re: /^(起霧|有霧|霧|霧天|大霧)$/, w: 'fog', label: '起霧' },
];
const SET = /^(切到|切換到|切換成|換到|換成|變成|調成|改成|調到|設成|轉成)?/;

/**
 * 文字 → 指令；不是指令回傳 null（就當一般搜尋）。
 * { type: 'fly'|'dossier'|'hist'|'hour'|'weather'|'heritage'|'island'|'near'|'random'|'map2d'|'tour', q?, here?, year?, off?, on?, h?, w?, label }
 */
export function parseCommand(text) {
  const raw = clean(text); if (!raw) return null;
  const s = raw.replace(POLITE, '').trim() || raw;
  let m;
  // 這裡有什麼／這裡的今昔檔案
  if (/^(這裡|這邊|這附近|畫面中間|目前位置)(有什麼|的?(今昔)?檔案|的?歷史|以前長什麼樣子?|以前是什麼)?$/.test(s) || /^(今昔)?檔案$/.test(s)) return { type: 'dossier', here: true, label: '這裡的今昔檔案' };
  // ○○的今昔檔案／○○有什麼／○○以前長什麼樣
  if ((m = s.match(/^(.+?)的?(今昔檔案|檔案|有什麼|以前長什麼樣子?|以前是什麼|的歷史|歷史)$/)) && !/^(古地圖|文資|文化資產)$/.test(m[1])) return { type: 'dossier', q: m[1].replace(/^(看|查|打開|開)/, ''), label: `「${m[1]}」的今昔檔案` };
  if ((m = s.match(/^(今昔檔案|檔案|查)\s*(.+)$/))) return { type: 'dossier', q: m[2], label: `「${m[2]}」的今昔檔案` };
  // 古地圖
  if (/^(關|關掉|關閉|拿掉|不要|取消)(古地圖|舊地圖|老地圖)$/.test(s)) return { type: 'hist', off: true, label: '關掉古地圖' };
  if ((m = s.match(/^(開|打開|疊|疊上|顯示|看|換)?(古地圖|舊地圖|老地圖|堡圖)\s*(\d{4})?\s*(年|年代|的)?$/)) || (m = s.match(/^(開|打開|疊|疊上|顯示|看)?(\d{4})\s*(年)?的?(古地圖|舊地圖|老地圖|堡圖)$/)))
    { const year = +(m[3] && /^\d{4}$/.test(m[3]) ? m[3] : m[2] && /^\d{4}$/.test(m[2]) ? m[2] : 0) || null; return { type: 'hist', year, label: year ? `疊上 ${year} 年前後的古地圖` : '疊上古地圖' }; }
  // 文化資產圖層
  if ((m = s.match(/^(開|打開|顯示|看|關|關掉|關閉|隱藏|拿掉)(文資|文化資產|古蹟|文資圖層|文化資產圖層)$/))) { const on = !/^(關|隱藏|拿掉)/.test(m[1]); return { type: 'heritage', on, label: on ? '打開文化資產圖層' : '關掉文化資產圖層' }; }
  // 時刻、天氣
  const t = s.replace(SET, '');
  for (const H of HOURS) if (H.re.test(t)) return { type: 'hour', h: H.h, label: `切到${H.label}` };
  for (const W of WEATHERS) if (W.re.test(t)) return { type: 'weather', w: W.w, label: `天氣：${W.label}` };
  // 鏡頭
  if (/^(全臺|全島|全臺灣|臺灣全島|整個臺灣|整座島)(俯瞰|鳥瞰|全景|地圖)?$/.test(s) || /^(俯瞰|鳥瞰)(全臺|全島|臺灣)$/.test(s)) return { type: 'island', label: '飛回全臺俯瞰' };
  if (/^(我附近|附近|我家附近|我在哪裡?|我的位置|定位)(有什麼)?$/.test(s)) return { type: 'near', label: '我附近的今昔檔案' };
  if (/^(隨機|隨便|抽一處|抽一個|手氣不錯|隨便帶我去一個地方|帶我去一個地方|去一個地方|隨便去哪)$/.test(s) || /^隨便(帶我)?(去|到)?(一個|哪個)?地方$/.test(s)) return { type: 'random', label: '隨機飛到一處' };
  if (/^(平面地圖|平面|切到平面|2D|二維地圖)$/i.test(s)) return { type: 'map2d', label: '切換到平面地圖' };
  if ((m = s.match(/^(開始)?(故事)?導覽\s*(.*)$/))) return { type: 'tour', q: m[3] || '', label: m[3] ? `故事導覽：${m[3]}` : '故事導覽' };
  // 飛到○○（放最後：「去」「到」開頭的其他指令上面已經處理）
  if ((m = raw.replace(/^(請你?|麻煩你?|幫我|我想要?|我要)+/, '').match(/^(飛到|飛去|飛往|帶我去|帶我到|帶我飛到|前往|去|到|移到|跳到|看看)\s*(.+)$/))) return { type: 'fly', q: m[2], label: `飛到「${m[2]}」` };
  return null;
}

/** 語音辨識（Chrome、Edge、Safari 有；Firefox 沒有）。支援才回傳建構子 */
export const speechCtor = () => typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition || null) : null;

/** 開始聽一句中文；回傳停止函式。onText(文字, 是否最終) */
export function listenOnce(onText, onEnd = () => { }) {
  const R = speechCtor(); if (!R) { onEnd('unsupported'); return () => { }; }
  const rec = new R(); rec.lang = 'zh-TW'; rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = false;
  rec.onresult = e => { const r = e.results[e.results.length - 1]; onText(r[0].transcript, r.isFinal); };
  rec.onerror = e => onEnd(e.error || 'error'); rec.onend = () => onEnd(null);
  try { rec.start(); } catch { onEnd('error'); }
  return () => { try { rec.stop(); } catch { } };
}
