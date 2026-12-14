import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aggregateMiguriDashboard, buildMiguriWinRateTrend, laneMembers, pivotWinRate, summarizeEntries,
} from './meguri-helpers.ts';
import { buildMiguriShareCard } from './miguri-share.ts';
import { buildMiguriRecapCard } from './miguri-recap.ts';
import { buildMiguriReplay } from './miguri-replay.ts';

const today = '2026-12-14';
const pair = Object.freeze({
  id: 'pair', member: '甲・乙', source: 'fortunemeets', category: '全国ミーグリ',
  date: '2026-07-12', slot: 1, status: 'won', appliedTickets: 4, wonTickets: 2, tickets: 2,
  unitPriceYen: 2000, eventTitle: '全国テスト', group: 'sakurazaka',
});
const solo = { ...pair, id: 'solo', member: '乙', appliedTickets: 1, wonTickets: 1, tickets: 1, slot: 2 };
const yearView = { year: 2026, lives: null, today };

test('Meets lane stays intact for schedule, but both members get the full count and half of paid CDs', () => {
  const entries = [pair, solo];
  const d = aggregateMiguriDashboard(entries, '2026-07-01');
  assert.deepEqual(d.memberResults, [
    { member: '甲', applied: 4, won: 2, spend: 4000 },
    { member: '乙', applied: 5, won: 3, spend: 6000 },
  ]);
  assert.equal(d.topMember.name, '乙');
  assert.equal(d.topMember.share, 0.6);
  assert.equal(d.totalPaidSpendYen, 10000);
  assert.equal(d.totalSpendYen, 6000);
  assert.equal(d.lostSpendYen, 4000);
  assert.equal(d.totalApplied, 5);
  assert.equal(d.totalWon, 3);
  assert.equal(d.totalTickets, 3);
  assert.equal(d.nextStops[0].tickets, 3);
  assert.equal(d.nextStops[0].rows.find(r => r.member === pair.member).tickets, 2);
  assert.equal(summarizeEntries([pair]).uniqueMembers, 2);
  const card = buildMiguriShareCard({ entries, dashboard: d, period: 2026, group: 'all', category: null, today });
  assert.deepEqual(card.ranking, [{ name: '乙', won: 3 }, { name: '甲', won: 2 }]);
  assert.equal(card.won, 3);
  assert.equal(card.wonMembers, 2);
  assert.equal(card.spendYen, 10000);
});

test('member win rates include shared lanes without duplicating column/overall counts', () => {
  const trend = buildMiguriWinRateTrend([pair, solo]);
  const membersOf = c => c.members ?? [c.member];
  const grid = pivotWinRate(trend.cells, membersOf, c => c.slot);
  assert.deepEqual(grid.rowTotal('甲'), { applied: 4, won: 2 });
  assert.deepEqual(grid.rowTotal('乙'), { applied: 5, won: 3 });
  assert.deepEqual(grid.columnTotal(1), { applied: 4, won: 2 });
  assert.deepEqual(grid.total, { applied: 5, won: 3 });
  assert.equal(trend.sections[0].applied, 5);
  assert.equal(trend.cells.filter(c => membersOf(c).includes('甲')).length, 1);
});

test('Replay credits full duration per member and only one set of tickets per month, event and slot', () => {
  const entries = [pair, solo, { ...pair, id: 'prior', date: '2025-12-01', member: '甲・丙' }];
  const r = buildMiguriReplay({ ...yearView, entries });
  assert.deepEqual(r.online, [{ name: '乙', value: 3 }, { name: '甲', value: 2 }]);
  assert.deepEqual(r.talkSeconds, [{ name: '乙', value: 27 }, { name: '甲', value: 18 }]);
  assert.equal(r.totalSeconds, 45);
  assert.deepEqual(r.firsts, ['乙']);
  assert.equal(r.onlineCards[0].days, 1);
  assert.equal(r.won, 3);
  assert.equal(r.applied, 5);
  assert.equal(r.months[6].won, 3);
  assert.equal(r.topEvent.tickets, 3);
  assert.equal(r.slots.reduce((n, slot) => n + slot.value, 0), 3);
  const recap = buildMiguriRecapCard({ ...yearView, entries });
  assert.equal(recap.minutes, 1);
  assert.equal(recap.months[6].won, 3);
  assert.deepEqual(recap.topMember, { name: '乙', won: 3 });
});

test('real pair respects lapse, venue and old meetings while future draws give no talk time', () => {
  const real = { ...pair, category: 'リアミ', venue: '京都', lapsedTickets: 1 };
  const r = buildMiguriReplay({ ...yearView, entries: [real, { ...pair, id: 'later', date: '2026-12-31' }] });
  assert.deepEqual(r.real.map(x => x.value), [1, 1]);
  assert.deepEqual(r.talkSeconds.map(x => x.value), [8, 8]);
  assert.equal(r.venues[0].tickets, 1);
  assert.equal(r.online.length, 0);
  assert.equal(r.won, 4);
});

test('discounts and reused serials are applied before allocating uneven yen, including lost draws', () => {
  const lost = { ...pair, status: 'lost', wonTickets: 0, rescueTickets: 1, unitPriceYen: 1999 };
  const d = aggregateMiguriDashboard([lost], today, 10);
  assert.equal(d.totalPaidSpendYen, 5397);
  assert.deepEqual(d.memberResults.map(r => r.spend), [2699, 2698]);
  assert.equal(d.totalWon, 0);
  assert.equal(d.memberResults[0].applied, 4);
});

test('only supported Meets lanes split, preserving unrelated punctuation and ignoring duplicate names', () => {
  for (const overrides of [{ source: 'manual' }, { source: 'fortunemusic' }, { category: 'サイン会' }, { category: 'その他' }]) {
    assert.deepEqual(laneMembers({ ...pair, ...overrides }), [pair.member]);
  }
  assert.deepEqual(laneMembers({ ...pair, member: '甲 ・ 乙・甲' }), ['甲', '乙']);
  assert.deepEqual(laneMembers({ ...pair, member: '甲・' }), ['甲・']);
});
