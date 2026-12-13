// Public map routes and their build-time data, shared by maps and place links.
export const maps = {
  sakurazaka: {
    name: '櫻坂46', files: ['sakurazaka-all.geojson', 'sakumap-supplement.geojson'],
    title: '櫻坂46 ロケ地マップ (総合版)',
    description: '櫻坂46の歴代MV・PV・雑誌・サイン会店舗・テレビ番組・ブログ出演地点を掲載（fumi Diary 2号店様データより整理）。',
    feed: '/api/seichi-data/sakurazaka',
    viewer: { sourceReferences: ['fumi Diary 2号店', '番組・Vlogの公開情報', '櫻坂チャンネル / 公式ブログ / 雑誌'], memberName: '櫻坂46 総合' },
  },
  hinatazaka: {
    name: '日向坂46', files: ['hinatazaka-all.geojson'],
    title: '日向坂46 聖地巡礼マップ',
    description: '日向坂46（けやき坂46）の聖地巡礼マップ。清水ひなたさん作成のマイマップを自動同期し、MV撮影地・写真集・日向ちゃんねる・ブログ等を網羅。',
    feed: '/api/seichi-data/hinatazaka',
    viewer: { memberName: '日向坂46', groupLabel: '日向坂46', groupColor: 'var(--color-brand-hinata-dark)', sourceReferences: ['清水ひなた 日向坂46聖地マイマップ'], locationCredits: '清水ひなた 様' },
  },
  keyakizaka: {
    name: '欅坂46', files: ['keyakizaka-all.geojson'],
    title: '欅坂46 ロケ地マップ (歴史アーカイブ)',
    description: '欅坂46（2015〜2020）の歴代全MV（サイレントマジョリティー〜黒い羊）・雑誌・サイン・けやかけ・ブログ・イベント会場アーカイブ。',
    viewer: { memberName: '欅坂46 歴史アーカイブ' },
  },
  'keyaki-hiragana': {
    name: 'けやき坂46', files: ['keyaki-hiragana.geojson'],
    title: 'けやき坂46 ロケ地マップ',
    description: 'けやき坂46（日向坂46前身）のMV・雑誌・特典映像ロケ地マップ。fumi Diary 2号店データより。',
    viewer: { memberName: 'けやき坂46 ロケ地', groupLabel: 'けやき坂46', groupColor: '#8B5CF6' },
  },
  'yamakawa-ui': {
    name: '山川宇衣', files: ['yamakawa-ui.geojson'],
    title: '山川宇衣 聖地巡礼マップ',
    description: '櫻坂46四期生・山川宇衣の聖地巡礼マップ。仙台・松島のデビューVlogや長野の櫻旅をはじめ、MV・個人PV・雑誌・ブログのロケ地を探せます。',
    feed: '/api/seichi-data/yamakawa-ui',
    viewer: { memberName: '山川宇衣' },
  },
  oversea: {
    name: '櫻坂46 海外', files: ['oversea.geojson'],
    title: '櫻坂46 海外聖地巡礼マップ (OVERSEA Map)',
    description: '櫻坂46の海外活動・聖地巡礼マップ（CybeRiz Seiryuu (Riz) 様制作：パリ・台北・香港・LA・ソウル・マレーシア・シンガポール等）。',
    feed: '/api/seichi-data/oversea',
    viewer: { memberName: '櫻坂46 海外活動', sourceReferences: ['FULL of Sakurazaka46 OVERSEA Map'], locationCredits: 'CybeRiz and others' },
  },
  tokyo10sha: {
    name: '東京十社めぐり', files: ['tokyo10sha.geojson'],
    title: '櫻坂46 的野美青・山下瞳月 東京10社めぐりマップ',
    description: '櫻坂46 三期生 的野美青、山下瞳月による東京10社めぐり聖地巡礼マップ。',
    viewer: { memberName: '的野美青・山下瞳月 東京10社' },
  },
  'fumi-sakurazaka': {
    name: '欅坂46・櫻坂46 fumi版', files: ['fumi-sakurazaka.geojson'],
    title: '欅坂46 & 櫻坂46 ロケ地Map (fumi Diary 2号店)',
    description: 'fumi Diary 2号店様による欅坂46・櫻坂46の聖地巡礼・ロケ地マップ。MV・雑誌・サイン・テレビ・ブログ出演地を掲載。',
    viewer: { memberName: '欅坂46 & 櫻坂46' },
  },
};

