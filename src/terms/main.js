// 使用條款、隱私與授權（terms.html）。聯絡與贊助區塊由 support.js 產生，資料在 src/shared/site-config.js。
import '../shared/tokens.css';
import '../about/about.css';
import { mountSiteNav } from '../shared/site-nav.js';
import { mountSupport } from '../shared/support.js';
mountSiteNav({ current: 'terms' });
mountSupport();
