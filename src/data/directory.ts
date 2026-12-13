import profiles from './profiles.json';
import singles from './singles.json';

export const groups = [
  { key: 'nogizaka', name: '乃木坂46', accent: '#81459e' },
  { key: 'sakurazaka', name: '櫻坂46', accent: '#c34273' },
  { key: 'hinatazaka', name: '日向坂46', accent: '#137c9e' },
];
export const team = (group: string) => groups.find(g => g.key === group)!;
export type Member = typeof profiles[number];
export type Single = typeof singles[number];
type Row = Single['rows'][number];
export const members = profiles.toSorted((a,b) => a.generation - b.generation || a.kana.localeCompare(b.kana,'ja'));
export const memberUrl = (m: Member) => '/member/' + m.slug + '/';
export const singleUrl = (s: Single) => '/miguri/history/' + s.group + '/' + s.number + '/';
export const count = (row: Row) => row.counts.at(-1) ?? 0;
export const fullAt = (s: Single, row: Row) => s.rounds[row.counts.findIndex(n => n === row.total && n > 0)];
export const summary = (s: Single) => ({
  sold: s.rows.reduce((sum,r) => sum + count(r), 0),
  total: s.rows.reduce((sum,r) => sum + r.total, 0),
  full: s.rows.filter(r => fullAt(s,r)).length,
});
export { singles };
