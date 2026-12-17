import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aggregateMiguriDashboard, prepareEntriesForCalendar } from './meguri-helpers.ts';
import { buildMiguriReplay } from './miguri-replay.ts';
import { buildMiguriShareCard } from './miguri-share.ts';
import { buildMiguriRecapCard } from './miguri-recap.ts';

const base = {source:'fortunemusic',group:'sakurazaka',category:'個別ミーグリ',member:'A',date:'2026-07-12',status:'won'};
const row = (id,slot,won,paid,lapsed=0) => ({...base,id,slot,appliedTickets:won+1,wonTickets:won,
  tickets:paid || won,paidTickets:paid,lapsedTickets:lapsed,spendYen:won*1200});
test('orders, holds and raw draws are distinct across all 46log views',()=>{
  const entries=[row('1',1,5,0,5),row('2',2,7,0,7),row('3',3,8,6,2),row('4',4,8,6,2),
    row('5',5,12,9,3),row('6',6,9,9),{...row('7',5,3,3),member:'B'},{...row('8',6,2,2),member:'B'}];
  const today='2026-07-13';
  const dashboard=aggregateMiguriDashboard(entries,today);
  assert.equal(dashboard.totalWon,54);
  assert.equal(dashboard.totalHeld,35);
  assert.equal(dashboard.totalLapsed,19);
  assert.equal(dashboard.unverifiedMusic,0);
  assert.equal(dashboard.totalPaidSpendYen,42000);
  assert.equal(dashboard.winRate,54/62);
  assert.deepEqual(prepareEntriesForCalendar(entries).map(r=>r.tickets),[6,6,9,9,3,2]);
  const replay=buildMiguriReplay({entries,year:2026,today,lives:null});
  assert.equal(replay.held,35);
  assert.equal(replay.rate,54/62);
  assert.equal(replay.months[6].won,35);
  assert.equal(replay.totalSeconds,35*9);
  const card=buildMiguriShareCard({entries,dashboard,period:2026,group:'all',category:null,today});
  assert.equal(card.won,35);
  assert.equal(card.rate,54/62);
  assert.deepEqual(card.ranking,[{name:'A',won:30},{name:'B',won:5}]);
  assert.equal(buildMiguriRecapCard({entries,year:2026,today,lives:null}).topMember.won,30);
});
test('an old win with a forecast and no verified payment is neither paid nor cancelled',()=>{
  const dashboard=aggregateMiguriDashboard([row('legacy',1,4,0)]);
  assert.equal(dashboard.totalHeld,0);
  assert.equal(dashboard.unverifiedMusic,4);
  assert.equal(dashboard.legacyMusic,4);
  assert.equal(dashboard.totalLapsed,0);
  assert.equal(dashboard.winRate,4/5);
  assert.equal(dashboard.totalPaidSpendYen,0);
});
