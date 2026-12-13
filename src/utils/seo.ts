import { members, singles, memberUrl, singleUrl } from '@/data/directory';
import { maps, catalogues } from '@/data/seichi';

// New routes stay out of search until their public content has been reviewed.
export const publicPages = new Set([
  '/member/', '/miguri/history/singles/', ...members.map(memberUrl), ...singles.map(singleUrl),
  '/', '/about/', '/contact/', '/links/', '/privacy/', '/terms/',
  '/blog/', '/schedule/', '/events/', '/radio/', '/birthday-cards/', '/photocard/',
  '/miguri/', '/miguri/history/', '/miguri/queue/', '/miguri-support/', '/repo/',
  '/tools/', '/tools/msg-generator/', '/tools/subtitle-merge/', '/seichi/',
  ...catalogues.flatMap(c => c.spots.map(p => p.href)),
  ...Object.keys(maps).flatMap(slug => [`/seichi/${slug}/`, `/seichi/guide/${slug}/`]),
]);
