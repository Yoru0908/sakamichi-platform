import test from 'node:test';
import assert from 'node:assert/strict';

import { resolveMiguriCdPriceYen } from './miguri-cd-prices.ts';
import {
  aggregateMiguriDashboard,
  buildPendingMeguriDraft,
  countPendingDraftRecords,
  groupEntriesByDateAndSlot,
  groupEntriesForCalendar,
  inferEventState,
  preferOfficialMusicEntries,
  prepareEntriesForCalendar,
  resolveFortuneMeetsSource,
  resolveMiguriEntryLostSpend,
  resolveMiguriEntrySpend,
  sortEventsForDisplay,
  summarizeEntries,
} from './meguri-helpers.ts';
import { buildMiguriWinRateTrend, entryLotteryCounts, miguriPointOf, miguriReleaseOf, miguriSectionOf, pivotWinRate } from './meguri-helpers.ts';

test('resolveFortuneMeetsSource keeps lottery analysis on the selected group and single', () => {
  assert.deepEqual(
    resolveFortuneMeetsSource('nogizaka', '乃木坂46 42ndシングル『是非に及ばず』発売記念'),
    { artist: 'nogizaka46', event: '42nd' },
  );
  assert.deepEqual(
    resolveFortuneMeetsSource('sakurazaka', '櫻坂46 １５th Single'),
    { artist: 'sakurazaka46', event: '15th' },
  );
  assert.deepEqual(
    resolveFortuneMeetsSource('hinatazaka', '日向坂46 16thシングル'),
    { artist: 'hinatazaka46', event: '16th' },
  );
  assert.equal(resolveFortuneMeetsSource('nogizaka', '乃木坂46 イベント'), null);
});

test('resolveMiguriCdPriceYen follows the reference release-price catalog', () => {
  assert.equal(
    resolveMiguriCdPriceYen(
      'sakurazaka',
      '櫻坂46 15th Single「Lonesome rabbit / What\'s “KAZOKU”?」発売記念',
    ),
    2000,
  );
  assert.equal(resolveMiguriCdPriceYen('nogizaka', '33rd「おひとりさま天国」'), 1900);
  assert.equal(resolveMiguriCdPriceYen('nogizaka', '5thアルバム「My respect」'), 22000);
  assert.equal(resolveMiguriCdPriceYen('hinatazaka', '価格未登録の映像作品'), 0);
});

test('inferEventState returns active when a window is currently open', () => {
  const now = new Date('2026-04-26T12:30:00');
  const state = inferEventState([
    {
      label: '第1次受付',
      start: '2026年4月26日（日）10:00',
      end: '2026年4月26日（日）14:00',
    },
  ], '2026-05-31', now);

  assert.equal(state, 'active');
});

test('inferEventState returns waiting when windows are closed but event dates remain', () => {
  const now = new Date('2026-04-26T03:00:00.000Z');
  const state = inferEventState([
    {
      label: '第1次受付',
      start: '2026年4月20日（月）10:00',
      end: '2026年4月21日（火）14:00',
    },
  ], '2026-05-31', now);

  assert.equal(state, 'waiting');
});

test('summarizeEntries counts tickets, slots, members, and dates', () => {
  const summary = summarizeEntries([
    { id: '1', member: '小坂菜緒', date: '2026-05-31', slot: 1, tickets: 3, status: 'paid' },
    { id: '2', member: '正源司陽子', date: '2026-05-31', slot: 1, tickets: 2, status: 'planned' },
    { id: '3', member: '小坂菜緒', date: '2026-06-07', slot: 2, tickets: 1, status: 'won' },
  ]);

  assert.deepEqual(summary, {
    totalTickets: 6,
    totalSlots: 3,
    uniqueMembers: 2,
    uniqueDates: 2,
  });
});

test('summarizeEntries counts repeated application rounds as one member slot', () => {
  const summary = summarizeEntries([
    { id: 'round-1', member: '山川宇衣', date: '2026-06-14', slot: 1, tickets: 5, status: 'won' },
    { id: 'round-2', member: '山川宇衣', date: '2026-06-14', slot: 1, tickets: 2, status: 'won' },
    { id: 'round-3', member: '山川宇衣', date: '2026-06-14', slot: 1, tickets: 3, status: 'won' },
  ]);

  assert.equal(summary.totalSlots, 1);
  assert.equal(summary.totalTickets, 10);
});

test('groupEntriesByDateAndSlot groups entries into nested date and slot buckets', () => {
  const grouped = groupEntriesByDateAndSlot([
    { id: '1', member: '小坂菜緒', date: '2026-05-31', slot: 2, tickets: 3, status: 'paid' },
    { id: '2', member: '正源司陽子', date: '2026-05-31', slot: 2, tickets: 2, status: 'planned' },
    { id: '3', member: '藤嶌果歩', date: '2026-06-07', slot: 1, tickets: 1, status: 'won' },
  ]);

  assert.equal(grouped['2026-05-31'][2].length, 2);
  assert.equal(grouped['2026-06-07'][1][0].member, '藤嶌果歩');
});

