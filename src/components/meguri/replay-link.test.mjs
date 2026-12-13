import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { decodeSnapshot, decodeStory, encodeSnapshot, encodeStory, linkForSnapshot } from './replay-link.ts';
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


test('whole Replay links retain public charts, colors, languages, and literal text, with no hidden amounts', async () => {
  for (const lang of ['zh', 'ja']) {
    const ramp = REPLAY_GROUPS.sakurazaka;
    const chapters = [
      { key: 'intro', scene: 'deep', spec: { eyebrow: '2026', title: 'ミーグリ ~A ~~Z ~ 🌸', xl: true } },
      { key: 'online', scene: 'mid', spec: { eyebrow: 'Online', rows: [{ label: '第2部', value: 1 }], hideValues: true } },
      { key: 'sign', scene: 'mid', spec: { eyebrow: '今年参加的签名会', big: { value: 1, unit: '场' }, chips: ['A', 'B'] } },
      { key: 'months', scene: 'paper', spec: { eyebrow: '月別', months: {
        bars: Array.from({ length: 12 }, (_, i) => ({ won: i, color: ramp.mid })),
        legend: [{ name: 'A', color: ramp.deep }, { name: '其他', color: '#ffffff' }],
      } } },
      { key: 'outro', scene: 'deep', spec: { title: '结束', tiles: [{ label: '签名会', value: 1, unit: '场' }] } },
    ];
    const page = { ramp, lang, year: 2026, chapters };
    const hash = await encodeStory(page);
    assert.deepEqual(plain(await decodeStory(hash)), page);
    const unsafe = structuredClone(page);
    unsafe.chapters[1].spec.rows[0].value = 123456;
    unsafe.chapters[1].spec.entries = [{ note: 'not shareable' }];
    assert.equal(await encodeStory(unsafe), hash);
    await assert.rejects(decodeSnapshot(hash));
  }
});

test('public player rejects invalid sequences, too many chapters and decompression overflow', async () => {
  const pack = pages => '#u2.' + Buffer.from(JSON.stringify([2026, 'zh', 0, pages])).toString('base64url');
  const start = [0, 0, 'Intro'], end = [13, 1, 'End'];
  for (const pages of [[], [start], [end, start], [start, start, end], [start, [3, 9, 'x'], end],
    [start, [9, 1, 'x', null, null, null, []], end], Array(15).fill(start)]) {
    await assert.rejects(decodeStory(pack(pages)));
  }
  await assert.rejects(decodeStory('#z2.' + deflateSync(' '.repeat(18000)).toString('base64url')));
});
