// 網站對外資訊集中在這一個檔：社群帳號、贊助、聯絡信箱。改這裡全站都會跟著變（說明 docs/licensing.md）。
import { CHANNEL } from './videos.js';

export const SITE = {
  name: '今昔街影',
  brand: CHANNEL.name,
  social: [
    { id: 'fb', label: 'Facebook 粉專「果一ai想」', short: 'Facebook', href: CHANNEL.facebook },
    { id: 'yt', label: 'YouTube「果一ai想」', short: 'YouTube', href: CHANNEL.youtube },
    { id: 'ig', label: 'Instagram', short: 'Instagram', href: CHANNEL.instagram },
    { id: 'th', label: 'Threads', short: 'Threads', href: CHANNEL.threads },
  ],
  // Ko-fi 帳號名稱（ko-fi.com/<這裡>）。還沒註冊就留空，贊助按鈕不會出現。
  kofi: 'goyiai400',
  // 聯絡信箱：反過來寫、分兩段，網頁上點了才組出 mailto，減少被爬蟲收集寄垃圾信。
  // 換信箱：把「@」後面和前面分別倒過來填進去，例如 abc@gmail.com → ['moc.liamg', 'cba']。
  mail: ['moc.liamg', '7130cinimod'],
};

const rev = (s) => [...s].reverse().join('');
/** 組出信箱（只在使用者點擊時呼叫） */
export const contactEmail = (m = SITE.mail) => (m?.length === 2 && m[0] && m[1]) ? `${rev(m[1])}@${rev(m[0])}` : '';
export const kofiHref = (k = SITE.kofi) => k ? `https://ko-fi.com/${encodeURIComponent(k)}` : '';