test('prepareEntriesForCalendar prefers official Music data and excludes losses', () => {
  const entries = [
    {
      id: 'manual-total', eventSlug: 'sakurazaka_202606', source: 'manual',
      member: '山川宇衣', date: '2026-06-14', slot: 6, tickets: 13,
      wonTickets: 0, status: 'won',
    },
    {
      id: 'round-1', eventSlug: 'sakurazaka_202606', source: 'fortunemusic',
      member: '山川宇衣', date: '2026-06-14', slot: 6, tickets: 3,
      wonTickets: 3, paidTickets: 3, status: 'won',
    },
    {
      id: 'round-2', eventSlug: 'sakurazaka_202606', source: 'fortunemusic',
      member: '山川宇衣', date: '2026-06-14', slot: 6, tickets: 3,
      wonTickets: 3, paidTickets: 3, status: 'won',
    },
    {
      id: 'round-3-lost', eventSlug: 'sakurazaka_202606', source: 'fortunemusic',
      member: '山川宇衣', date: '2026-06-14', slot: 6, tickets: 3,
      wonTickets: 0, paidTickets: 0, status: 'lost',
    },
    {
      id: 'round-3-a', eventSlug: 'sakurazaka_202606', source: 'fortunemusic',
      member: '山川宇衣', date: '2026-06-14', slot: 6, tickets: 1,
      wonTickets: 1, paidTickets: 1, status: 'won',
    },
    {
      id: 'round-3-b', eventSlug: 'sakurazaka_202606', source: 'fortunemusic',
      member: '山川宇衣', date: '2026-06-14', slot: 6, tickets: 2,
      wonTickets: 2, paidTickets: 2, status: 'won',
    },
    {
      id: 'round-3-c', eventSlug: 'sakurazaka_202606', source: 'fortunemusic',
      member: '山川宇衣', date: '2026-06-14', slot: 6, tickets: 3,
      wonTickets: 3, paidTickets: 3, status: 'won',
    },
    {
      id: 'round-3-d', eventSlug: 'sakurazaka_202606', source: 'fortunemusic',
      member: '山川宇衣', date: '2026-06-14', slot: 6, tickets: 1,
      wonTickets: 1, paidTickets: 1, status: 'won',
    },
  ];

  const reconciled = preferOfficialMusicEntries(entries);
  assert.equal(reconciled.some((entry) => entry.id === 'manual-total'), false);
  assert.equal(reconciled.some((entry) => entry.id === 'round-3-lost'), true);

  const calendarEntries = prepareEntriesForCalendar(entries);
  assert.equal(calendarEntries.some((entry) => entry.id === 'manual-total'), false);
  assert.equal(calendarEntries.some((entry) => entry.id === 'round-3-lost'), false);
  assert.equal(calendarEntries.reduce((sum, entry) => sum + entry.tickets, 0), 13);
});

test('prepareEntriesForCalendar keeps manual entries without official coverage', () => {
  const entries = prepareEntriesForCalendar([
    {
      id: 'manual-only', eventSlug: 'sakurazaka_202606', source: 'manual',
      member: '山川宇衣', date: '2026-06-27', slot: 2, tickets: 3,
      wonTickets: 0, status: 'won',
    },
  ]);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].tickets, 3);
});

test('groupEntriesForCalendar combines rounds by date, slot, and member', () => {
  const grouped = groupEntriesForCalendar([
    { id: 'round-1', member: '山川宇衣', date: '2026-06-14', slot: 1, tickets: 5, status: 'won' },
    { id: 'round-2', member: '山川宇衣', date: '2026-06-14', slot: 1, tickets: 2, status: 'won' },
    { id: 'round-3', member: '山川宇衣', date: '2026-06-14', slot: 1, tickets: 3, status: 'won' },
    { id: 'other', member: '小西夏菜実', date: '2026-06-14', slot: 1, tickets: 4, status: 'won' },
  ]);

  const groups = grouped['2026-06-14'][1];
  const yamakawa = groups.find((group) => group.member === '山川宇衣');
  assert.equal(groups.length, 2);
  assert.equal(yamakawa.tickets, 10);
  assert.equal(yamakawa.entries.length, 3);
});

test('aggregateMiguriDashboard builds next stop, category totals, and per-slot ticket counts', () => {
  const dashboard = aggregateMiguriDashboard([
    {
      id: '1',
      member: '山川宇衣',
      date: '2026-08-02',
      slot: 1,
      tickets: 10,
      status: 'won',
      category: 'リアミ',
      venue: '京都パルスプラザ',
    },
    {
      id: '2',
      member: '山川宇衣',
      date: '2026-08-02',
      slot: 2,
      tickets: 18,
      status: 'won',
      category: 'リアミ',
      venue: '京都パルスプラザ',
    },
    {
      id: '3',
      member: '山川宇衣',
      date: '2026-08-02',
      slot: 0,
      tickets: 3,
      status: 'won',
      category: 'サイン会',
      venue: '京都パルスプラザ',
    },
    {
      id: '4',
      member: '山川宇衣',
      date: '2026-09-12',
      slot: 4,
      tickets: 6,
      status: 'paid',
      category: '個別ミーグリ',
      venue: null,
    },
    {
      id: '5',
      member: '山川宇衣',
      date: '2026-09-12',
      slot: 5,
      tickets: 20,
      status: 'lost',
      source: 'fortunemusic',
      category: '個別ミーグリ',
      venue: null,
    },
  ], '2026-07-29');

  assert.equal(dashboard.totalTickets, 37);
  assert.equal(dashboard.upcomingDates, 2);
  assert.equal(dashboard.nextStops[0].date, '2026-08-02');
  assert.deepEqual(dashboard.nextStops[0].venues, ['京都パルスプラザ']);
  assert.equal(dashboard.nextStops[0].rows[0].tickets, 28);
  assert.deepEqual(dashboard.nextStops[0].rows[0].slots, [
    { slot: 1, tickets: 10 },
    { slot: 2, tickets: 18 },
  ]);
  assert.deepEqual(dashboard.nextStops[0].rows[1].slots, [
    { slot: 0, tickets: 3 },
  ]);
  assert.deepEqual(
    dashboard.categoryBreakdown.map(({ label, tickets }) => ({ label, tickets })),
    [
      { label: 'リアミ', tickets: 28 },
      { label: '個別ミーグリ', tickets: 6 },
      { label: 'サイン会', tickets: 3 },
    ],
  );
});

