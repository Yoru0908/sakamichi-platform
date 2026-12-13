import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeLedger } from './ledger.ts';
import { REPLAY_PAGES } from '../meguri/miguri-replay.ts';
import { readFileSync } from 'node:fs';

test('ledger totals use purchase year and keep FC, points, goods and game payments separate', () => {
  const row = (source, yen, year = '2025') => ({ source, year, count: 1, yen });
  const rows = [
    row('sakukoi', 300),
    row('unisonair', 500),
    row('hina_goods', 400),
    row('saku_fc', 200),
    row('sakucolle', 100),
    row('unknown', 500),
    row('nogi_goods', 150, '2024'),
  ];
  const total = summarizeLedger(rows, '2025');
  assert.equal(total.count, 5);
  assert.equal(total.yen, 1500);
  assert.deepEqual(
    total.groups.map((g) => [g.name, g.yen]),
    [
      ['App Pay', 800],
      ['Goods', 400],
      ['FC Goods', 200],
      ['サクコレ', 100],
    ],
  );
  assert.equal(summarizeLedger(rows, '2024').yen, 150);
  assert.deepEqual(summarizeLedger(rows, '2023'), { count: 0, yen: 0, groups: [] });
});
test('only the private player adds a ledger chapter, both export surfaces get the public deck', () => {
  const player = readFileSync(new URL('../meguri/ReplayPlayer.tsx', import.meta.url), 'utf8');
  assert.ok(!REPLAY_PAGES.includes('ledger'));
  for (const component of ['MiguriReplayShare', 'MiguriReplayVideo']) {
    assert.match(player, new RegExp('<' + component + '\\b[^<]*?deck=\\{publicDeck\\}'));
  }
  assert.doesNotMatch(
    readFileSync(new URL('../meguri/ReplayGuest.tsx', import.meta.url), 'utf8'),
    /ledgerTotals|loadSpending/,
  );
});
