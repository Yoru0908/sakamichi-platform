import type { MiguriGroupId } from './replay-source';

export type ReplaySong = { file: string; title: string; clipStart: number };

// Each master is one uninterrupted 45.5 s instrumental. For six-second exports start on the hook.
const music: Record<MiguriGroupId, [ReplaySong, ReplaySong]> = {
  nogizaka: [
    { file: 'nogi_sama_keys', title: 'おひとりさま天国', clipStart: 14.72 },
    { file: 'nogi_girls_keys', title: 'ガールズルール', clipStart: 18.07 },
  ],
  sakurazaka: [
    { file: 'saku_jigou', title: '自業自得', clipStart: 2.56 },
    { file: 'saku_must', title: '愛MUST BE', clipStart: 11.28 },
  ],
  hinatazaka: [
    { file: 'hina_cliff', title: 'クリフハンガー', clipStart: 1.98 },
    { file: 'hina_jump', title: 'Second Jump', clipStart: 10.45 },
  ],
};

export function pickReplaySong(group: MiguriGroupId, random = Math.random): ReplaySong {
  return music[group][random() < 0.5 ? 0 : 1];
}

// Cut to the actual frame count, including decks with missing chapters. Never loop or change songs.
export function musicWindow(channel: Float32Array, rate: number, seconds: number, start: number) {
  const from = Math.round(start * rate);
  const samples = channel.slice(from, from + Math.round(seconds * rate));
  const attack = Math.min(Math.round(rate * 0.04), samples.length);
  const release = Math.min(Math.round(rate * (start ? 0.48 : 1.1)), samples.length);
  for (let i = 0; i < attack; i++) samples[i] *= i / attack;
  for (let i = 0; i < release; i++) samples[samples.length - 1 - i] *= i / release;
  return samples;
}
