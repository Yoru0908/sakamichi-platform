// Public map routes and their build-time data, shared by the catalogue and guides.
export const maps = {
  sakurazaka: { name: '櫻坂46', files: ['sakurazaka-all.geojson', 'sakumap-supplement.geojson'] },
  hinatazaka: { name: '日向坂46', files: ['hinatazaka-all.geojson'] },
  keyakizaka: { name: '欅坂46', files: ['keyakizaka-all.geojson'] },
  'keyaki-hiragana': { name: 'けやき坂46', files: ['keyaki-hiragana.geojson'] },
  'yamakawa-ui': { name: '山川宇衣', files: ['yamakawa-ui.geojson'] },
  oversea: { name: '櫻坂46 海外', files: ['oversea.geojson'] },
  tokyo10sha: { name: '東京十社めぐり', files: ['tokyo10sha.geojson'] },
  'fumi-sakurazaka': { name: '欅坂46・櫻坂46 fumi版', files: ['fumi-sakurazaka.geojson'] },
};

// Static guides and place pages share the approved map snapshots. Do not publish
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

const existing = new Map<string,string>();
export const catalogues = Object.entries(maps).map(([map,{name,files}]) => {
  const features: {properties:Scene}[] = files.flatMap(file =>
    JSON.parse(readFileSync(`${process.cwd()}/public/seichi/${file}`, 'utf8')).features);
  const shared = new Map<string,string>();
  const places = new Map<string, NonNullable<ReturnType<typeof publishedScene>>[]>();
  for (const {properties} of features) {
    const scene = publishedScene(properties,map);
    if (!scene) continue;
    const identity = scene.title + '\n' + scene.work;
    if (map === 'fumi-sakurazaka' && existing.has(identity)) {
      shared.set(scene.title, existing.get(identity)!);
      continue;
    }
    const entries = places.get(scene.title) || [];
    if (!entries.some(e=>e.work===scene.work && e.source===scene.source)) entries.push(scene);
    places.set(scene.title,entries);
  }
  const spots = [...places.entries()].map(([title, scenes]) => {
    // Source row IDs can be renumbered on sync. Use the public name, scoped to this map.
    const slug = map + '-' + createHash('sha256').update(title).digest('hex').slice(0,16);
    for (const scene of scenes) existing.set(title + '\n' + scene.work, '/seichi/spot/' + slug + '/');
    return { title, slug, scenes, href:'/seichi/spot/' + slug + '/' };
  });
  return {map,name,spots,shared:[...shared],count:features.length};
});