// A lost Meets CD was still bought: shares and breakdowns count it; 当选 / 落选 stay split.
test('aggregateMiguriDashboard counts lost Meets CDs as paid in shares and breakdowns', () => {
  const dashboard = aggregateMiguriDashboard([
    {
      id: 'music-won',
      member: '山川宇衣',
      date: '2026-09-12',
      slot: 1,
      tickets: 6,
      status: 'won',
      source: 'fortunemusic',
      category: '個別ミーグリ',
      appliedTickets: 10,
      wonTickets: 6, paidTickets: 6,
      unitPriceYen: 2000,
      spendYen: 12000,
      applicationRound: '第1次',
      sourceSyncedAt: '2026-07-29T00:00:00.000Z',
    },
    {
      id: 'sign-lost',
      member: '山川宇衣',
      date: '2026-08-02',
      slot: 0,
      tickets: 3,
      status: 'lost',
      source: 'fortunemeets',
      category: 'サイン会',
      group: 'sakurazaka',
      eventTitle: '櫻坂46 15th Single「Lonesome rabbit / What\'s “KAZOKU”?」発売記念',
      appliedTickets: 12,
      wonTickets: 0,
      signLots: 3,
      unitPriceYen: 2000,
      spendYen: 24000,
      applicationRound: 'sakurazaka46-16th',
      sourceSyncedAt: '2026-07-29T00:00:00.000Z',
    },
    {
      id: 'real-won',
      member: '小田倉麗奈',
      date: '2026-08-02',
      slot: 0,
      tickets: 4,
      status: 'won',
      source: 'fortunemeets',
      category: 'リアミ',
      group: 'sakurazaka',
      eventTitle: '櫻坂46 15th Single「Lonesome rabbit / What\'s “KAZOKU”?」発売記念',
      appliedTickets: 4,
      wonTickets: 4,
      unitPriceYen: 2000,
      spendYen: 8000,
      applicationRound: 'sakurazaka46-16th',
      sourceSyncedAt: '2026-07-29T00:00:00.000Z',
    },
  ], '2026-07-29');

  assert.equal(dashboard.totalSpendYen, 15200);
  assert.equal(dashboard.lostSpendYen, 24000);
  assert.equal(dashboard.totalPaidSpendYen, 39200);
  assert.equal(dashboard.totalApplied, 14);
  assert.equal(dashboard.totalWon, 10);
  assert.equal(dashboard.winRate, 10 / 14);
  assert.equal(dashboard.topMember.name, '山川宇衣');
  assert.equal(dashboard.topMember.spendYen, 31200);
  assert.equal(dashboard.topMember.share, 31200 / 39200);
  assert.equal(
    dashboard.categoryBreakdown.find((item) => item.label === 'サイン会').spendYen,
    24000,
  );
  assert.equal(dashboard.nextStops[0].rows.some((row) => row.category === 'サイン会'), false);
});

test('resolveMiguriEntrySpend includes lost Meets applications only when requested', () => {
  const entry = {
    id: 'lost-meets',
    member: '山川宇衣',
    date: '2026-08-02',
    slot: 0,
    tickets: 12,
    status: 'lost',
    source: 'fortunemeets',
    group: 'sakurazaka',
    category: 'サイン会',
    eventTitle: '櫻坂46 15th Single「Lonesome rabbit / What\'s “KAZOKU”?」発売記念',
    appliedTickets: 12,
    wonTickets: 0,
    paidTickets: 12,
    spendYen: 24000,
  };
  assert.equal(resolveMiguriEntrySpend(entry).spendYen, 0);
  assert.equal(resolveMiguriEntrySpend(entry, 0, true).spendYen, 24000);
  assert.equal(resolveMiguriEntrySpend(entry, 20, true).spendYen, 19200);
});

// リアミ / 全国: each application is one CD bought up front, won or lost (126 applications = 126 CDs).
test('resolveMiguriEntrySpend charges every リアミ application as one CD, won or lost', () => {
  const entry = {
    id: 'serial-pool',
    member: '山川宇衣',
    date: '2026-08-02',
    slot: 1,
    tickets: 72,
    status: 'won',
    source: 'fortunemeets',
    group: 'sakurazaka',
    category: 'リアミ',
    eventTitle: '櫻坂46 15th Single「Lonesome rabbit / What\'s “KAZOKU”?」発売記念',
    appliedTickets: 126,
    wonTickets: 72,
    paidTickets: 93,
    spendYen: 186000,
  };
  assert.equal(resolveMiguriEntrySpend(entry).spendYen, 144000);
  assert.equal(resolveMiguriEntryLostSpend(entry), 108000);
  assert.equal(resolveMiguriEntrySpend(entry, 0, true).spendYen, 252000);
  assert.equal(resolveMiguriEntrySpend(entry, 20, true).spendYen, 201600);
});

