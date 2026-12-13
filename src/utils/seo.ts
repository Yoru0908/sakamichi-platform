import { maps } from '@/data/seichi';

// New routes stay out of search until their public content has been reviewed.
export const publicPages = new Set([
  '/', '/about/', '/contact/', '/links/', '/privacy/', '/terms/',
  '/blog/', '/schedule/', '/events/', '/radio/', '/birthday-cards/', '/photocard/',
  '/miguri/', '/miguri/history/', '/miguri/queue/', '/miguri-support/', '/repo/',
  '/tools/', '/tools/msg-generator/', '/tools/subtitle-merge/', '/seichi/',
  ...Object.keys(maps).flatMap(slug => [`/seichi/${slug}/`, `/seichi/guide/${slug}/`]),
]);
