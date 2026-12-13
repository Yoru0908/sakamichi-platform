import { API_BASE, blogMeta, blogPath, isBlogId } from '../../src/components/blog/blog-config';

// Reuse the static blog shell, its reader and its geo gate. Never inject the article
// body or forward visitor credentials to the upstream metadata request.
export const onRequest: PagesFunction = async ({ request, params, env }) => {
  const id = String(params.id);
  const url = new URL(request.url);
  if (!['GET','HEAD'].includes(request.method)) return new Response(null, {status:405});
  const missing = () => new Response('Blog not found', {status:404, headers:{'X-Robots-Tag':'noindex'}});
  if (!isBlogId(id)) return missing();
  if (url.pathname !== blogPath(id)) {
    url.pathname = blogPath(id);
    return Response.redirect(url, 308);
  }
  try {
    const result = await fetch(API_BASE + '/api/blogs/' + id, {signal:AbortSignal.timeout(9000)});
    if (result.status === 404) return missing();
    if (!result.ok) throw Error('Upstream');
    const { blog } = await result.json() as {blog: Parameters<typeof blogMeta>[0]};
    if (blog?.id !== id) return missing();
    const meta = blogMeta(blog);
    const shell = await env.ASSETS.fetch(new URL('/blog/',url).href);
    if (!shell.ok) throw Error('Missing blog layout');
    const headers = new Headers(shell.headers);
    for (const k of ['etag','last-modified','content-length','content-encoding']) headers.delete(k);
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
      .on('[data-blog-description]',{element:e=>{e.setInnerContent(meta.author + '　' + meta.date);}});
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