test('resolveMiguriEntrySpend prices a single missing from the catalog at the synced official price', () => {
  // 16th『愛MUST BE』 is not in the catalog yet; its CDs must not count as ¥0.
  const entry = {
    id: 'new-single',
    member: '山川宇衣',
    date: '2026-12-20',
    slot: 1,
    tickets: 8,
    status: 'won',
    source: 'fortunemeets',
    group: 'sakurazaka',
    category: 'リアミ',
    eventTitle: '櫻坂46 16th Single『愛MUST BE』 発売記念 スペシャル応募抽選企画',
    appliedTickets: 11,
    wonTickets: 8,
    paidTickets: 14,
    unitPriceYen: 2000,
    spendYen: 28000,
  };
  assert.equal(resolveMiguriEntrySpend(entry, 0, true).spendYen, 22000);
  assert.equal(resolveMiguriEntrySpend(entry).spendYen, 16000);
  assert.equal(resolveMiguriEntrySpend(entry, 20, true).spendYen, 17600);
  assert.equal(resolveMiguriEntrySpend({ ...entry, unitPriceYen: 0 }, 0, true).spendYen, 0);
});

// 15th 全国 for one user: 17 applications, 3 with bought serials (all won) and 14 保障 R1 (4 won).
test('resolveMiguriEntrySpend charges 保障 applications nothing because the lost 1次 CD was already counted', () => {
  const entry = {
    id: 'rescue-mix',
    member: '山川宇衣',
    date: '2026-07-12',
    slot: 1,
    tickets: 7,
    status: 'won',
    source: 'fortunemeets',
    group: 'sakurazaka',
    category: '全国ミーグリ',
    eventTitle: '櫻坂46 15th Single「Lonesome rabbit / What\'s “KAZOKU”?」発売記念',
    appliedTickets: 17,
    wonTickets: 7,
    paidTickets: 9,
    rescueTickets: 14,
    rescueWonTickets: 4,
  };
  assert.equal(resolveMiguriEntrySpend(entry, 0, true).spendYen, 6000);
  assert.equal(resolveMiguriEntrySpend(entry).spendYen, 6000);
  assert.equal(resolveMiguriEntryLostSpend(entry), 0);
  // All 保障: nothing bought for this slot.
  const allRescue = { ...entry, appliedTickets: 10, wonTickets: 5, rescueTickets: 10, rescueWonTickets: 5 };
  assert.equal(resolveMiguriEntrySpend(allRescue, 0, true).spendYen, 0);
  // Old sync (no 保障 counts): every application is a bought CD, as before.
  const oldSync = { ...entry, rescueTickets: null, rescueWonTickets: null };
  assert.equal(resolveMiguriEntrySpend(oldSync, 0, true).spendYen, 34000);
  // 保障 known but its wins not split: total stays right, wins go to bought CDs first.
  const unsplit = { ...entry, rescueWonTickets: null };
  assert.equal(resolveMiguriEntrySpend(unsplit, 0, true).spendYen, 6000);
  assert.equal(resolveMiguriEntrySpend(unsplit).spendYen, 6000);
  // サイン会 has no 保障 round; a stray count is ignored.
  const sign = { ...entry, category: 'サイン会', appliedTickets: 12, wonTickets: 0, status: 'lost', paidTickets: 12, rescueTickets: 5 };
  assert.equal(resolveMiguriEntrySpend(sign, 0, true).spendYen, 24000);
});

test('resolveMiguriEntrySpend charges a 33口 × 3-CD sign event as 99 CDs', () => {
  const entry = {
    id: 'sign-won',
    member: '山川宇衣',
    date: '2026-08-02',
    slot: 0,
    tickets: 99,
    status: 'won',
    source: 'fortunemeets',
    group: 'sakurazaka',
    category: 'サイン会',
    eventTitle: '櫻坂46 15th Single「Lonesome rabbit / What\'s “KAZOKU”?」発売記念',
    appliedTickets: 99,
    wonTickets: 99,
    paidTickets: 99,
    spendYen: 198000,
    signLots: 33,
  };
  assert.equal(resolveMiguriEntrySpend(entry).spendYen, 198000);
  assert.equal(resolveMiguriEntrySpend(entry, 20).spendYen, 158400);

  const lostEntry = {
    ...entry,
    id: 'sign-lost',
    status: 'lost',
    wonTickets: 0,
  };
  assert.equal(resolveMiguriEntrySpend(lostEntry).spendYen, 0);
  assert.equal(resolveMiguriEntryLostSpend(lostEntry), 198000);
  assert.equal(resolveMiguriEntryLostSpend(lostEntry, 20), 158400);
});

test('aggregateMiguriDashboard estimates current single spend for legacy won entries', () => {
  const dashboard = aggregateMiguriDashboard([
    {
      id: 'legacy-won',
      member: '山川宇衣',
      date: '2026-09-12',
      slot: 1,
      tickets: 116,
      status: 'won',
      source: 'manual',
      category: '個別ミーグリ',
      eventTitle: '櫻坂46 Lonesome rabbit / What’s “KAZOKU”? 発売記念',
    },
    {
      id: 'legacy-planned',
      member: '金村美玖',
      date: '2026-08-09',
      slot: 2,
      tickets: 66,
      status: 'planned',
      source: 'manual',
      category: '個別ミーグリ',
      eventTitle: '日向坂46 Kind of love 発売記念',
    },
  ], '2026-07-29');

  assert.equal(dashboard.totalTickets, 182);
  assert.equal(dashboard.totalApplied, 116);
  assert.equal(dashboard.totalWon, 116);
  assert.equal(dashboard.totalSpendYen, 139200);
  assert.equal(dashboard.estimatedSpendYen, 139200);
  assert.equal(dashboard.estimatedSpendEntries, 1);
  assert.equal(dashboard.unpricedWonTickets, 0);
  assert.equal(dashboard.costPerWinYen, 1200);
  assert.equal(dashboard.topMember.name, '山川宇衣');
  assert.equal(dashboard.topMember.share, 1);
});

