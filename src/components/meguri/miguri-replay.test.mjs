// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMiguriReplay, replayPages, topMemberStreak } from './miguri-replay.ts';

const TODAY = '2026-11-30';
const row = (id, member, date, applied, won, extra = {}) => ({
  id, member, date, slot: 1, tickets: won || applied, status: won ? 'won' : 'lost', source: 'fortunemusic', category: '個別ミーグリ',
  group: 'sakurazaka', eventSlug: 'e14', eventTitle: '14th 個別', appliedTickets: applied, wonTickets: won, paidTickets: won, ...extra,
});
const real = (id, member, date, venue, applied, won, extra = {}) => row(id, member, date, applied, won, { source: 'fortunemeets', category: 'リアミ', venue, eventSlug: 'r1', eventTitle: '13th リアミ', ...extra });
const sign = (id, member, date, extra = {}) => row(id, member, date, 0, 0, { category: 'サイン会', signLots: 1, status: 'won', tickets: 1, eventSlug: 's1', eventTitle: 'サイン会', ...extra });

const entries = [
  row('a', '山川宇衣', '2026-03-02', 10, 4, { slot: 5 }),
  row('b', '山川宇衣', '2026-04-05', 10, 6, { slot: 5, lapsedTickets: 6 }), // 失効 as a whole: a 当選, never attended
  row('c', '村井優', '2026-04-05', 20, 2, { slot: 1 }),
  real('d', '山下瞳月', '2026-05-09', '京都パルスプラザ', 4, 2, { slot: 4 }),
  real('e', '山下瞳月', '2026-06-20', '幕張メッセ', 4, 3, { slot: 5 }),
  sign('s', '谷口愛季', '2026-07-01'),
  row('f', '山川宇衣', '2026-12-20', 5, 5, { slot: 5 }), // still ahead
  row('old', '村井優', '2025-11-02', 5, 5),
];
const LIVES = [{ id: 'l1', date: '2026-04-01', title: 'ツアー2026 東京' }, { id: 'l2', date: '2026-05-01', title: 'ツアー2026 東京' }, { id: 'l3', date: '2026-06-01', title: 'ミーグリ' }];
const r = buildMiguriReplay({ entries, year: 2026, lives: LIVES, today: TODAY });

test('当選 and 応募 cover the year; 会った and minutes skip 失効 and the future', () => {
  assert.equal(r.won, 4 + 6 + 2 + 2 + 3 + 5);
  assert.equal(r.applied, 10 + 10 + 20 + 4 + 4 + 5);
  assert.deepEqual(r.online, [{ name: '山川宇衣', value: 4 }, { name: '村井優', value: 2 }]);
  assert.deepEqual(r.real, [{ name: '山下瞳月', value: 5 }]);
  assert.equal(r.days, 4); // 03-02, 04-05, 05-09, 06-20
  // 山川 4×9s, 村井 2×9s, 山下 2×8s (Kyoto) + 3×6s, 谷口 one signing = 2 min
  assert.deepEqual(r.talk.map((x) => x.name), ['谷口愛季', '山川宇衣', '山下瞳月', '村井優']);
  assert.equal(r.totalMinutes, Math.round((36 + 18 + 16 + 18) / 60 + 2));
});

test('sign, firsts, lives, venues, events', () => {
  assert.deepEqual(r.signed, ['谷口愛季']);
  assert.equal(r.signEvents, 1);
  assert.deepEqual(r.firsts, ['山下瞳月', '山川宇衣', '谷口愛季']); // 村井優 already won in 2025; a signing counts as meeting
  assert.equal(r.lives, 2); // the ミーグリ record is not a live
  assert.deepEqual(r.topLive, { title: 'ツアー2026 東京', count: 2 });
  assert.deepEqual(r.venues.map((v) => v.name), ['幕張メッセ', '京都パルスプラザ']); // same days, more tickets first
  assert.deepEqual(r.topEvent, { title: '14th 個別', days: 2, tickets: 6 });
});

test('slots, type, crush, months', () => {
  assert.deepEqual(r.slots, [{ name: '1', value: 2 }, { name: '4', value: 2 }, { name: '5', value: 7 }]);
  assert.equal(r.type.time, 'night');
  assert.equal(r.type.topSlot, 5);
  assert.equal(r.crush.name, '村井優'); // 2 of 20
  assert.equal(r.crush.rescued, null);
  assert.equal(r.months[3].top, '村井優'); // 山川宇衣's April tickets lapsed
  assert.equal(r.months[11].won, 0); // December is still ahead
});

test('pages with nothing to show are left out', () => {
  const pages = replayPages(r);
  assert.ok(pages.includes('first') && pages.includes('sign') && pages.includes('real'));
  const bare = buildMiguriReplay({ entries: [row('x', '村井優', '2026-02-01', 3, 1)], year: 2026, lives: null, today: TODAY });
  assert.deepEqual(replayPages(bare), ['intro', 'numbers', 'events', 'online', 'talk', 'months', 'outro']);
  assert.equal(bare.lives, null);
});

test('streak: 「N月からずっと」 only for a run of 3 or more', () => {
  const months = (tops) => ({ topMember: 'A', months: Array.from({ length: 12 }, (_, i) => ({ won: tops[i] ? 1 : 0, top: tops[i] ?? null })) });
  assert.deepEqual(topMemberStreak(months(['B', 'A', 'A', 'A'])), { from: 2, months: 3 });
  assert.deepEqual(topMemberStreak(months(['A', 'B', 'A', 'A'])), { from: null, months: 3 });
});

