import { defineConfig } from 'vite';
// base './' 讓網站可以部署在 GitHub Pages 子路徑（/TWtimes/）或任何網域
export default defineConfig({
  base: './',
  build: {
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      input: ['index.html', 'map.html', 'chronicle.html', 'studio.html', 'buildings.html', 'compare.html', 'taichung-1935.html', 'yuanshan.html', 'tainan.html', 'about.html', 'videos.html', 'story.html', 'learn.html', 'terms.html', 'game.html', 'wardrobe.html', 'zukan.html', 'buildlog.html', 'making.html', 'story-map.html'],
    },
  },
});
