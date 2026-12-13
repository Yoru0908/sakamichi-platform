// Public snapshots only. Scheduled updates run in an isolated preview checkout.
import { load } from 'cheerio';
import { appendFile, writeFile, readFile, rename } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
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
  const temp = dataFile(name + '.next');
  await writeFile(temp, JSON.stringify(data, null, 2) + '\n');
  await rename(temp, dataFile(name));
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
    assert.ok(d.event.slug === slug && d.rounds.length === event.roundCount, slug);
    if (!d.structureAvailable) continue;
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


// Only public index fields enter the archive. The existing reader fetches the body.
async function blogs(incremental) {
  const previous = incremental ? JSON.parse(await readFile(dataFile('blog-index'),'utf8').catch(()=>'[]')) : [];
  const seen = new Map();
  let offset = 0;
  for (;;) {
    const page = JSON.parse(await get('https://api.46log.com/api/blogs?limit=100&offset=' + offset));
    assert.ok(page.success && page.blogs.length && page.total > 0);
    for (const { id, title, member, publish_date, status } of page.blogs) {
      assert.match(id, /^(?:sakurazaka|hinatazaka|nogizaka)-[a-zA-Z0-9_-]{1,80}$/);
      if (status === 'completed') seen.set(id, { id, title, member, date: (publish_date || '').slice(0,10) });
    }
    offset += page.blogs.length;
    if (offset >= page.total) break;
    // Refresh the first page when the old head is still present; do a full pass daily.
    if (offset === page.blogs.length && previous.length && seen.has(previous[0].id)) {
      const combined = [...seen.values(), ...previous.filter(item=>!seen.has(item.id))];
      if (combined.length === page.total) return save('blog-index', combined);
    }
    assert.ok(offset < 49000);
  }
  assert.ok(seen.size > 0);
  await save('blog-index', [...seen.values()]);
}

// Run with macOS launchd. Never execute upstream code, push, or deploy to production.
// Only the public data files are refreshed; the preview code stays on the reviewed commit.
async function refreshPreview() {
  const branch = 'preview/member-history-20261213';
  const project = 'sakamichi-platform';
  const root = join(homedir(), 'Library/Application Support/46log-preview');
  const git = (...args) => execFileSync('git',args,{encoding:'utf8',timeout:90000}).trim();
  assert.equal(process.cwd(),root);
  assert.equal(git('branch','--show-current'),branch);
  assert.equal(git('remote','get-url','origin'),'https://github.com/Yoru0908/sakamichi-platform.git');
  const commit = git('rev-parse','HEAD');
  const stateFile = '.git/preview-sync.json';
  const state = JSON.parse(await readFile(stateFile,'utf8').catch(()=>'{}'));
  const today = new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Tokyo'});
  const full = state.full !== today;
  const digest = createHash('sha256').update(commit);
  if (full) await profiles();
  await singles();
  await blogs(!full);
  for (const name of ['profiles','singles','blog-index']) {
    const file = await readFile(dataFile(name));
    const count = JSON.parse(file).length;
    assert.ok(count >= (state[name] || 0) * 0.85, 'unexpected data loss: ' + name);
    state[name] = count;
    digest.update(file);
  }

  // Read the same GeoJSON snapshots as the existing map refresh jobs. The clone is
  // shallow; fetching the production data ref never checks out or merges that ref.
  git('fetch','--quiet','--depth=1','--no-tags','origin','refs/heads/sakamichi-platform');
  const { maps } = await import('../src/data/seichi.ts');
  for (const file of new Set(Object.values(maps).flatMap(m=>m.files))) {
    const path = 'public/seichi/' + file;
    const raw = execFileSync('git',['show','FETCH_HEAD:'+path],{maxBuffer:25*1024*1024});
    const geo = JSON.parse(raw);
    assert.ok(geo.type==='FeatureCollection' && geo.features?.length >= Math.max(1,(state[file]||0)*0.85),file);
    state[file] = geo.features.length;
    digest.update(raw);
    if (!raw.equals(await readFile(path))) {
      await writeFile(path + '.next',raw);
      await rename(path + '.next',path);
    }
  }
  const hash = digest.digest('hex');
  if (hash !== state.hash) {
    const run = (tool,args) => execFileSync(tool,args,{encoding:'utf8',timeout:600000,maxBuffer:16*1024*1024});
    run('npm',['run','build']);
    console.log(run('npm',['run','check:seo']).trim());
    await appendFile('dist/_headers','\n/*\n  X-Robots-Tag: noindex\n');
    const output = run('node_modules/.bin/wrangler',['pages','deploy','dist','--project-name',project,
      '--branch',branch,'--commit-hash',commit,'--commit-dirty=true']);
    const deployed = output.match(/https:\/\/[0-9a-f]+\.sakamichi-platform-test\.pages\.dev/);
    assert.ok(deployed,'Missing preview URL');
    state.url = deployed[0];
    const xml = await get(state.url + '/sitemap.xml');
    assert.equal(xml,await readFile('dist/sitemap.xml','utf8'));
    const [recent] = JSON.parse(await readFile(dataFile('blog-index'),'utf8'));
    const article = load(await get(state.url + '/blog/' + recent.id + '/'));
    assert.equal(article('link[rel=canonical]').attr('href'), 'https://46log.com/blog/' + recent.id + '/');
    assert.ok(article('astro-island[component-url*="GeoPassGate"]').length);
    assert.equal(JSON.parse(article('script[type="application/ld+json"]').first().text())['@type'],'BlogPosting');
    state.hash = hash;
    state.deployed = new Date().toISOString();
  }
  state.full = today;
  state.checked = new Date().toISOString();
  await writeFile(stateFile+'.next',JSON.stringify(state,null,2));
  await rename(stateFile+'.next',stateFile);
  console.log(state.checked, state.url, state.hash.slice(0,12));
}

if (process.argv.includes('--preview')) await refreshPreview();
else {
  if (process.argv.includes('--profiles')) await profiles();
  if (process.argv.includes('--singles')) await singles();
  if (process.argv.includes('--blogs')) await blogs(process.argv.includes('--incremental'));
}
