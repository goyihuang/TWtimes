// 片場「本機 AI 解讀」：規則聽不懂的自由說法，交給在使用者自己瀏覽器裡跑的小模型「改寫成片場聽得懂的指令」，再交回 director.js 解析。
// - 免費、免金鑰、不連任何 AI 伺服器：用 WebLLM（@mlc-ai/web-llm，Apache-2.0）在 WebGPU 上跑 Qwen2.5-1.5B-Instruct（Apache-2.0）。
// - 第一次使用要下載模型（約 1 GB，之後存在瀏覽器快取）；沒有 WebGPU 的瀏覽器不顯示這個功能。
// - 模型只產生「中文指令句」，不能直接改場景；真正執行的還是規則解析器，所以 AI 說錯也只會放建物庫裡有的東西。
import { NOUNS, STAND_INS } from './director.js';

export const AI_MODEL = 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC';
export const AI_SIZE = '約 1 GB';
export const aiSupported = () => typeof navigator !== 'undefined' && !!navigator.gpu;

/** 回應格式：{ "commands": ["左邊放三棵椰子樹", "改成黃昏下雨"] } */
export const AI_SCHEMA = { type: 'object', properties: { commands: { type: 'array', items: { type: 'string' }, maxItems: 8 } }, required: ['commands'] };

/** 給模型的說明：能用的名詞（取自 director 的名詞表）＋標準句型範例 */
export function systemPrompt() {
  const nouns = [...new Set(NOUNS.map(n => n[2]).concat(STAND_INS.map(s => s[1].replace('（替身）', ''))))].join('、');
  return [
    '你是電影片場的搭景助理。使用者會用很自由的中文描述想要的場景，你要把它改寫成「片場指令」清單，只輸出 JSON：{"commands":[…]}。',
    '每一句指令只做一件事，只能用下面這些句型：',
    '・放東西：「（位置）放（數量）（年代）（名詞）」，位置可用 左邊、右邊、兩側、遠處、前面、中間、在（名詞）旁邊；年代可用 清代、日治、戰後、現代。',
    '・天氣時刻：「改成清晨／上午／正午／下午／黃昏／晚上」「晚上八點」「下雨」「起霧」「濃霧」「陰天」「放晴」。',
    '・地面：「地面換成草地／柏油／石板／泥土／水泥」。調色：「老照片調色」。',
    '・鏡頭：「鏡頭推軌 8 秒」「鏡頭環繞」「鏡頭拉遠」「空拍升起」「85mm 長鏡頭」。',
    '・刪除：「刪掉所有（名詞）」。',
    `能放的名詞只有：${nouns}。描述裡的東西若不在清單上，換成最接近的名詞；完全沒有就略過。`,
    '數量用阿拉伯數字或國字加量詞（三棵、兩台、一排）。不要解釋，不要加別的文字。',
    '範例：「想要一個下著雨的日本時代車站前，路邊有幾台人力車，天快黑了」→ {"commands":["放日治的車站","在車站旁邊放三台人力車","改成黃昏","下雨"]}',
    '範例：「現代街頭，兩邊都是店，有公車開過，鏡頭慢慢往前」→ {"commands":["兩側放一排現代街屋","放一台公車","鏡頭推軌 10 秒"]}',
  ].join('\n');
}

/** 把模型回覆清成安全的指令句陣列（去掉怪字元、限制長度與數量）；壞掉的回覆回傳 [] */
export function cleanCommands(reply) {
  let data = reply;
  if (typeof reply === 'string') { const m = reply.match(/\{[\s\S]*\}/); try { data = JSON.parse(m ? m[0] : reply); } catch { return []; } }
  const list = Array.isArray(data?.commands) ? data.commands : Array.isArray(data) ? data : [];
  return list.filter(s => typeof s === 'string').map(s => s.replace(/[<>{}\[\]"`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40)).filter(Boolean).slice(0, 8);
}

let engine = null, loading = null;
export const aiReady = () => !!engine;
/** 載入模型（第一次會下載）。onProgress({ progress:0–1, text }) */
export function loadAI(onProgress = () => {}) {
  if (engine) return Promise.resolve(engine);
  if (!loading) loading = import('@mlc-ai/web-llm').then(({ CreateMLCEngine }) => CreateMLCEngine(AI_MODEL, { initProgressCallback: p => onProgress({ progress: p.progress ?? 0, text: p.text || '' }) }))
    .then(e => (engine = e)).catch(err => { loading = null; throw err; });
  return loading;
}

/** 自由說法 → 片場指令句陣列 */
export async function aiRewrite(text) {
  if (!engine) throw new Error('本機 AI 還沒載入');
  const r = await engine.chat.completions.create({
    messages: [{ role: 'system', content: systemPrompt() }, { role: 'user', content: String(text).slice(0, 300) }],
    temperature: 0.1, max_tokens: 256, response_format: { type: 'json_object', schema: JSON.stringify(AI_SCHEMA) },
  });
  return cleanCommands(r.choices?.[0]?.message?.content || '');
}
