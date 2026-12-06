// 故事頁分享預覽：FB／LINE 爬蟲不跑 JS，所以 story.html 寫死的 <title> 會被拿去當每個故事的預覽。
// 這裡依 ?id= 算出該故事的標題、說明、圖，給 functions/story.js 在回應時改寫 <head>。
export function storyMeta(story, origin) {
  if (!story) return null;
  const img = `story/${story.id}/poster.jpg`;
  return {
    title: `${story.title}｜今昔街影`,
    description: story.lede || '',
    image: new URL(img, origin + '/').href,
    url: `${origin}/story?id=${encodeURIComponent(story.id)}`,
  };
}
