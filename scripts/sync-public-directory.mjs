// Public snapshots only. Run explicitly to refresh, so a remote outage cannot break a build.
import { load } from 'cheerio';
import { writeFile, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const compact = s => s.replace(/\s+/g, '');
const dataFile = name => new URL('../src/data/' + name + '.json', import.meta.url);
async function get(url) {
  for (let n = 1; ; n++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
      if (!res.ok) throw Error(url + ' ' + res.status);
      return await res.text();
    } catch (err) {
      if (n >= 3) throw err;
      await delay(n * 900);
    }
  }
}
async function save(name, data) {
  await writeFile(dataFile(name), JSON.stringify(data, null, 2) + '\n');
  console.log('Saved', name, data.length);
}

async function profiles() {
  const { images } = JSON.parse(await get('https://raw.githubusercontent.com/Yoru0908/sakamichi-blog-frontend/main/data/member-images.json'));
  const previous = JSON.parse(await readFile(dataFile('profiles'), 'utf8').catch(() => '[]'));
  const members = [];
  const groups = {
    nogizaka: 'https://www.nogizaka46.com/s/n46',
    sakurazaka: 'https://sakurazaka46.com/s/s46',
    hinatazaka: 'https://www.hinatazaka46.com/s/official',
  };
  for (const [group, base] of Object.entries(groups)) {
    const roster = JSON.parse(await get('https://api.46log.com/api/members/' + group));
    const blogs = roster.generations.flatMap(g => g.members);
    const add = (rawName, kana, id, english, dob, origin = '', height = '') => {
      const name = compact(rawName);
      const meta = images[name] || images[rawName];
      if (!meta?.isActive || meta.status !== 'active') return;
      const generation = Number(meta.generationNumber || parseInt(meta.generation, 10));
      const source = base + '/artist/' + id;
      const parts = english.toLowerCase().trim().split(/\s+/);
      // Nogizaka switched its English name order starting with the fifth generation.
      if (group !== 'nogizaka' || generation >= 5) parts.reverse();
      const slug = previous.find(m => m.source === source)?.slug || parts.join('-');
      assert.ok(/^[a-z-]+$/.test(slug) && generation && dob && kana, name + ' ' + slug);
      const birthday = dob.replace(/(\d+)年(\d+)月(\d+)日/, '$1/$2/$3').split('/').map(v=>v.padStart(2,'0')).join('-');
      assert.match(birthday, /^\d{4}-\d\d-\d\d$/);
      members.push({ name, slug, group, generation, kana, birthday, origin, height,
        source, image: meta.imageUrl, blogName: blogs.find(b => compact(b) === name) || name });
    };
    if (group === 'nogizaka') {
      const body = await get(base + '/api/list/member?callback=res');
      const list = JSON.parse(body.slice(body.indexOf('{'), body.lastIndexOf('}') + 1));
      for (const m of list.data) if (m.graduation === 'NO') add(m.name, m.kana, m.code, m.english_name, m.birthday);
    } else {
      const $ = load(await get(base + '/search/artist'));
      const rows = new Map();
      for (const li of $('li[data-member]')) {
        const name = $(li).find('.name,.c-member__name').first().text().trim();
        if (images[compact(name)]?.isActive && !rows.has($(li).attr("data-member"))) rows.set($(li).attr('data-member'), [name, $(li).find('.kana,.c-member__kana').first().text().trim()]);
      }
      for (const [id, [name, kana]] of rows) {
        assert.match(id, /^\d+$/);
        await delay(250);
        const profile = load(await get(base + '/artist/' + id));
        const eng = profile('.prof-elem .eigo,.name_en').first().text().trim();
        const field = label => profile('.prof-elem dt, .p-member__info-table td').filter((_, el) => profile(el).text().trim() === label).first().next().text().trim();
        add(name, kana, id, eng, field('生年月日'), field('出身地'), field('身長'));
      }
    }
    console.log(group, members.filter(m => m.group === group).length);
  }
  const expected = new Set(Object.entries(images).filter(([,v])=>v.isActive && v.status==='active').map(([name])=>compact(name)));
  assert.deepEqual(new Set(members.map(m => m.name)), expected);
  assert.equal(members.length, new Set(members.map(m => m.slug)).size);
  await save('profiles', members);
}

if (process.argv.includes('--profiles')) await profiles();

async function singles() {
  const base = 'https://api.46log.com/api/miguri';
  const { events } = JSON.parse(await get(base + '/soldout-history')).data;
  const releases = [];
  for (const event of events.filter(e => e.roundCount > 0)) {
    const { slug, group, title, sourceUrl } = event;
    const match = title.match(/(\d+(?:st|nd|rd|th))シングル\s*『([^』]+)』/i);
    if (!match) continue;
    assert.ok(['sakurazaka', 'hinatazaka', 'nogizaka'].includes(group));
    assert.match(sourceUrl, /^https:\/\/fortunemusic\.jp\//);
    const d = JSON.parse(await get(base + '/soldout?event=' + encodeURIComponent(slug))).data;
    assert.ok(d.event.slug === slug && d.structureAvailable && d.rounds.length === event.roundCount, slug);
    const rounds = d.rounds.map(r => r.round).sort((a,b) => a-b);
    const rows = [];
    for (const name of d.members) {
      // One legacy roster contains a cancellation notice in the name column.
      if (name === '全て不参加とさせて頂きます。') continue;
      const schedule = new Set(d.memberSlotKeys[name]);
      assert.equal(schedule.size, d.memberTotals[name]);
      const first = new Map();
      for (const cell of d.cells.filter(c => c.member === name)) {
        const key = cell.date + '::' + cell.slot;
        assert.ok(schedule.has(key) && rounds.includes(cell.round), [slug,name,key].join(' '));
        first.set(key, Math.min(first.get(key) ?? Infinity, cell.round));
      }
      const counts = rounds.map(r => [...first.values()].filter(firstRound => firstRound <= r).length);
      rows.push({ name, total: schedule.size, counts });
    }
    assert.equal(rows.reduce((n,r)=>n+r.counts.at(-1),0), d.cells.length);
    const captured = d.rounds.map(r => r.capturedAt).sort().at(-1).slice(0,10);
    releases.push({ slug, group, number: match[1], title: match[2], sourceUrl, captured, rounds, rows });
  }
  assert.ok(releases.length && new Set(releases.map(e=>e.group + e.number)).size === releases.length);
  await save('singles', releases.sort((a,b)=>b.slug.slice(-6).localeCompare(a.slug.slice(-6))));
}
if (process.argv.includes('--singles')) await singles();
