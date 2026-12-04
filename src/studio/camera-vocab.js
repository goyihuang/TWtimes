// 運鏡詞表＋每鏡 AI 影片提示詞（純資料與計算，可在 Node 測試）。
// 詞表是片場與劇本工具（twscript）共用的「受控詞彙」：鍵＝運鏡代號（shot.json camera.move、網址 move=），
// zh 中文名、en 英文短名、ai 給影片模型（可靈、Veo、Seedance 等）的英文句子、zhAi 中文句子。
// 分類與「先選詞、AI 照做」的做法借鏡 Motion Prompt（MIT, (c) 2026 Shohei Ohtaki）；句子與中文說明自己寫。
import { MOVES, DRONES, MOVE_GROUPS, aspectOf, shotSize, sortKeys } from './shot.js';
import { TRANSITIONS, clipRange } from './edit.js';

export const VOCAB_VERSION = 1;
/** 運鏡詞表：{ id: { group, zh, en, ai, zhAi } } */
export const CAMERA_MOVES = {
  dolly: { group: 'move', en: 'dolly in', ai: 'slow dolly-in, the camera glides forward toward the subject', zhAi: '鏡頭緩緩往前推近主體' },
  pullback: { group: 'move', en: 'dolly out', ai: 'slow dolly-out, the camera pulls back to reveal the surroundings', zhAi: '鏡頭慢慢往後拉，帶出周圍環境' },
  truck: { group: 'move', en: 'truck', ai: 'lateral tracking shot, the camera slides sideways along the street', zhAi: '鏡頭沿街橫向平移' },
  pan: { group: 'move', en: 'pan', ai: 'smooth horizontal pan from left to right', zhAi: '鏡頭由左往右平穩搖攝' },
  tilt: { group: 'move', en: 'tilt up', ai: 'tilt up from street level to the top of the building', zhAi: '鏡頭由街面往上直搖到建物頂端' },
  crane: { group: 'move', en: 'crane up', ai: 'crane shot rising up and slightly back, revealing the whole block', zhAi: '鏡頭升起並稍微後退，看見整個街區' },
  orbit: { group: 'move', en: 'orbit', ai: 'slow orbit around the subject at eye level', zhAi: '在人眼高度繞著主體慢慢環繞' },
  zoom: { group: 'move', en: 'zoom in', ai: 'static camera with a slow optical zoom in', zhAi: '鏡頭不動，慢慢變焦推近' },
  dollyzoom: { group: 'move', en: 'dolly zoom', ai: 'Hitchcock dolly zoom (vertigo effect): the subject stays the same size while the background stretches away', zhAi: '希區柯克變焦：主體大小不變，背景拉開變形' },
  handheld: { group: 'style', en: 'handheld', ai: 'handheld camera walking forward with subtle natural shake, documentary feel', zhAi: '手持攝影往前走，帶自然輕微晃動，紀錄片感' },
  timelapse: { group: 'style', en: 'time-lapse', ai: 'locked-off time-lapse, light and shadows sweep across as time passes', zhAi: '固定機位縮時，光影隨時間流過' },
  still: { group: 'style', en: 'static', ai: 'locked-off static shot on a tripod', zhAi: '腳架固定鏡頭' },
  orbitRise: { group: 'drone', en: 'drone orbit rise', ai: 'aerial drone shot orbiting the subject while slowly rising', zhAi: '空拍繞著主體轉並慢慢升高' },
  reveal: { group: 'drone', en: 'drone reveal', ai: 'aerial reveal: the drone rises from low over the ground to reveal the subject', zhAi: '空拍從低處升起，才看見主體' },
  flyover: { group: 'drone', en: 'flyover', ai: 'aerial flyover passing directly above the subject', zhAi: '空拍從主體正上方飛越' },
  dive: { group: 'drone', en: 'drone dive', ai: 'aerial dive, the drone swoops down toward the subject', zhAi: '空拍從高空斜斜俯衝向主體' },
  spiral: { group: 'drone', en: 'spiral descent', ai: 'aerial spiral descent circling down toward the subject', zhAi: '空拍螺旋下降靠近主體' },
  topdown: { group: 'drone', en: 'top-down', ai: "top-down bird's-eye view, slowly rotating and rising", zhAi: '正上方俯視，畫面慢慢旋轉升高' },
  dronie: { group: 'drone', en: 'dronie', ai: 'aerial pull-away, the drone flies backward and up to show the whole district', zhAi: '空拍往後上方退開，看見整個街區' },
  sweep: { group: 'drone', en: 'low sweep', ai: 'low aerial arc sweeping past the subject at rooftop height', zhAi: '在屋頂高度低空弧線掠過主體' },
};
for (const [id, v] of Object.entries(CAMERA_MOVES)) v.zh = (MOVES[id] || DRONES[id]?.[0] || id).replace(/（.*）/, '');
export const MOVE_GROUP_NAMES = { move: '鏡頭移動', style: '拍攝風格與時間', drone: '空拍', transition: '轉場' };
/** 轉場詞（edit.js TRANSITIONS 的英文與給 AI／剪輯的說法） */
export const TRANSITION_WORDS = {
  cut: ['hard cut', 'hard cut to the next shot'], match: ['match cut', 'match cut: identical framing, the era changes instantly'],
  dissolve: ['dissolve', 'slow cross-dissolve'], dip: ['dip to black', 'fade through black'], white: ['flash to white', 'white flash transition'],
  whip: ['whip pan', 'fast whip pan with motion blur'], freeze: ['freeze frame', 'freeze frame that fades into an old sepia photograph'],
  dither: ['pixel dissolve', 'retro pixel dither dissolve'], pixel: ['pixelate', 'pixelate out and back in'], iris: ['iris in', 'circular iris wipe opening'],
};