test('aggregateMiguriDashboard prices Meets winners from the reference catalog', () => {
  const dashboard = aggregateMiguriDashboard([
    {
      id: 'meets-retail-estimate',
      member: '山川宇衣',
      date: '2026-08-02',
      slot: 0,
      tickets: 2,
      status: 'won',
      source: 'fortunemeets',
      category: 'リアミ',
      group: 'sakurazaka',
      wonTickets: 2,
      paidTickets: 2,
      spendYen: 4000,
      eventTitle: '櫻坂46 15th Single「Lonesome rabbit / What\'s “KAZOKU”?」発売記念',
    },
    {
      id: 'meets-hmv-exact',
      member: '小田倉麗奈',
      date: '2026-08-02',
      slot: 0,
      tickets: 3,
      status: 'paid',
      source: 'fortunemeets',
      category: 'サイン会',
      group: 'sakurazaka',
      paidTickets: 3,
      unitPriceYen: 1800,
      spendYen: 5400,
      eventTitle: 'HMV online 櫻坂46 15th Single「Lonesome rabbit / What\'s “KAZOKU”?」購入者応募抽選企画',
    },
  ], '2026-07-29');

  assert.equal(dashboard.totalSpendYen, 10000);
  assert.equal(dashboard.estimatedSpendYen, 10000);
  assert.equal(dashboard.categoryBreakdown.find((item) => item.label === 'リアミ').spendYen, 4000);
  assert.equal(dashboard.categoryBreakdown.find((item) => item.label === 'サイン会').spendYen, 6000);
});

test('aggregateMiguriDashboard applies the limited-edition discount only to Meets', () => {
  const dashboard = aggregateMiguriDashboard([
    {
      id: 'music-fixed',
      member: '山川宇衣',
      date: '2026-09-12',
      slot: 1,
      tickets: 1,
      status: 'won',
      source: 'fortunemusic',
      category: '個別ミーグリ',
      wonTickets: 1, paidTickets: 1,
      unitPriceYen: 2100,
      spendYen: 2100,
    },
    {
      id: 'meets-discounted',
      member: '小田倉麗奈',
      date: '2026-08-02',
      slot: 0,
      tickets: 2,
      status: 'won',
      source: 'fortunemeets',
      category: 'リアミ',
      group: 'sakurazaka',
      eventTitle: '櫻坂46 15th Single「Lonesome rabbit / What\'s “KAZOKU”?」発売記念',
      wonTickets: 2,
      unitPriceYen: 2000,
      spendYen: 4000,
    },
  ], '2026-07-29', 10);

  assert.equal(dashboard.totalSpendYen, 4800);
  assert.equal(dashboard.lostSpendYen, 0);
  assert.equal(dashboard.totalPaidSpendYen, 4800);
  assert.equal(
    dashboard.categoryBreakdown.find((item) => item.label === '個別ミーグリ').spendYen,
    1200,
  );
  assert.equal(
    dashboard.categoryBreakdown.find((item) => item.label === 'リアミ').spendYen,
    3600,
  );
  assert.equal(dashboard.costPerWinYen, 1600);
});

// No used serial matched these wins; they were still bought CDs, so they cost money (not ¥0 保障券).
test('aggregateMiguriDashboard charges Meets wins without a matched used serial as bought CDs', () => {
  const dashboard = aggregateMiguriDashboard([
    {
      id: 'zero-allocated-win',
      member: '山川宇衣',
      date: '2026-08-02',
      slot: 1,
      tickets: 72,
      status: 'won',
      source: 'fortunemeets',
      category: '全国ミーグリ',
      group: 'sakurazaka',
      eventTitle: '櫻坂46 15th Single「Lonesome rabbit / What\'s “KAZOKU”?」発売記念',
      appliedTickets: 72,
      wonTickets: 72,
      paidTickets: 0,
      spendYen: 0,
    },
  ], '2026-07-29', 20);

  assert.equal(dashboard.totalApplied, 72);
  assert.equal(dashboard.totalWon, 72);
  assert.equal(dashboard.winRate, 1);
  assert.equal(dashboard.totalSpendYen, 115200);
  assert.equal(dashboard.lostSpendYen, 0);
  assert.equal(dashboard.totalPaidSpendYen, 115200);
});

test('aggregateMiguriDashboard fixes Music CDs at ¥1,200 and reports unknown legacy prices', () => {
  const dashboard = aggregateMiguriDashboard([
    {
      id: 'exact',
      member: '山川宇衣',
      date: '2026-09-12',
      slot: 1,
      tickets: 3,
      status: 'paid',
      source: 'fortunemusic',
      category: '個別ミーグリ',
      paidTickets: 3,
      unitPriceYen: 2100,
      spendYen: 6300,
      eventTitle: 'future release',
    },
    {
      id: 'unknown-album',
      member: '金村美玖',
      date: '2026-09-13',
      slot: 2,
      tickets: 2,
      status: 'won',
      category: 'その他',
      eventTitle: '特別アルバム 発売記念',
    },
  ], '2026-07-29');

  assert.equal(dashboard.totalSpendYen, 3600);
  assert.equal(dashboard.estimatedSpendYen, 0);
  assert.equal(dashboard.unpricedWonTickets, 2);
});