test('copy: zh and ja have the same keys, ja keeps Japanese forms, en shows the Japanese deck', async () => {
  const { replayMessages } = await import('../../i18n/miguri-replay.ts');
  const { zh, ja, en } = replayMessages;
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(ja).sort());
  assert.equal(en, ja);
  for (const [key, value] of Object.entries(ja)) assert.doesNotMatch(value, /[张签选应员类录图击额单这们为发设计总览时户载销组价划没给从启开关闭显检历轮团该择并转换导续剩态]/, key);
  for (const key of Object.keys(ja)) {
    const params = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    assert.deepEqual(params(zh[key]), params(ja[key]), key);
  }
});

test('the first meeting excludes entirely lapsed tickets, planned rows and non-meet purchases', () => {
  const entries = [
    row('old', 'A', '2025-02-14', 5, 1, { lapsedTickets: 1 }),
    row('other', 'A', '2025-04-14', 5, 1, { category: 'その他' }),
    row('new', 'A', '2026-04-14', 2, 1),
    row('next', 'B', '2026-12-31', 4, 4),
  ];
  const r = buildMiguriReplay({ entries, year: 2026, today: TODAY, lives: null });
  assert.deepEqual(r.firsts, ['A']);
  assert.equal(r.totalSeconds, 9);
  assert.equal(r.firstDay, '2026-04-14');
  assert.equal(r.lastDay, r.firstDay);
  assert.equal(r.won, 5);
  assert.equal(r.days, 1);
});

test('same signing, member and day adds two minutes only once, including per-member totals', () => {
  const r = buildMiguriReplay({ entries: [sign('a', 'A', TODAY), sign('b', 'A', TODAY), sign('c', 'B', TODAY, { status: 'planned' })], year: 2026, today: TODAY, lives: null });
  assert.deepEqual(r.talkSeconds, [{ name: 'A', value: 120 }]);
  assert.equal(r.totalSeconds, 120);
  assert.equal(r.rate, null);
  assert.deepEqual(replayPages(r), ['intro', 'numbers', 'talk', 'sign', 'outro']);
});

test('early slots remain morning even for people who only entered the first two slots', () => {
  const r = buildMiguriReplay({ entries: [row('a', 'A', TODAY, 3, 1), row('b', 'A', TODAY, 6, 6, { slot: 2 })], year: 2026, today: TODAY, lives: [] });
  assert.equal(r.type.time, 'morning');
  assert.equal(r.type.topSlot, 2);
});

import { ease, stagger, videoTimeline } from './miguri-replay-share.ts';

test('video animation: every block is fully in at k = 1, so the last frame equals the share image', () => {
  for (let i = 0; i < 40; i++) assert.equal(stagger(1, i), 1);
  assert.equal(stagger(0, 0), 0);
  assert.ok(stagger(0.2, 0) > stagger(0.2, 3), 'later blocks enter later');
  assert.equal(ease(-1), 0);
  assert.equal(ease(2), 1);
});

test('video timeline: pages in order, a still hold at the end of each, crossfade from the previous page', () => {
  const durs = [2, 3, 4];
  assert.deepEqual(videoTimeline(durs, 0), { index: 0, k: 0, prev: 0 });
  const a = videoTimeline(durs, 2.1);
  assert.equal(a.index, 1);
  assert.ok(a.prev > 0 && a.prev < 1);
  assert.equal(videoTimeline(durs, 2 + 3 * 0.85).k, 1, 'last 20% of a page holds still');
  assert.equal(videoTimeline(durs, 3).prev, 0);
  const end = videoTimeline(durs, 99);
  assert.equal(end.index, 2);
  assert.equal(end.k, 1);
});

test('member cards count distinct online dates, respect held dates and slots and follow TOP 5 order', () => {
  const rows = [...entries, row('g', '山川宇衣', '2026-03-02', 2, 1, {slot: 3}),
    row('h', '山川宇衣', '2026-11-11', 1, 1), row('i', '山川宇衣', '2026-03-09', 2, 1),
    real('k', '山川宇衣', '2026-11-15', '京都', 1, 1),
    ...['あ', 'い', 'う', 'え', 'お'].map(name => row(name, name, '2026-04-01', 1, 1))];
  const replay = buildMiguriReplay({entries: rows.reverse(), year: 2026, today: TODAY, lives: null});
  assert.deepEqual(replay.onlineCards[0], {
    name: '山川宇衣', value: 7, days: 3, first: '2026-03-02', last: '2026-11-11', months: [3, 11],
  });
  assert.deepEqual(replay.onlineCards.map(({ name, value }) => ({ name, value })), replay.online.slice(0, 5));
  assert.deepEqual(buildMiguriReplay({entries: [entries[3]], year: 2026, today: TODAY, lives: null}).onlineCards, []);
});

test('signing count uses event and date, independently of members and duplicates', () => {
  const session = entries => buildMiguriReplay({ entries, year: 2026, lives: null, today: TODAY });
  const same = [sign('1', 'A', TODAY), sign('2', 'B', TODAY), sign('3', 'A', TODAY)];
  assert.equal(session(same).signEvents, 1);
  assert.equal(session(same).signed.length, 2);
  assert.equal(session([...same, sign('4', 'A', '2026-02-02'), sign('5', 'A', TODAY, { eventSlug: 'other' })]).signEvents, 3);
});
