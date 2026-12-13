// Run after astro build. Test the emitted HTML as a crawler without JS would see it.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { load } from 'cheerio';

const origin = 'https://46log.com';
const read = path => readFileSync(new URL('../dist/' + path, import.meta.url), 'utf8');
assert.ok(read('robots.txt').includes('Sitemap: ' + origin + '/sitemap.xml'));
const xml = load(read('sitemap.xml'), { xml: true });
const urls = xml('urlset > url > loc').toArray().map(el => xml(el).text());
// Blog pages are rendered by the Pages route, not files in dist.
const blogIndex = JSON.parse(readFileSync(new URL('../src/data/blog-index.json',import.meta.url),'utf8'));
const dynamic = new Set(blogIndex.map(b => {
  assert.match(b.id,/^(?:sakurazaka|hinatazaka|nogizaka)-[a-zA-Z0-9_-]{1,80}$/);
  assert.deepEqual(Object.keys(b).sort(),['date','id','member','title']);
  return origin + '/blog/' + b.id + '/';
}));
assert.equal(dynamic.size, blogIndex.length);
const pages = new Set(urls.filter(url=>!dynamic.has(url)));
assert.ok(pages.has(origin + '/'));
assert.equal(pages.size + dynamic.size, urls.length, 'missing or repeated sitemap entry');
assert.equal(new Set(urls).size,urls.length);
for (const url of dynamic) assert.ok(urls.includes(url), url);

const titles = new Set();
const descriptions = new Set();
const links = new Map();
for (const url of pages) {
  const { pathname } = new URL(url);
  assert.equal(url, origin + pathname);
  assert.match(pathname, /\/$/);
  assert.doesNotMatch(pathname, /^\/(?:auth|user|dashboard|messages|instagram|video|gallery|prototypes|events\/(?:history|ranking)|miguri\/replay|repo\/create|photocard\/(?:create|work|user))\//);
  const $ = load(read(pathname.slice(1) + 'index.html'), { scriptingEnabled: false });
  $('template').remove(); // Astro serializes an extra copy of fallback slots in inert templates.
  const one = selector => {
    assert.equal($(selector).length, 1, url + ' ' + selector);
    return $(selector);
  };
  one('main');
  assert.ok(one('h1').text().trim(), url);
  assert.match(one('meta[name=robots]').attr('content'), /^index, follow, noimageindex/);
  assert.equal(one('link[rel=canonical]').attr('href'), url);
  assert.equal(one('meta[property="og:url"]').attr('content'), url);
  const title = one('title').text().trim();
  const description = one('meta[name=description]').attr('content')?.trim();
  assert.ok(title && !titles.has(title), url + ' missing or duplicate title');
  assert.ok(description && !descriptions.has(description), url + ' missing or duplicate description');
  titles.add(title);
  descriptions.add(description);
  const graph = JSON.parse(one('script[type="application/ld+json"]').text())['@graph'];
  const page = graph.find(item => item['@type'] === 'WebPage');
  assert.equal(page.url, url);
  assert.equal(page.name, title);
  assert.equal(page.description, description);
  assert.ok(!pathname.startsWith('/seichi/guide/'), 'obsolete guide ' + url);
  if (pathname === '/miguri/' || pathname === '/blog/') {
    const placeholder = one(pathname === '/miguri/' ? '[data-miguri-loading]' : 'main section[aria-busy]');
    assert.equal(placeholder.find('p, a, nav').length, 0, 'loading copy flashes on ' + url);
    assert.equal(placeholder.find('h1.sr-only').length, 1);
  }
  if (pathname.startsWith('/seichi/') && pathname !== '/seichi/') {
    const map = one('[data-seichi-map]');
    assert.ok(map.find('astro-island[component-url*="SeichiMap"]').length, url);
    assert.equal(map.find('[data-map-heading].sr-only').length, 1, url);
    if (pathname.startsWith('/seichi/spot/')) {
      assert.ok(pathname.startsWith('/seichi/spot/' + map.attr('data-seichi-map') + '-'), url);
      assert.ok(map.attr('data-spot-key') && title.includes(map.attr('data-spot-name')), url);
      assert.equal($('main noscript a[href^="http"]').length, 1, 'missing source ' + url);
    } else {
      // Ensure the original interactive list has all of the fallback directory's links.
      const links = new Set(JSON.parse(map.attr('data-place-links')).map(([, href]) => href));
      for (const a of $('main noscript a[href^="/seichi/spot/"]')) assert.ok(links.has(a.attribs.href), url);
    }
  }
  const targets = new Set();
  for (const el of $('a[href]')) {
    const link = new URL(el.attribs.href, url);
    const target = link.origin + link.pathname;
    assert.ok(!pages.has(target + '/'), url + ' links to redirect ' + target);
    if (target.startsWith(origin + '/blog/') && target!==origin+'/blog/' && url.includes('/member/')) assert.ok(dynamic.has(target),target);
    if (pages.has(target)) targets.add(target);
  }
  links.set(url, targets);
}

const reachable = new Set([origin + '/']);
for (const url of reachable) for (const target of links.get(url)) reachable.add(target);
assert.deepEqual([...pages].filter(url => !reachable.has(url)), [], 'unreachable from homepage');

const html = readdirSync(new URL('../dist/', import.meta.url), { recursive: true }).filter(f => f.endsWith('.html'));
for (const file of html) {
  if (pages.has(origin + '/' + file.replace(/index\.html$/, ''))) continue;
  const $ = load(read(file));
  assert.match($('meta[name=robots]').attr('content') || '', /\bnoindex\b/i, file);
}
console.log(`SEO checks passed: ${pages.size} reachable static URLs, ${dynamic.size} blog paths, ${html.length - pages.size} excluded HTML pages`);
