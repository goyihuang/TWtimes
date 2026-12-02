// 果一ai想的 AI 想像影片（YouTube）與網站景點的連動。
// 資料：public/data/videos.json，由 tools/youtube/sync.mjs 每天從頻道的公開 RSS 更新（不用金鑰）。
// 這裡只放純函式，可在 Node 測試（tests/videos.test.mjs）；畫面在 src/videos/（影片頁）與 src/shared/scene-panel.js（景點面板）。

export const CHANNEL = {
  id: 'UCjpi2in-xi2DNlDk2W2xHrQ',
  name: '果一ai想',
  youtube: 'https://www.youtube.com/channel/UCjpi2in-xi2DNlDk2W2xHrQ',
  subscribe: 'https://www.youtube.com/channel/UCjpi2in-xi2DNlDk2W2xHrQ?sub_confirmation=1',
  facebook: 'https://www.facebook.com/Goyiai',
  instagram: 'https://www.instagram.com/goyi_arts.ai/',
  threads: 'https://www.threads.com/@goyi_arts.ai',
};
export const RSS_URL = `https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL.id}`;

/** 比對用：台→臺、全形空白與標點去掉、英文小寫 */
export const norm = s => String(s ?? '').replace(/台/g, '臺').replace(/[\s　·・／/\\|,，、:：「」『』\[\]［］()（）]+/g, '').toLowerCase();

/** 標題含 MV 就是音樂 MV；RSS 連結是 /shorts/ 的是短片 */
export function videoKind({ title = '', short = false } = {}) {
  if (/\bMV\b|MV音樂|音樂故事/i.test(title)) return 'mv';
  if (short) return 'short';
  return 'video';
}

/**
 * 依景點名稱與別名找出影片拍的是哪些 3D 景點。
 * scenes：scene-registry.json 的 scenes（只看 status 為 live 的）。text：標題（加說明更準）。
 * 名稱至少 2 個字才比對，避免「北門」這種短詞誤中太多；同一處只列一次。
 */
export function matchScenes(text, scenes) {
  const t = norm(text), out = [];
  for (const s of scenes || []) {
    if (s.status && s.status !== 'live') continue;
    const names = [s.name, ...(s.aliases || [])].map(norm).filter(n => n.length >= 2);
    if (names.some(n => t.includes(n))) out.push(s.id);
  }
  return out;
}

/** 合併新抓到的影片與既有清單：以影片 id 為準，標題等以新資料為準；manualPlaces 保留人工指定 */
export function mergeVideos(old = [], fresh = [], scenes = []) {
  const map = new Map(old.map(v => [v.id, { ...v }]));
  for (const f of fresh) map.set(f.id, { ...(map.get(f.id) || {}), ...f });
  return [...map.values()].map(v => {
    const auto = matchScenes(`${v.title} ${v.desc || ''}`, scenes);
    const places = v.manualPlaces ? v.manualPlaces : auto;
    return { ...v, kind: videoKind(v), places };
  }).sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

/** 某個景點的影片（MV 排前面，再依日期新到舊） */
export function videosForScene(videos, sceneId) {
  const rank = { mv: 0, video: 1, short: 2 };
  return (videos || []).filter(v => v.places?.includes(sceneId))
    .sort((a, b) => (rank[a.kind] ?? 3) - (rank[b.kind] ?? 3) || String(b.date).localeCompare(String(a.date)));
}

export const thumbURL = id => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;
export const watchURL = id => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
/** 嵌入播放用 youtube-nocookie（不按播放前不設 cookie）；播放次數照樣算進頻道 */
export const embedURL = (id, { autoplay = true } = {}) =>
  `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?rel=0&modestbranding=1&playsinline=1${autoplay ? '&autoplay=1' : ''}`;
export const fmtDuration = s => !s ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** 解析 YouTube 頻道 RSS（Atom）：只取需要的欄位，不依賴 XML 套件 */
export function parseRSS(xml) {
  const dec = s => String(s ?? '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const pick = (e, re) => dec((e.match(re) || [])[1] || '').trim();
  return [...String(xml).matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({
    id: pick(e, /<yt:videoId>([^<]+)<\/yt:videoId>/),
    title: pick(e, /<title>([\s\S]*?)<\/title>/),
    date: pick(e, /<published>([^<]+)<\/published>/).slice(0, 10),
    desc: pick(e, /<media:description>([\s\S]*?)<\/media:description>/).replace(/\s+/g, ' ').slice(0, 280),
    short: /\/shorts\//.test(pick(e, /<link rel="alternate" href="([^"]+)"/)),
  })).filter(v => v.id && v.title);
}