// Maps and place pages share the approved map snapshots. Do not publish
// raw notes, private media, exact coordinates or free-form addresses on place pages.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

type Scene = {
  id: string; sourceKey?: string; name: string; sceneTitle?: string; sceneNote?: string;
  category?: string; subcategory?: string; sourceUrl?: string; sourceLabel?: string;
  members?: string[]; source?: {layer?: string};
};
const publicVenue = /駅|空港|公園|庭園|水族館|動物園|遊園地|展望台|神社|大社|神宮|八幡宮|天満宮|寺$|美術館|博物館|記念館|科学館|植物園|橋$|広場|観光|海岸|球場|ドーム|アリーナ|スタジアム|劇場|映画館|書店|センター街|商店街|タワー|水門|道の駅|店$|カフェ|レストラン|公会堂|文化会館|水族馆|博物馆|機場|机场|公园|廣場|广场|車站|车站/;
const unsuitable = /(?:MSG|メッセージ|トークアプリ|ファンクラブ|有料|自宅|実家|学校|中学|高校|大学|学院|学園|校舎|通学|幼稚園|保育園|仕事場|勤務先|私有|住宅|マンション|アパート|宿泊|ホテル|旅館|病院|非公開|立入禁止|推測|未確認|未検証|未実施|候補地|工事|跡地|関係者|歩道橋付近|自宅|職場|病棟|マンション|実家|民家|寮|小屋|キャンパス|施設内|出待ち|閉店|不明|削除|プライベート|待ち伏せ|\?\?|推定)/i;
const sourceHost = /^(?:www\.)?(?:youtube\.com|youtu\.be|google\.com|fumichen2\.livedoor\.blog|blog\.livedoor\.jp|sakurazaka46\.com|hinatazaka46\.com|tbsradio\.jp|bilibili\.com)$/;
function publishedScene(p: Scene, map:string) {
  const title = p.name?.trim();
  if (!title || !publicVenue.test(title) || title.length > 76 || !p.sourceUrl || !p.id) return;
  if (unsuitable.test([title,p.sceneTitle,p.sceneNote,p.category,p.subcategory,p.sourceLabel,p.source?.layer].join(' '))) return;
  if (!URL.canParse(p.sourceUrl)) return;
  const source = new URL(p.sourceUrl);
  if (!/^https?:$/.test(source.protocol) || !sourceHost.test(source.hostname)) return;
  // A category alone is not a work. Extract only a short, quoted work title;
  // never expose the surrounding notes or their embedded links.
  const quoted = p.sceneNote?.match(/「([^「」<>\n]{1,46})」/)?.[1];
  const work = [p.sceneTitle, quoted && '「' + quoted + '」',
    map === 'tokyo10sha' ? '的野美青・山下瞳月 東京十社めぐり' : undefined,
    map === 'yamakawa-ui' || map === 'oversea' ? p.subcategory : undefined]
    .find(s => s && s !== title && !/https?:|[<>]/.test(s) && s.length < 100);
  if (!work || title === '徒歩橋' || /https?:|[<>]/.test(title)) return;
  const sourceLabel = p.sourceLabel || source.hostname;
  return {title, work, source:source.href, sourceLabel, key:p.sourceKey || p.id};
}

const existing = new Set<string>();
export const catalogues = Object.entries(maps).map(([map,{name,files}]) => {
  const features: {properties:Scene}[] = files.flatMap(file =>
    JSON.parse(readFileSync(`${process.cwd()}/public/seichi/${file}`, 'utf8')).features);
  const places = new Map<string, NonNullable<ReturnType<typeof publishedScene>>[]>();
  for (const {properties} of features) {
    const scene = publishedScene(properties,map);
    if (!scene) continue;
    const identity = scene.title + '\n' + scene.work;
    if (map === 'fumi-sakurazaka' && existing.has(identity)) {
      continue;
    }
    const entries = places.get(scene.title) || [];
    if (!entries.some(e=>e.work===scene.work && e.source===scene.source)) entries.push(scene);
    places.set(scene.title,entries);
  }
  const spots = [...places.entries()].map(([title, scenes]) => {
    // Source row IDs can be renumbered on sync. Use the public name, scoped to this map.
    const slug = map + '-' + createHash('sha256').update(title).digest('hex').slice(0,16);
    for (const scene of scenes) existing.add(title + '\n' + scene.work);
    return { title, slug, scenes, href:'/seichi/spot/' + slug + '/' };
  });
  return {map,name,spots,count:features.length};
});
