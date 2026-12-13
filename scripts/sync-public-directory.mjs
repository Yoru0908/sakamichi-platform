// Public snapshots only. Scheduled updates run in an isolated checkout.
import { load } from 'cheerio';
import { writeFile, readFile, rename, mkdir, unlink, statfs } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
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

// Reuse the original Homeserver installation path and Git publisher after promotion.
// Publish just the public <main> and metadata. No app code, article bodies or credentials.
const root = '/vol1/46log-preview';
const published = join(root,'published');
const production = process.argv.includes('--publish');
const remoteBranch = production ? 'data/46log-public-pages' : 'preview/46log-public-pages';
const appBranch = production ? 'sakamichi-platform' : 'preview/member-history-20261213';
const git = (...args) => execFileSync('git',args,{cwd:published,encoding:'utf8',timeout:120000}).trim();

async function publishPages() {
  assert.equal(git('branch','--show-current'),remoteBranch);
  assert.equal(git('remote','get-url','origin'),'https://github.com/Yoru0908/sakamichi-platform.git');
  const xml = await readFile('dist/sitemap.xml','utf8');
  const paths = [...xml.matchAll(/<loc>https:\/\/46log.com(\/[^<]*)<\/loc>/g)].map(m=>m[1])
    .filter(path => /^\/(?:member(?:\/[a-z-]+)?|seichi(?:\/(?:spot\/)?[a-z0-9-]+)?|miguri\/history\/(?:singles|[a-z]+\/\d+[a-z]+))\/$/.test(path));
  assert.ok(paths.length>100 && paths.length<15000);
  const files = new Set(['sitemap.xml','blog-index.json']);
  // Read the validated build, not the in-process map catalogue from before the sync.
  const pages = new Map();
  const directories = new Map();
  for (const path of paths) {
    const $ = load(await readFile('dist'+path+'index.html','utf8'));
    assert.equal($('link[rel=canonical]').attr('href'),'https://46log.com'+path);
    const page = { path, title: $('title').text(), description: $('meta[name=description]').attr('content') };
    const entry = $('[data-seichi-map]');
    if (entry.length) {
      // Group places by map. Never copy Astro island markup or asset hashes into Git.
      const parent = '/seichi/' + entry.attr('data-seichi-map') + '/';
      if (!directories.has(parent)) directories.set(parent, []);
      const list = directories.get(parent);
      if (path !== parent) {
        const key = entry.attr('data-spot-key');
        const name = entry.attr('data-spot-name');
        assert.ok(key && name && path.startsWith('/seichi/spot/'));
        list.push({ ...page, key, name });
        continue;
      }
      page.places = list;
    } else {
      assert.equal($('main script, main iframe, main object, main embed, main astro-island, main form').length,0);
      $('main *').each((_,el)=>{
        for (const key of Object.keys(el.attribs)) if (/^on/i.test(key)) $(el).removeAttr(key);
      });
      page.main = $('main').html();
    }
    pages.set(path, page);
  }
  for (const parent of directories.keys()) assert.ok(pages.has(parent), parent);
  for (const [path, page] of pages) {
    const file = path.slice(1,-1)+'.json';
    files.add(file);
    const target = join(published,file);
    await mkdir(dirname(target),{recursive:true});
    await writeFile(target,JSON.stringify(page));
  }
  for (const file of git('ls-files').split('\n').filter(Boolean)) {
    assert.match(file,/^(?:blog-index\.json|(?:member|seichi|miguri)[a-z0-9\/-]*\.json|sitemap\.xml)$/);
    if (!files.has(file)) await unlink(join(published,file)).catch(err=>{if(err.code!=='ENOENT') throw err;});
  }
  // check:seo verifies the exact field allowlist and every blog URL before publish.
  const index = JSON.parse(await readFile(dataFile('blog-index'),'utf8'));
  await writeFile(join(published,'blog-index.json'),JSON.stringify(index.map(({id,title,member,date})=>({id,title,member,date}))));
  await writeFile(join(published,'sitemap.xml'),xml);
  git('add','-A','--','member','member.json','seichi','seichi.json','miguri','blog-index.json','sitemap.xml');
  if (git('diff','--cached','--name-only')) git('commit','-qm','data: refresh public 46log pages');
  git('push','--quiet','origin','HEAD:refs/heads/'+remoteBranch);
  return git('rev-parse','HEAD');
}

async function refreshDirectory() {
  assert.equal(process.cwd(),join(root,'app'));
  assert.equal(execFileSync('git',['branch','--show-current'],{encoding:'utf8'}).trim(),appBranch);
  const disk = await statfs(root);
  assert.ok(disk.bavail/disk.blocks>0.05,'/vol1 above 95%');
  const stateFile = join(root,'sync.json');
  const state = JSON.parse(await readFile(stateFile,'utf8').catch(()=>'{}'));
  const today = new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Tokyo'});
  const full = state.full !== today;
  const digest = createHash('sha256').update(remoteBranch).update(execFileSync('git',['rev-parse','HEAD']));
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
  // Reuse the committed snapshots of all three existing seichi jobs, at one revision.
  const repo = '/vol1/sakamichi-platform';
  const rev = execFileSync('git',['-C',repo,'rev-parse','refs/heads/sakamichi-platform'],{encoding:'utf8'}).trim();
  const { maps } = await import('../src/data/seichi.ts');
  for (const file of new Set(Object.values(maps).flatMap(m=>m.files))) {
    const path = 'public/seichi/' + file;
    const raw = execFileSync('git',['-C',repo,'show',rev+':'+path],{maxBuffer:25*1024*1024});
    const geo = JSON.parse(raw);
    assert.ok(geo.type==='FeatureCollection' && geo.features?.length >= Math.max(1,(state[file]||0)*0.85),file);
    state[file] = geo.features.length;
    digest.update(raw);
    if (!raw.equals(await readFile(path))) {
      await writeFile(path + '.next',raw);
      await rename(path + '.next',path);
    }
  }
  state.mapsRevision = rev;
  const hash = digest.digest('hex');
  if (hash !== state.hash) {
    for (const task of ['build','check:seo']) {
      const output = execFileSync('npm',['run',task],{encoding:'utf8',timeout:600000,maxBuffer:16*1024*1024});
      console.log(output.trim().split('\n').at(-1));
    }
    state.revision = await publishPages();
    state.hash = hash;
    state.published = new Date().toISOString();
  }
  state.full = today;
  state.checked = new Date().toISOString();
  await writeFile(stateFile+'.next',JSON.stringify(state,null,2));
  await rename(stateFile+'.next',stateFile);
  console.log(state.checked, state.revision, state.hash.slice(0,12));
}

if (production || process.argv.includes('--preview')) await refreshDirectory();
else {
  if (process.argv.includes('--profiles')) await profiles();
  if (process.argv.includes('--singles')) await singles();
  if (process.argv.includes('--blogs')) await blogs(process.argv.includes('--incremental'));
}
