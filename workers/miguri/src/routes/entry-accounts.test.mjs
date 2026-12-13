// Exercise the full authenticated importer against SQLite with production migrations.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {signAccessToken} from '../../../shared/jwt.ts';
import {handleImportMiguriEntries} from './entry-import.ts';

function fixture() {
  const db = new DatabaseSync(':memory:');
  for (const file of ['005_miguri', '010_miguri_entry_import', '011_miguri_entry_analytics', '012_miguri_entry_lapsed', '016_miguri_entry_rescue']) {
    db.exec(readFileSync(new URL('../../../auth/src/db/migrations/' + file + '.sql', import.meta.url), 'utf8'));
  }
  const env = { JWT_SECRET:'test-only', MIGURI_DB:{
    prepare(sql) {
      const st=db.prepare(sql);
      return {bind: (...args) => ({
        all: () => ({results:st.all(...args)}),
        first: () => st.get(...args),
        run: () => ({meta:st.run(...args)}),
      })};
    },
    batch(statements) {
      db.exec('BEGIN');
      try {
        const results=statements.map(s=>s.run());
        db.exec('COMMIT');
        return results;
      } catch (e) {db.exec('ROLLBACK'); throw e;}
    },
  }};
  async function save(records, user='u1', status=200) {
    const token=await signAccessToken(user,'member',env.JWT_SECRET);
    const req=new Request('https://api.46log.com/api/miguri/entries/import',{
      method:'POST',headers:{cookie:'access_token='+token,'content-type':'application/json'},
      body:JSON.stringify({records}),
    });
    const resp=await handleImportMiguriEntries(req,env);
    const payload=await resp.json();
    assert.equal(resp.status,status,JSON.stringify(payload).slice(0,160));
    return payload.data;
  }
  const totals=() => db.prepare("SELECT count(*), sum(won_tickets) FROM miguri_user_entries WHERE user_id='u1'").get();
  return {save,db,totals:()=>Object.values(totals())};
}
const record = (account, count, base='1a8jg5p3') => ({
  source:'fortunemeets',sourceKey:account ? base+':m2:'+account.repeat(64) : base,
  category:'全国ミーグリ', member:'山川宇衣', date:'2026-12-13',slot:3,group:'sakurazaka',
  appliedTickets:6,wonTickets:count,paidTickets:6,unitPriceYen:2000,spendYen:12000,
  resultStatus:'won',sourceSyncedAt:'2026-12-13T00:00:00.000Z',
});

test('one old row migrates in place, A3+B2=5, repeated B stays 5, A updates independently', async () => {
  const {save,totals}=fixture();
  const old=await save([record('',3)]);
  const a=await save([record('a',3)]);
  assert.equal(a.entries[0].id,old.entries[0].id);
  assert.equal(a.updated,1);
  assert.equal(a.created,0);
  const b=await save([record('b',2)]);
  assert.notEqual(b.entries[0].id,a.entries[0].id);
  assert.equal(b.created,1);
  assert.deepEqual(totals(),[2,5]);
  await save([record('b',2),record('b',2)]);
  assert.deepEqual(totals(),[2,5]);
  await save([record('a',4)]);
  assert.deepEqual(totals(),[2,6]);
  await save([record('',1)],'u1',409);
  await save([record('',1)],'u2');
  await save([record('a',1)],'u2');
  assert.deepEqual(totals(),[2,6]);
});

test('same counts stay separate, mixed versions and malformed scoped keys are rejected', async () => {
  const {save,totals}=fixture();
  await save([record('',3),record('b',3)],'u1',409);
  await save([{...record('',3),sourceKey:'abc:m2:bad'}],'u1',400);
  await save([record('a',3),record('b',3)]);
  assert.deepEqual(totals(),[2,6]);
});

test('migration and resync across import batches preserve all entry ids', async () => {
  const {save,totals}=fixture();
  const batch=a=>Array.from({length:111},(_,i)=>record(a,2,'key'+i));
  const old=await save(batch(''));
  const next=await save(batch('a'));
  assert.equal(next.updated,111);
  assert.deepEqual(next.entries.map(r=>r.id).sort(),old.entries.map(r=>r.id).sort());
  await save(batch('b'));
  await save(batch('a'));
  assert.deepEqual(totals(),[222,444]);
});
