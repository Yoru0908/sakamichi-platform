import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const snapshot = name => JSON.parse(readFileSync(new URL(name+'.json', import.meta.url), 'utf8'));
const members = snapshot('profiles'), singles = snapshot('singles');
const groups = ['nogizaka','sakurazaka','hinatazaka'];

test('profile routes are unique, with public sources, images and unambiguous blog names', () => {
  assert.equal(new Set(members.map(m=>m.slug)).size, members.length);
  for (const group of groups) assert.ok(members.some(m=>m.group===group));
  for (const m of members) {
    assert.match(m.slug,/^[a-z]+(-[a-z]+)+$/);
    assert.ok(groups.includes(m.group) && m.generation && m.kana);
    assert.equal(m.blogName.replace(/\s/g,''), m.name);
    assert.equal(new Date(m.birthday).toISOString().slice(0,10),m.birthday);
    for (const url of [m.image,m.source]) {
      const u = new URL(url);
      assert.equal(u.protocol,'https:');
      assert.ok((u.hostname === m.group+'46.com') || u.hostname.endsWith('.'+m.group+'46.com'));
    }
  }
});

test('rounds stay sparse and cumulative totals stay within the scheduled counts', () => {
  assert.equal(new Set(singles.map(s=>s.group+s.number)).size,singles.length);
  for (const group of groups) assert.ok(singles.some(s=>s.group===group));
  for (const s of singles) {
    assert.match(s.slug,new RegExp('^'+s.group+'_[0-9]+$'));
    assert.match(s.number,/^\d+(st|nd|rd|th)$/);
    assert.ok(s.rounds.length && s.rows.length);
    assert.deepEqual(s.rounds,[...new Set(s.rounds)].sort((a,b)=>a-b));
    assert.equal(new Set(s.rows.map(r=>r.name)).size,s.rows.length);
    for (const row of s.rows) {
      assert.ok(row.total>0 && !row.name.includes('不参加'));
      assert.equal(row.counts.length,s.rounds.length);
      row.counts.forEach((n,i)=>assert.ok(Number.isInteger(n) && n >= (row.counts[i-1] ?? 0) && n<=row.total));
    }
  }
});
