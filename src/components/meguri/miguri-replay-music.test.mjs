import assert from 'node:assert/strict';
import test from 'node:test';
import { musicWindow, pickReplaySong } from './miguri-replay-music.ts';

test('one draw per export from the two instrumental masters belonging to the Replay group', () => {
  const pools = {
    nogizaka: ['nogi_sama_keys', 'nogi_girls_keys'],
    sakurazaka: ['saku_jigou', 'saku_must'],
    hinatazaka: ['hina_cliff', 'hina_jump'],
  };
  for (const [group, songs] of Object.entries(pools)) {
    for (const value of [0, 0.499, 0.5, 0.999]) {
      let calls = 0;
      const song = pickReplaySong(group, () => { calls++; return value; });
      assert.equal(calls, 1);
      assert.equal(song.file, songs[Number(value >= 0.5)]);
      assert.ok(song.clipStart > 0 && song.clipStart + 6 < 45.5);
    }
  }
});

test('clips use the hook, full and shortened decks use the beginning, all fade without mutating the source', () => {
  const src = Float32Array.from({ length: 4550 }, (_, i) => i + 1);
  for (const [duration, start] of [[6, 2.56], [32.7, 0], [45.5, 0]]) {
    const window = musicWindow(src, 100, duration, start);
    assert.equal(window.length, Math.round(100 * duration));
    assert.equal(window[0], 0);
    assert.equal(window[120], src[Math.round(100 * start) + 120]);
    assert.equal(window.at(-1), 0);
    assert.ok(window.at(-2) < window.at(-3));
  }
  assert.equal(src[0], 1);
  assert.equal(src.at(-1), 4550);
});
