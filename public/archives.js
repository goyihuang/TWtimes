// Display records follow the map stops from the station to the market.
// source and credit describe the published image. localReference names the collection material used for comparison.
// story：這筆史料掛在年代記哪一則故事下（2026-12-05 起「時空手記」併進年代記）
window.ARCHIVES = [
  {
    id: 'station', story: 'taichu-station',
    title: '臺中驛前的人力車',
    era: '約 1931 年',
    description: '兩輛人力車停在空曠的站前，連續的門廊橫過站房正面。順著中央高窗往上看，可以辨認山牆與屋頂上的小塔。',
    localReference: '今昔／臺中收藏的約 1931 年車站影像，與典藏原圖可逐項對照。',
    image: 'archive-station.jpg',
    source: 'https://tcmb.culture.tw/zh-tw/detail?id=660595&indexCode=Culture_Object',
    credit: '何輝澤提供，臺中市政府文化局建檔。國家文化記憶庫《臺中火車站》。',
    license: 'PDM 公眾領域'
  },
  {
    id: 'river', story: 'green-river',
    title: '柳蔭下的綠川',
    era: '日治時期，確年待考',
    description: '兩排柳樹向水面傾垂，右岸有人蹲在水邊洗衣。沿著狹長河道望去，小橋把兩岸街屋連在一起。這張明信片記錄了綠川沿岸的樣貌，館藏未標定拍攝橋位。',
    localReference: '今昔／臺中收藏的綠川、宮原眼科與新盛橋通影像，提供河岸及轉角立面參照。',
    image: 'archive-river.jpg',
    source: 'https://collections.nmth.gov.tw/CollectionContent.aspx?a=132&rno=2001.008.0881',
    credit: '國立臺灣歷史博物館藏《臺中綠川》，藏品號 2001.008.0881。',
    license: 'PDM 公眾領域'
  },
  {
    id: 'market', story: 'green-river',
    title: '櫻橋對岸的第一市場',
    era: '日治時期，確年待考',
    description: '牛車走過櫻橋，遠處是第一市場的斜屋頂和入口山牆。當年的櫻橋通就是今天的臺灣大道一段，市場所在街廓後來建起第一廣場，今稱東協廣場。',
    localReference: '今昔／臺中收藏的第一市場、櫻橋及中正路今昔照片，提供市場屋頂及街道外觀參照。',
    image: 'archive-market.jpg',
    source: 'https://tcmb.culture.tw/zh-tw/detail?id=661736&indexCode=Culture_Object',
    credit: '楊永智提供，臺中市政府文化局建檔。國家文化記憶庫《臺中市第一市場》。',
    license: 'PDM 公眾領域'
  },
  {
    id:'changhua', story: 'changhua-roundhouse', title:'彰化驛的唐破風入口', era:'日治時期，確年待考',
    description:'木造站房中央的雨庇向前伸出，兩側屋簷下可見旅客與人力車。當代場景取材自 2021 年整修後的玻璃正面與連續弧形雨棚。',
    localReference:'另參照「今昔／彰化」的木造彰化驛與車站今昔照片。',
    image:'archive-changhua.jpg',source:'https://collections.nmth.gov.tw/CollectionContent.aspx?a=132&rno=2001.008.0929',
    credit:'國立臺灣歷史博物館藏《彰化火車站》，藏品號 2001.008.0929。',license:'PDM 公眾領域',
    more:'https://tcmb.culture.tw/zh-tw/detail?id=666399&indexCode=Culture_Place',moreLabel:'比較 1935 年與 2021 年站房'
  },
  {
    id:'roundhouse', story: 'changhua-roundhouse', title:'從轉車臺看十二股車庫', era:'1933 年擴建後／當代',
    description:'站在轉車臺前，可沿著十二條股道逐一找到庫門。歷史場景取 1933 年擴建後的格局；切到當代，可以比較觀景臺與柴電機車。機車種類、停放位置及人物為情境示意。',
    localReference:'參照「今昔／彰化」車庫影像、國定古蹟資料及 OpenStreetMap 軌道。',
    image:'scene-roundhouse.jpg',credit:'上圖為本站立體場景取景。',license:'',
    source:'https://commons.wikimedia.org/wiki/File:TRA_Changhua_Roundhouse_01.jpg',sourceLabel:'2007 年現地原照 · kamakura',
    more:'https://tcmb.culture.tw/zh-tw/detail?id=20220804000001&indexCode=BOCH_CountryCulture_11',moreLabel:'查看國定古蹟紀錄'
  },
  {
    id:'taipei', story: 'taipei-station-1986',title:'從館前路看臺北車站',era:'1970 年代／當代',
    description:'舊站的中央入口正對館前路，旅客常約在前方噴水池碰面。現代站房在它東側，忠孝西路一面可見長列柱廊與寬大的紅色斜屋頂。切換年代可看出站址的偏移，按「近看本年代站房」可重新對準入口。',
    image:'scene-taipei.jpg',credit:'上圖為本站立體場景取景。',license:'',
    source:'https://tcmb.culture.tw/zh-tw/detail?id=144000003224&indexCode=MOCCOLLECTIONS',sourceLabel:'臺北市立文獻館 · 舊站原照',
    more:'https://travel.taipei/zh-tw/news/details/27418',moreLabel:'臺北市政府 · 歷代站房沿革',
    localReference:'參照「今昔／台北」的 1975 年站前及新舊站房對照影像。舊站位置以館前路軸線定位，進深、噴水池及周邊街屋依影像推估。'
  },
  {
    id:'kaohsiung', story: 'kaohsiung-station',title:'從中山路望向高雄驛',era:'1940 年代／當代',
    description:'從站前廣場看，正面時鐘位在帝冠屋頂下方，寬雨庇通往候車大廳。昔日站房向兩側延伸，月臺和鐵軌都在地面。如今老站房坐落在南側入口，後方可見綠色天棚和商辦、旅館兩棟大樓。',
    image:'scene-kaohsiung.jpg',credit:'本站三維場景取景。',license:'',
    source:'https://takao.kcg.gov.tw/article/3529',sourceLabel:'高雄市政府 · 新舊站對照與現場照片',
    more:'https://www.mecanoo.nl/Projects/project/170/Kaohsiung-Station',moreLabel:'Mecanoo · 車站建築設計',
    localReference:'參照今昔收藏中 1941、1948 年站前照片與 2025 年空拍影像。天棚、雙塔及保留站房依現代圖資定位。屋高、歷史月臺配置與周邊街屋為影像推估。'
  }
];
