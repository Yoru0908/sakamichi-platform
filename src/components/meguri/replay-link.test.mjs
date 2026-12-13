import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { decodeSnapshot, encodeSnapshot, linkForSnapshot } from './replay-link.ts';
import { REPLAY_GROUPS } from './miguri-replay-share.ts';

const input = {
  year: 2026, lang: 'zh', ramp: REPLAY_GROUPS.hinatazaka, scene: 'light', tall: true,
  spec: { title: '見つけた人', eyebrow: '初次见面', chips: ['日向', '山田'] },
};
const plain = data => JSON.parse(JSON.stringify(data));
const raw = fields => '#u1.' + Buffer.from(JSON.stringify(fields)).toString('base64url');

test('public Replay link reconstructs one print in both languages and formats', async () => {
  for (const lang of ['ja', 'zh']) for (const tall of [false, true]) {
    const page = { ...input, lang, tall };
    const { url, qr } = await linkForSnapshot(page);
    const parsed = new URL(url);
    assert.equal(parsed.origin + parsed.pathname, 'https://46log.com/miguri/replay/');
    assert.equal(parsed.search, '');
    assert.deepEqual(plain(await decodeSnapshot(parsed.hash)), page);
    assert.ok(qr.length > 30 && qr.every(row => row.length === qr.length));
  }
});

test('hidden print excludes values, private records, urls and unknown fields from the bytes sent', async () => {
  const page = { ...input, entries: [{ id: 'private-id' }], spec: {
    eyebrow: 'TOP 5', hideValues: true, avatar: '山田', avatarUrl: 'https://invalid.example/',
    rows: [{ label: '山田', value: 98765, spendYen: 7654321 }],
    card: { rank: 1, details: undefined, note: 'private' },
  } };
  const safe = { ...input, spec: {
    eyebrow: 'TOP 5', hideValues: true, avatar: '山田',
    rows: [{ label: '山田', value: 1 }], card: { rank: 1 },
  } };
  assert.equal(await encodeSnapshot(page), await encodeSnapshot(safe));
  const hash = await encodeSnapshot(page);
  assert.deepEqual(plain(await decodeSnapshot(hash)), safe);
});

test('viewer bounds decoding and rejects invalid colors, shapes and unsupported versions', async () => {
  const frame = [2026, 'zh', 0, 2, false];
  assert.equal((await decodeSnapshot(raw([...frame, input.spec]))).spec.title, input.spec.title);
  for (const value of ['#u1.fo!', '#z2.abcd', '#u1.' + 'A'.repeat(2000),
    '#z1.' + deflateSync(' '.repeat(10000)).toString('base64url'),
    raw([2026, 'ja', -1, 0, false, input.spec]), raw([...frame, {}]),
    raw([...frame, { title: 'a', chips: Array(11).fill('A') }]),
    raw([...frame, { title: 'b', big: { value: -1, unit: '天' } }]),
    raw([...frame, { title: 'c', months: { legend: [], bars: Array(12).fill({ won: 3, color: 'url(x)' }) } }]),
  ]) await assert.rejects(decodeSnapshot(value));
});