const SIZE_EN = { 特寫: 'close-up', 近景: 'medium close-up', 中景: 'medium shot', 全景: 'full shot', 遠景: 'wide shot', 大遠景: 'extreme wide shot' };
const WEATHER = { clear: ['clear sky', '晴朗'], cloudy: ['overcast sky', '陰天'], rain: ['light rain, wet reflective streets', '下雨、路面濕亮'], fog: ['morning mist, soft haze', '起霧'], dust: ['dusty hazy air', '揚塵'] };
/** 時刻 → [英文, 中文] */
export function timeWords(h) {
  h = ((+h % 24) + 24) % 24;
  if (h < 5) return ['night, warm street lamps', '深夜，路燈昏黃'];
  if (h < 7) return ['dawn, soft blue light', '清晨天剛亮'];
  if (h < 11) return ['morning sunlight', '上午陽光'];
  if (h < 14) return ['bright midday sun', '正午'];
  if (h < 17) return ['afternoon light', '午後'];
  if (h < 18.6) return ['golden hour, long warm shadows', '黃昏金色光線'];
  if (h < 19.6) return ['blue hour dusk, lights coming on', '傍晚藍調、燈火初上'];
  return ['night, warm street lamps', '夜晚，路燈與店家燈火'];
}
const yearOf = v => String(v ?? '').match(/\d{4}/)?.[0] || '';

/** 沒記下運鏡代號時，從關鍵影格猜：位移方向、升降、焦距變化 */
export function inferMove(shot) {
  const K = sortKeys(shot?.keys || []); if (K.length < 2) return 'still';
  const a = K[0], b = K[K.length - 1], d = [0, 1, 2].map(i => b.pos[i] - a.pos[i]), dist = Math.hypot(...d);
  const fw = [a.target[0] - a.pos[0], 0, a.target[2] - a.pos[2]], fl = Math.hypot(fw[0], fw[2]) || 1, f = [fw[0] / fl, fw[2] / fl];
  const zoom = (b.focal || 35) / (a.focal || 35), tg = Math.hypot(...[0, 1, 2].map(i => b.target[i] - a.target[i]));
  if (dist < 0.3) return Math.abs(zoom - 1) > 0.15 ? 'zoom' : tg > 0.5 ? (Math.abs(b.target[1] - a.target[1]) > tg * 0.7 ? 'tilt' : 'pan') : 'still';
  const along = d[0] * f[0] + d[2] * f[1], side = Math.abs(-d[0] * f[1] + d[2] * f[0]);
  if (along < -dist * 0.5 && zoom > 1.2) return 'dollyzoom';
  if (d[1] > dist * 0.6) return 'crane';
  if (K.length >= 5 && side > dist * 0.6) return 'orbit';
  if (side > Math.abs(along)) return 'truck';
  return along >= 0 ? 'dolly' : 'pullback';
}

/** 這一鏡的年代與年份（各鏡 look.era 優先，再看場景底景） */
export function eraOf(doc, sh) {
  const set = doc.set; if (!set) return { year: '', name: '' };
  const id = sh.look?.era ?? set.era, e = (set.eras || []).find(x => String(x.id) === String(id));
  return { year: yearOf(e?.year) || yearOf(set.year), name: e?.name || set.eraName || '' };
}

/**
 * 第 k 鏡的 AI 影片提示詞：{ en, zh, move, seconds }。
 * 內容：景別＋地點＋年代＋時刻天氣＋運鏡＋焦距＋畫幅與秒數＋備註＋年代考據風格；轉場另起一行當剪接備註。
 */
