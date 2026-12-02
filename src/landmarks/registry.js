// 地標登記表：哪些 OSM 建物要換成程序化重建模型。
// 對位：先找 OSM 同名建物（names），用它的外接矩形定中心與方位；找不到才用 lat/lng/heading。
// heading：正面朝向（方位角，0 北、90 東、180 南、270 西）。fit：true 表示依 OSM 腳印長寬縮放（宮殿式）。
// place：places-101 的景點 id（建物檢視器「進街景」用 ./?place=osm&id=）。
// grade：依據表可信度（B：依照片與公開尺寸程序化重建；C：示意）。sources：尺寸與造型依據。
export const LANDMARKS = [
  {
    id: 'presidential-office', name: '總統府（舊臺灣總督府）', builder: 'presidentialOffice', names: ['總統府', '中華民國總統府', '臺灣總督府'],
    lat: 25.04006, lng: 121.51193, heading: 90, grade: 'B', year: 1919, place: 'taipei-presidential',
    sources: ['日字形平面約 140 × 85 m、中央塔樓高約 60 m、正面朝東（凱達格蘭大道）', '紅磚白色飾帶（辰野式）立面、三拱車寄：依現況照片比例'],
  },
  {
    id: 'cks-memorial-hall', name: '中正紀念堂', builder: 'cksHall', names: ['中正紀念堂', '國立中正紀念堂'],
    lat: 25.03458, lng: 121.52178, heading: 270, grade: 'B', year: 1980, place: 'taipei-cks',
    sources: ['總高約 70 m、方形台基、白色堂身、藍色琉璃瓦八角重簷攢尖頂、金色寶頂，正面朝西', '正面 89 階（台基高約 15 m）'],
  },
  {
    id: 'national-theater', name: '國家戲劇院', builder: 'palaceHall', names: ['國家戲劇院'], fit: true, heading: 0, grade: 'C', year: 1987, place: 'taipei-cks',
    params: { H: 37, roof: 'hip', tile: '#d6a128' }, sources: ['重簷廡殿頂、黃琉璃瓦、紅柱迴廊；長寬依 OSM 腳印，高 37 m 依 OSM height'],
  },
  {
    id: 'national-concert-hall', name: '國家音樂廳', builder: 'palaceHall', names: ['國家音樂廳'], fit: true, heading: 180, grade: 'C', year: 1987, place: 'taipei-cks',
    params: { H: 37, roof: 'xieshan', tile: '#d6a128' }, sources: ['重簷歇山頂、黃琉璃瓦、紅柱迴廊；長寬依 OSM 腳印，高 37 m 依 OSM height'],
  },
  {
    id: 'taipei-101', name: '台北 101', builder: 'taipei101', names: [], tallest: { maxArea: 6000, within: 150 }, maxH: 520,
    lat: 25.03358, lng: 121.56478, heading: 0, grade: 'B', year: 2004, place: 'taipei-101',
    sources: ['總高 508 m、101 層：基座 25 層斜收＋8 節各 8 層的倒梯形塔節（花開節節高升）、四面如意古錢裝飾、塔尖 60 m', '位置與方位對齊 OSM 塔身分件（最高、面積最小的那塊）'],
  },
];
