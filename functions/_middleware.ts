// Only the public hosts read the released data. A preview cannot change production.
const production = new Set(['46log.com', 'sakamichi-platform-test.pages.dev']);
const preview = 'preview-member-history-20261.sakamichi-platform-test.pages.dev';
const origin = 'https://raw.githubusercontent.com/Yoru0908/sakamichi-platform/refs/heads/';
const templates: [RegExp,string][] = [
  [/^\/member\/$/, '/member/'],
  [/^\/member\/[a-z-]+\/$/, '/member/yamakawa-ui/'],
  [/^\/miguri\/history\/singles\/$/, '/miguri/history/singles/'],
  [/^\/miguri\/history\/[a-z]+\/\d+[a-z]+\/$/, '/miguri/history/sakurazaka/16th/'],
  [/^\/seichi\/$/, '/seichi/'],
];

type Place = { name:string; path:string; key:string; title:string; description:string };
type Snapshot = { path:string; title:string; description:string; main?:string; places?:Place[] };
export const onRequest: PagesFunction = async ({request, env, data, next}) => {
  const url = new URL(request.url);
  const path = url.pathname;
  const live = production.has(url.hostname);
  const indexable = url.hostname === '46log.com';
  if ((!live && url.hostname !== preview) || !['GET','HEAD'].includes(request.method)) return next();
  const source = origin + (live ? 'data/46log-public-pages' : 'preview/46log-public-pages');
  if (path.startsWith('/blog/')) {
    data.publicDirectory = source;
    return next();
  }
  const sourceHeader = live ? 'X-46log-Source' : 'X-46log-Preview';
  const xml = path === '/sitemap.xml';
  const spotMap = path.match(/^\/seichi\/spot\/([a-z0-9-]+)-[a-f0-9]{16}\/$/)?.[1];
  const map = spotMap || path.match(/^\/seichi\/([a-z0-9-]+)\/$/)?.[1];
  const template = map ? '/seichi/' + map + '/' : templates.find(([pattern])=>pattern.test(path))?.[1];
  if (!template && !xml) return next();
  try {
    const upstream = await fetch(source + (xml ? path : (map ? template! : path).slice(0,-1) + '.json'), {
      signal: AbortSignal.timeout(5000), cf:{cacheEverything:true,cacheTtl:300},
    });
    if (!upstream.ok) throw Error('No preview data');
    const headers = new Headers({
      'Cache-Control':'public, max-age=60, s-maxage=300',
      [sourceHeader]:'homeserver',
    });
    if (!indexable) headers.set('X-Robots-Tag','noindex');
    if (xml) {
      const content = await upstream.text();
      if (!content.startsWith('<?xml') || !content.includes('</urlset>')) throw Error('Invalid sitemap');
      headers.set('Content-Type','application/xml; charset=utf-8');
      return new Response(request.method==='HEAD' ? null : content,{headers});
    }
    const s = await upstream.json() as Snapshot;
    if (s.path !== (map ? template : path) || !s.title || !s.description) throw Error('Invalid metadata');
    const place = spotMap ? s.places?.find(p=>p.path===path) : undefined;
    if (map) {
      if (!Array.isArray(s.places) || s.places.some(p => !p.path.startsWith('/seichi/spot/' + map + '-')
        || !/^\/seichi\/spot\/[a-z0-9-]+-[a-f0-9]{16}\/$/.test(p.path) || !p.name || !p.key)) throw Error('Invalid map');
      if (spotMap && !place) throw Error('Unknown place');
      if (place) {
        s.title = place.title;
        s.description = place.description;
      }
    } else if (!s.main ||
      /<(script|iframe|object|embed|base|form|style|meta|link)\b|\son[a-z]+=|(?:href|src)=["']\s*javascript:/i.test(s.main)) throw Error('Invalid fragment');
    const shell = await env.ASSETS.fetch(new URL(template!,url).href);
    if (!shell.ok) throw Error('Missing shell');
    shell.headers.forEach((v,k)=>{
      if (!headers.has(k) && !['etag','last-modified','content-length','content-encoding'].includes(k)) headers.set(k,v);
    });
    if (request.method==='HEAD') return new Response(null,{headers});
    const canonical = 'https://46log.com' + path;
    const schema = JSON.stringify({'@context':'https://schema.org','@type':'WebPage',url:canonical,
      name:s.title,description:s.description,isPartOf:{'@id':'https://46log.com/#website'}}).replace(/</g,'\\u003c');
    const rewrite = new HTMLRewriter()
      .on('title',{element:e=>{e.setInnerContent(s.title);}})
      .on('link[rel=canonical]',{element:e=>{e.setAttribute('href',canonical);}})
      .on('script[type="application/ld+json"]',{element:e=>{e.setInnerContent(schema,{html:true});}});
    if (map) {
      // Preserve the deployed island. Only the approved links and initial selection change.
      rewrite.on('[data-seichi-map]', {element(e) {
        e.setAttribute('data-place-links', JSON.stringify(s.places!.map(p=>[p.name,p.path])));
        if (place) {
          e.setAttribute('data-spot-key',place.key);
          e.setAttribute('data-spot-name',place.name);
        }
      }});
      if (place) rewrite.on('[data-map-heading]', {element:e=>{e.setInnerContent(place.name);}});
    } else {
      rewrite.on('main#main-content',{element:e=>{e.setInnerContent(s.main!,{html:true});}});
    }
    for (const [key,value] of Object.entries({description:s.description,'og:description':s.description,
      'twitter:description':s.description,'og:url':canonical,'og:title':s.title,'twitter:title':s.title})) {
      rewrite.on(`meta[${key.startsWith('og:')?'property':'name'}="${key}"]`,{element:e=>{e.setAttribute('content',value);}});
    }
    return rewrite.transform(new Response(shell.body,{headers}));
  } catch {
    const fallback = await next();
    const response = new Response(fallback.body,fallback);
    response.headers.set(sourceHeader,'snapshot');
    if (!indexable) response.headers.set('X-Robots-Tag','noindex');
    return response;
  }
};
