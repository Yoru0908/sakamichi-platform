import assert from 'node:assert/strict';
import test from 'node:test';
import { ticketPrices } from './live-ticket-prices.ts';
import { liveTicket, summarizeLiveTickets, updateLiveTickets } from './live-tickets.ts';
import { parseSakamichiEventId } from './sakamichi-event-id.ts';

const today = '2026-12-13';
const mark = (id, cost = {}, title = 'LIVE') => ({ id, date: id.split(':')[1], grp: parseSakamichiEventId(id).grp, cost, title });
const april = mark('10963_11:2026-04-11');
const unknown = mark('1234:2024-09-15', {}, '夏のライブ');

test('catalog entries have unique dated IDs, positive yen and official group sources', () => {
  const ids = new Set();
  for (const [yen, url, dates] of ticketPrices) {
    assert.ok(Number.isSafeInteger(yen) && yen > 0 && dates.length > 0);
    for (const id of dates) {
      const { grp, date } = mark(id);
      assert.equal(new Date(date).toISOString().slice(0, 10), date);
      assert.equal(new URL(url).hostname.replace(/^www\./, ''), grp + '46.com');
      assert.equal(new URL(url).protocol, 'https:');
      assert.ok(!ids.has(id), id); ids.add(id);
    }
  }
});

test('the same tour can have different prices, with one estimate per dated mark', () => {
  const local = mark('n_106701:2026-06-13', { goods: 3500 });
  const tokyo = mark('n_106708:2026-08-20');
  assert.equal(liveTicket(local, today).yen, 11000);
  assert.equal(liveTicket(tokyo, today).yen, 12000);
  const records = [local, tokyo, tokyo, april, mark('10963_12:2026-04-12'), unknown, mark('h_11530:2026-04-04', {ticket: 18000, travel: 3500})];
  assert.deepEqual(summarizeLiveTickets(records, today), {
    asOf: today, recorded: 1, recordedYen: 18000, estimated: 4, estimatedYen: 47000, unknown: 1,
  });
  assert.equal(local.cost.ticket, undefined);
});

test('saved/cleared ticket amounts including zero replace the previous value even with other pages', () => {
  const all = [april, unknown, mark('h_11530:2026-04-04')];
  let total = summarizeLiveTickets(all, today);
  for (const index of [0, 1]) for (const cost of [{ ticket: 0 }, { ticket: 18800, stay: 5000 }, {}]) {
    const old = all[index]; all[index] = { ...old, cost };
    total = updateLiveTickets(total, old, all[index]);
    assert.deepEqual(total, summarizeLiveTickets(all, today));
    if (cost.ticket === 0) assert.deepEqual(liveTicket(all[index], today), { kind: 'recorded', yen: 0 });
  }
});

test('never extrapolate a price from a title, group mismatch, future entry, movie or online stream', () => {
  assert.deepEqual(liveTicket({ ...unknown, title: '5th YEAR ANNIVERSARY LIVE' }, today), { kind: 'unknown' });
  for (const m of [{ ...april, grp: 'nogizaka' }, { ...april, date: '2026-04-12' }, mark('12269_16:2026-12-16', { ticket: 9800 }),
    ...['サイン会', 'LIVE Blu-ray発売', 'ミート＆グリート', 'オンラインLIVE', '舞台', 'ライブ配信', 'ミニライブ'].map(title => ({ ...unknown, title }))]) {
    assert.equal(liveTicket(m, today), null);
  }
});