test('sortEventsForDisplay places events with later event dates first', () => {
  const sorted = sortEventsForDisplay([
    {
      slug: 'nogizaka_202604',
      group: 'nogizaka',
      title: '乃木坂46',
      sourceUrl: '',
      saleType: '抽選販売',
      windows: [],
      dates: ['2026-06-01'],
      members: [],
      slots: [],
      syncedAt: '2026-04-26T14:00:00.000Z',
    },
    {
      slug: 'hinatazaka_202605',
      group: 'hinatazaka',
      title: '日向坂46',
      sourceUrl: '',
      saleType: '抽選販売',
      windows: [],
      dates: ['2026-08-09'],
      members: [],
      slots: [],
      syncedAt: '2026-04-26T14:00:00.000Z',
    },
    {
      slug: 'sakurazaka_202603',
      group: 'sakurazaka',
      title: '櫻坂46',
      sourceUrl: '',
      saleType: '抽選販売',
      windows: [],
      dates: ['2026-05-01'],
      members: [],
      slots: [],
      syncedAt: '2026-04-26T14:00:00.000Z',
    },
  ]);

  assert.deepEqual(sorted.map((event) => event.slug), [
    'hinatazaka_202605',
    'nogizaka_202604',
    'sakurazaka_202603',
  ]);
});

test('buildPendingMeguriDraft creates one member-specific draft with normalized slots', () => {
  const draft = buildPendingMeguriDraft({
    eventSlug: 'hinatazaka_202605',
    date: '2026-05-31',
    slots: [2, 1, 2],
    member: ' 宮地すみれ ',
    tickets: 0,
    status: 'planned',
  }, () => 'draft-1');

  assert.deepEqual(draft, {
    id: 'draft-1',
    eventSlug: 'hinatazaka_202605',
    date: '2026-05-31',
    slots: [1, 2],
    member: '宮地すみれ',
    tickets: 1,
    status: 'planned',
  });
});

test('countPendingDraftRecords sums slot counts across pending drafts', () => {
  const total = countPendingDraftRecords([
    {
      id: 'draft-1',
      eventSlug: 'hinatazaka_202605',
      date: '2026-05-31',
      slots: [1, 2],
      member: '下田衣珠季',
      tickets: 1,
      status: 'planned',
    },
    {
      id: 'draft-2',
      eventSlug: 'hinatazaka_202605',
      date: '2026-06-07',
      slots: [4],
      member: '宮地すみれ',
      tickets: 3,
      status: 'won',
    },
  ]);

  assert.equal(total, 3);
});

test('失効 tickets keep 中签 and 中签率 but leave spend and calendar', async () => {
  const { resolveMiguriEntrySpend, prepareEntriesForCalendar } = await import('./meguri-helpers.ts');
  const entry = { id: 'x', eventSlug: 'e', member: '山川宇衣', date: '2026-10-18', slot: 1, tickets: 3, status: 'won', source: 'fortunemusic',
    category: '個別ミーグリ', group: 'sakurazaka', appliedTickets: 5, wonTickets: 3, paidTickets: 2, lapsedTickets: 1, unitPriceYen: 1200, spendYen: 2400, signLots: 0 };
  assert.equal(resolveMiguriEntrySpend(entry).spendYen, 2400);
  assert.equal(prepareEntriesForCalendar([entry])[0].tickets, 2);
  assert.equal(prepareEntriesForCalendar([{ ...entry, lapsedTickets: 3 }]).length, 0);
  const dashboard = aggregateMiguriDashboard([entry]);
  assert.equal(dashboard.totalWon, 3); assert.equal(dashboard.totalLapsed, 1); assert.equal(dashboard.winRate, 3 / 5);
});

// 中签率推移 — titles as they appear in miguri_user_entries (Music rounds, Meets campaigns, unlinked imports).
const SAKURA_16_MUSIC = '【抽選応募】櫻坂46 16thシングル『愛MUST BE』 発売記念オンラインミート＆グリート（個別トーク会）';
const SAKURA_16_MEETS = '櫻坂46 16th Single『愛MUST BE』 発売記念 スペシャル応募抽選企画｜購入者応募抽選企画！16th Single『愛MUST BE』';
const SAKURA_15_MUSIC = '【抽選応募】櫻坂46 15thシングル『Lonesome rabbit / What&#039;s “KAZOKU”?』 発売記念オンラインミート＆グリート';
const SAKURA_15_MEETS = '櫻坂46 15th Double A-side Single『Lonesome rabbit / What’s “KAZOKU”?』 発売記念';

test('miguriReleaseOf: Music rounds and the Meets campaign of one single are one release', () => {
  assert.equal(miguriReleaseOf({ eventTitle: SAKURA_16_MUSIC }).key, 'sakurazaka:single:16');
  assert.equal(miguriReleaseOf({ eventTitle: SAKURA_16_MEETS }).key, 'sakurazaka:single:16');
  assert.equal(miguriReleaseOf({ eventTitle: SAKURA_15_MEETS }).key, 'sakurazaka:single:15');
  assert.deepEqual(miguriReleaseOf({ eventTitle: SAKURA_16_MUSIC }), {
    key: 'sakurazaka:single:16', label: '櫻坂 16th', title: '櫻坂 16th『愛MUST BE』',
  });
  assert.equal(miguriReleaseOf({ eventTitle: SAKURA_15_MUSIC }).title, '櫻坂 15th『Lonesome rabbit / What\'s “KAZOKU”?』');
});

