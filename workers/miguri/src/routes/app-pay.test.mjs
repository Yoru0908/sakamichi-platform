import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { signAccessToken } from '../../../shared/jwt.ts';
import { handleAppPay } from './app-pay.ts';

test('App Pay validates before writing, deduplicates per account, and exposes private totals only', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../../migrations/20261213-app-pay.sql', import.meta.url),'utf8'));
  const env = { JWT_SECRET: 'test-secret', MIGURI_DB: {prepare: sql => ({ bind: (...args) => ({
    run: () => ({ meta: db.prepare(sql).run(...args) }), all: () => ({ results: db.prepare(sql).all(...args) })
  }) })} };
  const call = async (user, method='GET', body) => {
    const cookie = user ? 'access_token=' + await signAccessToken(user, 'member', env.JWT_SECRET) : '';
    return handleAppPay(new Request('https://api.46log.com/api/miguri/app-pay', {
      method, headers: { cookie, 'Content-Type':'application/json' }, body: JSON.stringify(body)
    }), env);
  };
  assert.equal((await call('')).status,401);
  const get = async u => (await (await call(u)).json()).data;
  const { owner } = await get('a');
  const row = { key:'a'.repeat(64),game:'hinakoi',day:'2025-04-02',yen:800 };
  const other = {...row,key:'b'.repeat(64)};
  for(const invalid of [{game:'other'},{yen:0},{yen:10.2},{day:'2025-02-29'},{key:row.key},{orderId:'raw'}])
    assert.equal((await call('a','POST',{owner,records:[row,{...other,...invalid}]})).status,400);
  assert.deepEqual((await get('a')).totals,[]);
  const body = {owner,records:[row,other,{...row,key:'c'.repeat(64),game:'unisonair',day:'2024-11-11'}]};
  assert.equal((await call('b','POST',body)).status,409);
  for (const added of [3,0]) assert.equal((await (await call('a','POST',body)).json()).data.added,added);
  assert.deepEqual((await get('a')).totals,[{year:'2025',game:'hinakoi',count:2,yen:1600},{year:'2024',game:'unisonair',count:1,yen:800}]);
  assert.deepEqual((await get('b')).totals,[]);
  assert.equal((await call('b','DELETE',{owner})).status,409);
  assert.equal((await call('b','POST',{...body,owner:(await get('b')).owner})).status,200);
  await call('a','DELETE',{owner});
  assert.deepEqual((await get('a')).totals,[]);
  assert.equal((await get('b')).totals.length,2);
  db.close();
});