export function shotPrompt(doc, k = doc.active, { cast = [] } = {}) {
  const sh = doc.shots[k]; if (!sh) return null;
  const move = CAMERA_MOVES[sh.move] ? sh.move : inferMove(sh), mv = CAMERA_MOVES[move];
  const K = sortKeys(sh.keys || []), k0 = K[0] || sh.cam, A = aspectOf(sh.aspect);
  const dist = Math.hypot(...[0, 1, 2].map(i => k0.target[i] - k0.pos[i])), size = shotSize(dist, k0.focal, A);
  const isCur = k === doc.active, look = { ...(sh.look || {}), ...(isCur ? doc.env : {}) };
  const hour = look.hour ?? doc.env.hour, wx = WEATHER[look.weather ?? doc.env.weather] || WEATHER.clear, [tEn, tZh] = timeWords(hour);
  const { year, name: eraName } = eraOf(doc, sh), place = doc.set?.name || '';
  const [a, b] = clipRange(sh), secs = Math.max(1, Math.round((b - a) || 5));
  const lapse = sh.lapseTo != null || move === 'timelapse' ? (sh.lapseTo != null ? [`, time-lapse until ${timeWords(sh.lapseTo)[0].split(',')[0]}`, `，縮時到${timeWords(sh.lapseTo)[1].split('，')[0]}`] : ['', '']) : ['', ''];
  const lens = Math.round(k0.focal || 35), dof = sh.fstop ? [`, shallow depth of field f/${sh.fstop}`, `，淺景深 f/${sh.fstop}`] : ['', ''];
  const where = place ? `${place}${year ? ` in ${year}` : ''}${eraName ? ` (${eraName})` : ''}, Taiwan` : `a street in Taiwan${year ? ` in ${year}` : ''}`;
  const whereZh = place ? `${year ? year + ' 年' : ''}${eraName ? `（${eraName}）` : ''}的${place}` : `${year ? year + ' 年' : ''}的臺灣街景`;
  const aspectEn = A < 1 ? 'vertical 9:16' : A === 1 ? 'square 1:1' : `${sh.aspect} widescreen`;
  const trW = sh.trans ? TRANSITION_WORDS[sh.trans.kind] : null, tr = trW ? [`Transition in: ${trW[1]}.`, `進場轉場：${TRANSITIONS[sh.trans.kind]?.[0] || sh.trans.kind}。`] : null;
  const en = [`${cap(SIZE_EN[size] || 'wide shot')} of ${where}. ${cap(tEn)}, ${wx[0]}${lapse[0]}.`,
    `Camera: ${mv.ai}, ${lens}mm lens${dof[0]}. ${cap(aspectEn)}, ${secs} seconds.`,
    sh.note ? `Scene: ${sh.note}` : '',
    cast.length ? `Characters: ${cast.map(c => c.en).join(' ')}` : '',
    `Photorealistic historical reconstruction, period-accurate architecture, street life and clothing${year && +year < 1990 ? ` of ${year}` : ''}, natural cinematic lighting, no text, no watermark.`,
    tr?.[0] || ''].filter(Boolean).join('\n');
  const zh = [`${size}，${whereZh}。${tZh}，${wx[1]}${lapse[1]}。`,
    `運鏡：${mv.zhAi}，${lens}mm 鏡頭${dof[1]}。${A < 1 ? '直式 9:16' : A === 1 ? '方形 1:1' : `橫式 ${sh.aspect}`}，${secs} 秒。`,
    sh.note ? `畫面內容：${sh.note}` : '',
    cast.length ? `人物：${cast.map(c => c.zh).join('')}` : '',
    `寫實的年代重建，建築、街景人物與服裝符合${year ? ` ${year} 年` : '當時'}，自然電影光線，畫面不要有文字與浮水印。`,
    tr?.[1] || ''].filter(Boolean).join('\n');
  return { en, zh, move, size, seconds: secs, code: sh.name };
}
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;

/** 全片提示詞清單（照時間軸順序；給 AI 影片逐鏡生成或交給劇本工具） */
export function filmPrompts(doc, order = null, castOf = () => []) {
  const ks = order || doc.shots.map((_, k) => k);
  return ks.map((k, i) => { const p = shotPrompt(doc, k, { cast: castOf(doc.shots[k]) }); return `#${i + 1} ${p.code}（${CAMERA_MOVES[p.move].zh}・${p.seconds} 秒）\n${p.en}\n\n${p.zh}`; }).join('\n\n────────\n\n');
}

/** 詞表匯出（給劇本工具：同一份代號、中英名稱、AI 句子） */
export function vocabJSON() {
  return { format: 'twtimes-camera-vocab', version: VOCAB_VERSION, groups: MOVE_GROUP_NAMES,
    order: [...MOVE_GROUPS.flatMap(([, ids]) => ids), ...Object.keys(DRONES)],
    moves: Object.fromEntries(Object.entries(CAMERA_MOVES).map(([id, v]) => [id, { group: v.group, zh: v.zh, en: v.en, ai: v.ai, zhAi: v.zhAi }])),
    transitions: Object.fromEntries(Object.entries(TRANSITION_WORDS).map(([id, [en, ai]]) => [id, { zh: TRANSITIONS[id]?.[0] || id, en, ai }])) };
}