test('miguriReleaseOf: the same ordinal of another group, or an album, is a different release', () => {
  const hinata16 = miguriReleaseOf({ eventTitle: '【抽選応募/第2次】日向坂46 16thSG『クリフハンガー』発売記念オンラインミート＆グリート' });
  assert.equal(hinata16.key, 'hinatazaka:single:16');
  assert.equal(hinata16.label, '日向坂 16th');
  const album = miguriReleaseOf({ eventTitle: '【抽選応募/第1次】櫻坂46 2ndアルバム発売記念オンラインミート＆グリート' });
  assert.deepEqual(album, { key: 'sakurazaka:album:2', label: '櫻坂 2nd 专辑', title: '櫻坂 2nd 专辑' });
  assert.notEqual(miguriReleaseOf({ eventTitle: '櫻坂46 2nd Single『x』' }).key, album.key);
  assert.equal(miguriReleaseOf({ eventTitle: '【抽選応募/第1次】日向坂46 6thシングル発売記念オンラインミート＆グリート' }).title, '日向坂 6th');
  assert.equal(miguriReleaseOf({ eventTitle: '9thシングル発売記念', group: 'nogizaka' }).key, 'nogizaka:single:9');
});

test('miguriReleaseOf: an unrecognised title is still a release, one per event, not one per round', () => {
  assert.equal(miguriReleaseOf({ eventSlug: 'special_202601', eventTitle: 'Special' }).key, 'special_202601');
  const first = miguriReleaseOf({ eventTitle: '【抽選応募/第1次】特別企画オンライン' });
  assert.equal(first.key, '特別企画オンライン');
  assert.equal(miguriReleaseOf({ eventTitle: '【抽選応募/第2次】特別企画オンライン' }).key, first.key);
  assert.equal(miguriReleaseOf({}).key, '其他');
});

const trendEntry = (overrides) => ({
  member: '山川宇衣', date: '2026-10-18', slot: 1, status: 'lost', tickets: 0, category: '個別ミーグリ', venue: '',
  appliedTickets: 0, wonTickets: 0, signLots: 0, eventSlug: '', eventTitle: SAKURA_16_MUSIC, group: 'sakurazaka',
  ...overrides,
});

test('miguriSectionOf / miguriPointOf: categories never mix, real-meet venues are separate points', () => {
  assert.deepEqual(miguriSectionOf({ category: '個別ミーグリ' }), { key: '個別ミーグリ', label: '個別', order: 0 });
  assert.equal(miguriSectionOf({ category: null }).key, '個別ミーグリ');
  assert.equal(miguriSectionOf({ category: 'リアミ' }).label, 'リアミ');
  const online = { eventTitle: SAKURA_16_MUSIC, group: 'sakurazaka', venue: '' };
  assert.deepEqual([miguriPointOf(online).key, miguriPointOf(online).venue], ['sakurazaka:single:16', '']);
  assert.equal(miguriPointOf({ ...online, venue: null }).key, 'sakurazaka:single:16');
  const kyoto = miguriPointOf({ eventTitle: SAKURA_16_MEETS, group: 'sakurazaka', venue: '京都パルスプラザ' });
  assert.deepEqual([kyoto.key, kyoto.label, kyoto.single], ['sakurazaka:single:16@京都パルスプラザ', '櫻坂 16th', 'sakurazaka:single:16']);
  assert.notEqual(kyoto.key, miguriPointOf({ eventTitle: SAKURA_16_MEETS, group: 'sakurazaka', venue: '幕張メッセ' }).key);
  assert.equal(miguriPointOf({ eventTitle: SAKURA_16_MEETS, group: 'sakurazaka', venue: '東京ビッグサイト(東京国際展示場)' }).venue, '東京ビッグサイト');
});

test('buildMiguriWinRateTrend: one cell per point × category × day × 部 × member, results only', () => {
  const trend = buildMiguriWinRateTrend([
    trendEntry({ appliedTickets: 4, wonTickets: 2, status: 'won' }),
    trendEntry({ appliedTickets: 2, wonTickets: 1, status: 'won' }),
    trendEntry({ slot: 2, appliedTickets: 3, wonTickets: 0 }),
    trendEntry({ eventTitle: SAKURA_16_MEETS, source: 'fortunemeets', category: 'リアミ', venue: '京都パルスプラザ', date: '2026-11-08', appliedTickets: 2, wonTickets: 1, status: 'won' }),
    trendEntry({ eventTitle: SAKURA_16_MEETS, source: 'fortunemeets', category: 'リアミ', venue: '幕張メッセ', date: '2026-11-22', appliedTickets: 1, wonTickets: 1, status: 'won' }),
    trendEntry({ eventTitle: SAKURA_15_MUSIC, date: '2026-07-12', appliedTickets: 5, wonTickets: 5, status: 'won' }),
    trendEntry({ eventTitle: SAKURA_15_MEETS, date: '2026-07-20', slot: 0, category: 'サイン会', venue: '幕張メッセ', signLots: 2, status: 'lost' }),
    // No result yet: must not count as a loss.
    trendEntry({ date: '2026-11-01', appliedTickets: 6, status: 'planned' }),
  ]);
  assert.deepEqual(trend.releases.map((release) => [release.key, release.date]), [
    ['sakurazaka:single:15', '2026-07-12'],
    ['sakurazaka:single:15@幕張メッセ', '2026-07-20'],
    ['sakurazaka:single:16', '2026-10-18'],
    ['sakurazaka:single:16@京都パルスプラザ', '2026-11-08'],
    ['sakurazaka:single:16@幕張メッセ', '2026-11-22'],
  ]);
  assert.deepEqual(trend.sections.map((section) => [section.label, section.applied]), [['個別', 14], ['リアミ', 3], ['サイン会', 2]]);
  const first = trend.cells.find((cell) => cell.release === 'sakurazaka:single:16' && cell.section === '個別ミーグリ' && cell.slot === 1);
  assert.deepEqual({ applied: first.applied, won: first.won }, { applied: 6, won: 3 });
  assert.equal(trend.cells.length, 6);
});

