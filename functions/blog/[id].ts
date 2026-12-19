import { API_BASE, blogMeta, blogPath, isBlogId } from '../../src/components/blog/blog-config';

import snapshot from '../../src/data/blog-index.json';

type Entry = typeof snapshot[number];
type Blog = Parameters<typeof blogMeta>[0];
let cache: { source:string; expires:number; byId: Map<string,Entry> } | undefined;

async function article(id:string, source?:string): Promise<{blog:Blog; from:string} | null> {
  // Use the public list for metadata even when the article service is unavailable.
  // A successful refresh replaces the whole list so withdrawn entries disappear.
  let entry: Entry | undefined;
  let from = 'snapshot';
  if (source) {
    try {
      if (cache?.source !== source || cache.expires <= Date.now()) {
        const result = await fetch(source + '/blog-index.json', {
          signal:AbortSignal.timeout(2500), cf:{cacheEverything:true,cacheTtl:300},
        });
        if (!result.ok) throw Error('Index unavailable');
        const list = await result.json() as Entry[];
        if (!Array.isArray(list) || !list.length) throw Error('Invalid index');
        cache = {source, expires:Date.now()+300000, byId:new Map(list.map(b=>[b.id,b]))};
      }
      entry = cache.byId.get(id);
      from = 'homeserver';
    } catch {
      entry = snapshot.find(b=>b.id===id);
    }
  } else {
    entry = snapshot.find(b=>b.id===id);
  }
  if (entry) return {blog:{id,title:entry.title,member:entry.member,publish_date:entry.date},from};
  // New posts remain readable in the interval before the next directory sync.
  const result = await fetch(API_BASE + '/api/blogs/' + id, {signal:AbortSignal.timeout(6000)});
  if (result.status === 404) return null;
  if (!result.ok) throw Error('Upstream');
  const { blog } = await result.json() as {blog:Blog};
  return blog?.id === id ? {blog,from:'api'} : null;
}

// Reuse the static blog shell, its reader and its geo gate. Never inject the article
// body or forward visitor credentials to the upstream metadata request.
export const onRequest: PagesFunction = async ({ request, params, env, data:context }) => {
  const id = String(params.id);
  const url = new URL(request.url);
  if (!['GET','HEAD'].includes(request.method)) return new Response(null, {status:405});
  const missing = () => new Response('Blog not found', {status:404, headers:{'X-Robots-Tag':'noindex'}});
  if (!isBlogId(id)) return missing();
  if (url.pathname !== blogPath(id)) {
    url.pathname = blogPath(id);
    return Response.redirect(url.toString(), 308);
  }
  try {
    const item = await article(id, context.publicDirectory as string | undefined);
    if (!item) return missing();
    const { blog, from } = item;
    const meta = blogMeta(blog);
    const shell = await env.ASSETS.fetch(new URL('/blog/',url).href);
    if (!shell.ok) throw Error('Missing blog layout');
    const headers = new Headers(shell.headers);
    for (const k of ['etag','last-modified','content-length','content-encoding']) headers.delete(k);
    headers.set('X-46log-Source',from);
    headers.set('Cache-Control','public, max-age=60, s-maxage=300');
    if (url.hostname.endsWith('.pages.dev')) headers.set('X-Robots-Tag','noindex');
    const data = JSON.stringify({
      '@context':'https://schema.org','@type':'BlogPosting',url:meta.url,
      headline:meta.heading,description:meta.description,
      ...(blog.member && {author:{'@type':'Person',name:blog.member}}),
      ...(/^\d{4}\.\d{2}\.\d{2}$/.test(meta.date) && {datePublished:meta.date.replaceAll('.','-')}),
      publisher:{'@type':'Organization',name:'46log'},
    }).replace(/</g,'\\u003c');
    const rewrite = new HTMLRewriter()
      .on('title',{element:e=>{e.setInnerContent(meta.title);}})
      .on('link[rel=canonical]',{element:e=>{e.setAttribute('href',meta.url);}})
      .on('script[type="application/ld+json"]',{element:e=>{e.setInnerContent(data,{html:true});}})
      .on('[data-blog-heading]',{element:e=>{e.setInnerContent(meta.heading);}})
    for (const [field,value] of Object.entries({
      description:meta.description,'og:description':meta.description,'twitter:description':meta.description,
      'og:title':meta.title,'twitter:title':meta.title,'og:url':meta.url,'og:type':'article',
    })) {
      const key = field.startsWith('og:') ? 'property' : 'name';
      rewrite.on(`meta[${key}="${field}"]`, {element:e=>{e.setAttribute('content',value);}});
    }
    if (request.method === 'HEAD') return new Response(null,{headers});
    return rewrite.transform(new Response(shell.body,{headers}));
  } catch {
    return new Response('暂时无法获取博客，请稍后重试。',{status:503,headers:{'Retry-After':'60','Cache-Control':'no-store'}});
  }
};
