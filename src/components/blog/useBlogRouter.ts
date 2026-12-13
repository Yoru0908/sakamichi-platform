/** Hash-based router hook for blog SPA */

import { blogPath, isBlogId } from './blog-config';
import { useState, useEffect, useCallback } from 'react';

export type BlogView = 'grid' | 'member' | 'detail' | 'stats' | 'interactions';

export interface BlogRoute {
  view: BlogView;
  group: string;       // 'all' | 'nogizaka' | 'sakurazaka' | 'hinatazaka'
  member?: string;      // member name (for member view)
  blogId?: string;      // blog id (for detail view)
  memberFilter?: string; // member filter from ?member= param
}

function parseHash(hash: string): BlogRoute {
  if (!hash || hash === '#' || hash === '') {
    return { view: 'grid', group: 'all' };
  }

  // Remove leading #
  const raw = hash.startsWith('#') ? hash.substring(1) : hash;

  // Parse query params
  let path = raw;
  let params: Record<string, string> = {};
  const qIdx = raw.indexOf('?');
  if (qIdx !== -1) {
    path = raw.substring(0, qIdx);
    const qs = raw.substring(qIdx + 1);
    for (const pair of qs.split('&')) {
      const [k, v] = pair.split('=');
      if (k && v) params[k] = decodeURIComponent(v);
    }
  }

  // #blog/{id}
  if (path.startsWith('blog/')) {
    return { view: 'detail', group: 'all', blogId: path.substring(5) };
  }

  // #{group}/member/{name}
  if (path.includes('/member/')) {
    const parts = path.split('/');
    const group = parts[0];
    const member = decodeURIComponent(parts[2] || '');
    return { view: 'member', group, member };
  }

  // #{group} or 'all'
  const group = path || 'all';
  return { view: 'grid', group, memberFilter: params.member };
}

function currentRoute(): BlogRoute {
  const { pathname, hash } = window.location;
  const id = pathname.match(/^\/blog\/([^/]+)\/?$/)?.[1];
  if (id && isBlogId(id) && !hash.startsWith('#blog/')) {
    return { view:'detail', group:'all', blogId:id };
  }
  return parseHash(hash);
}

export function useBlogRouter() {
  const [route, setRoute] = useState<BlogRoute>(currentRoute);

  useEffect(() => {
    const handler = () => {
      const next = currentRoute();
      if (next.blogId && isBlogId(next.blogId) && location.hash.startsWith('#blog/')) {
        history.replaceState(history.state, '', blogPath(next.blogId) + location.search);
      }
      setRoute(next);
    };
    if (location.hash.startsWith('#blog/')) handler();
    window.addEventListener('hashchange', handler);
    window.addEventListener('popstate', handler);
    return () => {
      window.removeEventListener('hashchange', handler);
      window.removeEventListener('popstate', handler);
    };
  }, []);

  const navigate = useCallback((hash: string) => {
    const next = parseHash(hash);
    if (next.blogId && isBlogId(next.blogId)) {
      if (location.pathname !== blogPath(next.blogId)) {
        history.replaceState({...history.state, blogScroll: window.scrollY}, '', location.href);
        history.pushState({...history.state, blogScroll: 0, fromBlog: true}, '', blogPath(next.blogId) + location.search);
      }
      setRoute(next);
    } else if (location.pathname !== '/blog/' && location.pathname !== '/blog') {
      // A direct article visit needs the original list document and metadata.
      location.assign('/blog/' + location.search + hash);
    } else if (location.hash === hash) setRoute(next);
    else location.hash = hash;
  }, []);

  return { route, navigate };
}
