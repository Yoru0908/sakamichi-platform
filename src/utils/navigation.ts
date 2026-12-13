import type { TranslationKey } from '@/i18n/zh';

export interface NavItem {
  labelKey: TranslationKey;
  href: string;
  icon?: string;
  children?: NavItem[];
  badge?: 'new' | 'soon';
  external?: boolean;
}

export interface NavGroup {
  groupKey: TranslationKey;
  items: NavItem[];
}

const TICKET_FORM_TOOL_HREF = 'https://chromewebstore.google.com/detail/%E5%9D%82%E9%81%93%E3%83%81%E3%82%B1%E3%83%83%E3%83%88%E4%B8%80%E9%94%AE%E5%A1%AB%E5%86%99/ghhhepiljinhplblcgalalafpagddhmp?authuser=0&hl=ja';
// Open-source subtitle pipeline (2026-10-22: replaces the SRT fixer / FAD tools).
export const MAIJEV_TOOL_HREF = 'https://github.com/Yoru0908/maijev';

export function isNavItemActive(item: NavItem, path: string): boolean {
  return (item.href === '/' ? path === '/' : path === item.href || path.startsWith(item.href + '/'))
    || !!item.children?.some((child) => isNavItemActive(child, path));
}

/** Desktop top-level navigation items (Phase 1: flat + 1 dropdown) */
export const NAV_ITEMS: NavItem[] = [
  { labelKey: 'nav.home', href: '/', icon: 'Home' },
  { labelKey: 'nav.blog', href: '/blog', icon: 'Pen' },
  { labelKey: 'nav.radio', href: '/radio', icon: 'Radio' },
  { labelKey: 'nav.photocard', href: '/photocard', icon: 'Image' },
  { labelKey: 'nav.schedule', href: '/schedule', icon: 'CalendarDays' },
  {
    labelKey: 'nav.event_records', href: '/events', icon: 'Ticket',
    children: [
      { labelKey: 'nav.events', href: '/events', icon: 'Ticket' },
      { labelKey: 'nav.event_history', href: '/events/history', icon: 'BookOpen' },
      { labelKey: 'nav.ledger', href: '/events/ledger', icon: 'Archive' },
    ],
  },
  {
    labelKey: 'nav.miguri', href: '/miguri', icon: 'Calendar',
    children: [
      { labelKey: 'nav.miguri.manage', href: '/miguri', icon: 'Calendar' },
      { labelKey: 'nav.miguri.history', href: '/miguri/history', icon: 'Archive' },
      { labelKey: 'nav.miguri.queue', href: '/miguri/queue', icon: 'Activity' },
    ],
  },
  { labelKey: 'nav.repo', href: '/repo', icon: 'Mic' },
  { labelKey: 'nav.seichi', href: '/seichi', icon: 'MapPin' },
  {
    labelKey: 'nav.tools',
    href: '/tools',
    icon: 'Wrench',
    children: [
      { labelKey: 'nav.tools.msg_generator', href: '/tools/msg-generator', icon: 'MessageSquare' },
      { labelKey: 'nav.instagram', href: '/instagram', icon: 'Camera' },
      { labelKey: 'nav.tools.subtitle_merge', href: '/tools/subtitle-merge', icon: 'FileText' },
      { labelKey: 'nav.tools.maijev', href: MAIJEV_TOOL_HREF, icon: 'Captions', external: true },
      { labelKey: 'nav.tools.ticket_form', href: TICKET_FORM_TOOL_HREF, icon: 'Ticket', external: true },
    ],
  },
];

/** Mobile drawer — grouped sections */
export const MOBILE_NAV_GROUPS: NavGroup[] = [
  {
    groupKey: 'nav.group.content',
    items: [
      { labelKey: 'nav.blog', href: '/blog', icon: 'Pen' },
      { labelKey: 'nav.radio', href: '/radio', icon: 'Radio' },
      { labelKey: 'nav.schedule', href: '/schedule', icon: 'CalendarDays' },
    ],
  },
  {
    groupKey: 'nav.event_records',
    items: [
      { labelKey: 'nav.events', href: '/events', icon: 'Ticket' },
      { labelKey: 'nav.event_history', href: '/events/history', icon: 'BookOpen' },
      { labelKey: 'nav.ledger', href: '/events/ledger', icon: 'Archive' },
    ],
  },
  {
    groupKey: 'nav.group.community',
    items: [
      { labelKey: 'nav.photocard', href: '/photocard', icon: 'Image' },
      { labelKey: 'nav.miguri', href: '/miguri', icon: 'Calendar' },
      { labelKey: 'nav.miguri.history', href: '/miguri/history', icon: 'Archive' },
      { labelKey: 'nav.miguri.queue', href: '/miguri/queue', icon: 'Activity' },
      { labelKey: 'nav.repo', href: '/repo', icon: 'Mic' },
      { labelKey: 'nav.seichi', href: '/seichi', icon: 'MapPin' },
      { labelKey: 'nav.gallery', href: '/gallery', icon: 'ImagePlus' },
    ],
  },
  {
    groupKey: 'nav.group.tools',
    items: [
      { labelKey: 'nav.tools.msg_generator', href: '/tools/msg-generator', icon: 'MessageSquare' },
      { labelKey: 'nav.instagram', href: '/instagram', icon: 'Camera' },
      { labelKey: 'nav.tools.subtitle_merge', href: '/tools/subtitle-merge', icon: 'FileText' },
      { labelKey: 'nav.tools.maijev', href: MAIJEV_TOOL_HREF, icon: 'Captions', external: true },
      { labelKey: 'nav.tools.ticket_form', href: TICKET_FORM_TOOL_HREF, icon: 'Ticket', external: true },
    ],
  },
];

/** Footer link columns */
export const FOOTER_CONTENT_LINKS: NavItem[] = [
  { labelKey: 'nav.blog', href: '/blog' },
  { labelKey: 'nav.radio', href: '/radio' },
  { labelKey: 'nav.schedule', href: '/schedule' },
  { labelKey: 'nav.events', href: '/events' },
];

export const FOOTER_COMMUNITY_LINKS: NavItem[] = [
  { labelKey: 'nav.miguri.history', href: '/miguri/history' },
  { labelKey: 'nav.miguri.queue', href: '/miguri/queue' },
  { labelKey: 'nav.photocard', href: '/photocard' },
  { labelKey: 'nav.gallery', href: '/gallery' },
];

export const FOOTER_TOOL_LINKS: NavItem[] = [
  { labelKey: 'nav.tools.msg_generator', href: '/tools/msg-generator' },
  { labelKey: 'nav.instagram', href: '/instagram' },
  { labelKey: 'nav.tools.ticket_form', href: TICKET_FORM_TOOL_HREF, external: true },
];

export const FOOTER_HELP_LINKS: NavItem[] = [
  { labelKey: 'footer.about', href: '/about' },
  { labelKey: 'footer.privacy', href: '/privacy' },
  { labelKey: 'footer.terms', href: '/terms' },
  { labelKey: 'footer.contact', href: '/contact' },
  { labelKey: 'footer.links', href: '/links' },
];

// Keep navigation keys stable for active states and full reloads. Only format the rendered link.
export function pageHref(href: string): string {
  return /^\/[\w-]+(?:\/[\w-]+)*$/.test(href) ? href + '/' : href;
}
