// 產生全站分頁圖示（favicon）：SVG、ICO（16/32/48）、PNG（32、180 apple-touch、192、512）與 manifest，
// 並把 <link> 寫進每一頁 <!-- site-icons --> … <!-- /site-icons --> 之間（沒有標記就插在 <meta charset> 後）。
// 換款：node tools/icons/build-icons.cjs [station|island|seal]（預設 station）
// 需要 Playwright（用 Chromium 把 SVG 算成 PNG）。
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const DESIGN = process.argv[2] || 'station';
const PAGES = ['index.html', 'map.html', 'chronicle.html', 'compare.html', 'studio.html', 'buildings.html', 'taichung-1935.html', 'yuanshan.html', 'tainan.html', 'about.html', 'public/taipei.html'];
const ICON_HTML = '<link rel="icon" href="./favicon.ico" sizes="48x48"><link rel="icon" href="./favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="./apple-touch-icon.png"><link rel="manifest" href="./site.webmanifest">';
module.exports = { PAGES, ICON_HTML };

// PNG 包成 ICO（Vista 以後支援 PNG 內嵌）
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let off = head.length;
  pngs.forEach(([size, buf], i) => {
    const o = 6 + 16 * i;
    head[o] = size % 256; head[o + 1] = size % 256; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(buf.length, o + 8); head.writeUInt32LE(off, o + 12); off += buf.length;
  });
  return Buffer.concat([head, ...pngs.map(p => p[1])]);
}

async function main() {
  const { chromium } = require('playwright');
  const svg = fs.readFileSync(path.join(__dirname, 'designs', DESIGN + '.svg'), 'utf8');
  // 手機桌面圖示要滿版不透明：拿掉圓角、底下鋪奶油色
  const square = svg.replace(/rx="1[0-9]"/g, 'rx="0"').replace(/<circle cx="32" cy="32" r="31"/, '<rect width="64" height="64"');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const shot = async (src, size, bg) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<style>html,body{margin:0;background:${bg || 'transparent'}}img{display:block}</style><img width="${size}" height="${size}" src="data:image/svg+xml;base64,${Buffer.from(src).toString('base64')}">`);
    return page.screenshot({ omitBackground: !bg, clip: { x: 0, y: 0, width: size, height: size } });
  };
  const pub = p => path.join(ROOT, 'public', p);
  fs.writeFileSync(pub('favicon.svg'), svg);
  fs.writeFileSync(pub('favicon.ico'), ico([[16, await shot(svg, 16)], [32, await shot(svg, 32)], [48, await shot(svg, 48)]]));
  fs.writeFileSync(pub('apple-touch-icon.png'), await shot(square, 180, '#f5f2e9'));
  fs.writeFileSync(pub('icon-192.png'), await shot(square, 192, '#f5f2e9'));
  fs.writeFileSync(pub('icon-512.png'), await shot(square, 512, '#f5f2e9'));
  fs.writeFileSync(pub('site.webmanifest'), JSON.stringify({
    name: '今昔街影｜臺灣街景觀測所', short_name: '今昔街影', start_url: './', display: 'standalone',
    background_color: '#f5f2e9', theme_color: '#f5f2e9',
    icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml' }],
  }, null, 2) + '\n');
  await browser.close();
  for (const f of PAGES) {
    const file = path.join(ROOT, f), s = fs.readFileSync(file, 'utf8');
    const block = `<!-- site-icons -->${ICON_HTML}<!-- /site-icons -->`;
    const out = s.includes('<!-- site-icons -->') ? s.replace(/<!-- site-icons -->[\s\S]*?<!-- \/site-icons -->/, block) : s.replace('<meta charset="utf-8">', '<meta charset="utf-8">' + block);
    if (out === s && !s.includes(block)) console.warn('找不到插入位置：', f);
    fs.writeFileSync(file, out);
  }
  console.log('icons ok:', DESIGN);
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