test('pivotWinRate: 個別 第1部 and リアミ 第1部 never share a column', () => {
  const trend = buildMiguriWinRateTrend([
    trendEntry({ slot: 1, appliedTickets: 4, wonTickets: 1, status: 'won' }),
    trendEntry({ slot: 1, category: 'リアミ', venue: '京都パルスプラザ', appliedTickets: 2, wonTickets: 2, status: 'won' }),
  ]);
  const solo = pivotWinRate(trend.cells.filter((cell) => cell.section === '個別ミーグリ'), (cell) => cell.member, (cell) => cell.slot);
  assert.deepEqual(solo.at('山川宇衣', 1), { applied: 4, won: 1 });
  // Same 部 number at two venues of one single: two points, so a 按部 line or a 单曲一览 row never adds them up.
  const meets = buildMiguriWinRateTrend([
    trendEntry({ eventTitle: SAKURA_16_MEETS, category: 'リアミ', venue: '京都パルスプラザ', appliedTickets: 2, wonTickets: 2, status: 'won' }),
    trendEntry({ eventTitle: SAKURA_16_MEETS, category: 'リアミ', venue: '東京ビッグサイト', date: '2026-11-22', appliedTickets: 3, wonTickets: 0 }),
  ]);
  const bySlot = pivotWinRate(meets.cells, (cell) => cell.slot, (cell) => cell.release);
  assert.deepEqual(bySlot.at(1, 'sakurazaka:single:16@京都パルスプラザ'), { applied: 2, won: 2 });
  assert.deepEqual(bySlot.at(1, 'sakurazaka:single:16@東京ビッグサイト'), { applied: 3, won: 0 });
});

test('pivotWinRate: cells, row / column totals and the grand total of a 成员×部 and a 全日程 table', () => {
  const trend = buildMiguriWinRateTrend([
    trendEntry({ slot: 1, appliedTickets: 4, wonTickets: 1, status: 'won' }),
    trendEntry({ slot: 2, appliedTickets: 2, wonTickets: 2, status: 'won' }),
    trendEntry({ slot: 1, date: '2026-10-19', appliedTickets: 1, wonTickets: 0 }),
    trendEntry({ slot: 1, member: '石森璃花', appliedTickets: 3, wonTickets: 1, status: 'won' }),
  ]);
  const byMember = pivotWinRate(trend.cells, (cell) => cell.member, (cell) => cell.slot);
  assert.deepEqual(byMember.rows, ['山川宇衣', '石森璃花']);
  assert.deepEqual(byMember.columns, [1, 2]);
  assert.deepEqual(byMember.at('山川宇衣', 1), { applied: 5, won: 1 });
  assert.equal(byMember.at('石森璃花', 2), null);
  assert.deepEqual(byMember.rowTotal('山川宇衣'), { applied: 7, won: 3 });
  assert.deepEqual(byMember.columnTotal(1), { applied: 8, won: 2 });
  assert.deepEqual(byMember.total, { applied: 10, won: 4 });
  const schedule = pivotWinRate(trend.cells.filter((cell) => cell.member === '山川宇衣'), (cell) => cell.date, (cell) => cell.slot);
  assert.deepEqual(schedule.at('2026-10-18', 1), { applied: 4, won: 1 });
  assert.deepEqual(schedule.at('2026-10-19', 1), { applied: 1, won: 0 });
  assert.deepEqual(schedule.columnTotal(1), { applied: 5, won: 1 });
});

test('buildMiguriWinRateTrend: with no pending entries each member total equals the 成员排行 counts', () => {
  const entries = [
    trendEntry({ appliedTickets: 4, wonTickets: 1, status: 'won' }),
    trendEntry({ eventTitle: SAKURA_15_MUSIC, tickets: 2, status: 'paid', source: 'manual', category: null, venue: null }),
    trendEntry({ member: '石森璃花', slot: 0, category: 'サイン会', venue: '幕張メッセ', signLots: 3, status: 'won' }),
    trendEntry({ member: '石森璃花', eventTitle: '【抽選応募/第1次】特別企画', date: '', appliedTickets: 2, wonTickets: 0 }),
  ];
  const trend = buildMiguriWinRateTrend(entries);
  const members = pivotWinRate(trend.cells, (cell) => cell.member, (cell) => cell.release);
  for (const name of members.rows) {
    const ranking = entries.filter((entry) => entry.member === name).map(entryLotteryCounts)
      .reduce((sum, counts) => ({ applied: sum.applied + counts.applied, won: sum.won + counts.won }), { applied: 0, won: 0 });
    assert.deepEqual(members.rowTotal(name), ranking, name);
  }
  // A release without a date goes last instead of first.
  assert.equal(trend.releases.at(-1).key, '特別企画');
});

test('下一站 and member counts schedule only held tickets: a 失効 application is not a session to attend', () => {
  const row = (id, member, lapsedTickets) => ({
    id, member, date: '2026-10-31', slot: 3, tickets: 3, status: 'won', source: 'fortunemusic', category: '個別ミーグリ',
    appliedTickets: 3, wonTickets: 3, paidTickets: 3, lapsedTickets, unitPriceYen: 1200, spendYen: 0, sourceSyncedAt: '2026-10-28T00:00:00.000Z',
  });
  const dashboard = aggregateMiguriDashboard([row('a', '山崎天', 3), row('b', '谷口愛季', 1)], '2026-10-28');
  assert.deepEqual(dashboard.nextStops.map((stop) => [stop.date, stop.tickets]), [['2026-10-31', 2]]);
  assert.deepEqual(dashboard.nextStops[0].rows.map((r) => [r.member, r.tickets]), [['谷口愛季', 2]]);
});
