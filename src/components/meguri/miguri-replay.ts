// ミーグリ Replay (2026-12-06): the year as a deck of pages, one finding each. Pure data, no DOM.
// Same rules as the 振り返り card: talk time and "会った" count only held tickets (won − 失効) up to today;
// 当選 / 応募 cover the whole year. A page whose data is empty is left out, never shown as 0.
import {
  entryLotteryCounts, isMiguriLotteryResult, laneMembers, lotteryResultCounts, attendedLives, SIGN_MINUTES,
  talkSecondsPerTicket, yearOf, type LiveRecord, type MiguriGroupId, type ReplayEntry,
} from './replay-source.ts';
export type { ReplayEntry } from './replay-source.ts';

export type Ranked = { name: string; value: number };
export type ReplayTime = 'morning' | 'day' | 'night';
export type ReplayStyle = 'one' | 'box' | 'balance';

export type MiguriReplay = {
  year: number;
  group: MiguriGroupId;
  days: number;
  firstDay: string | null;
  lastDay: string | null;
  won: number;
  applied: number;
  rate: number | null;
  lives: number | null;
  signEvents: number;
  topEvent: { title: string; days: number; tickets: number } | null;
  secondEvent: { title: string; days: number } | null;
  topLive: { title: string; count: number } | null;
  online: Ranked[];
  onlineCards: Array<Ranked & { days: number; first: string; last: string; months: number[] }>;
  real: Ranked[];
  /** Minutes per member, rounded; the total is rounded once from the exact sum. */
  talk: Ranked[];
  talkSeconds: Ranked[];
  totalSeconds: number;
  totalMinutes: number;
  venues: Array<{ name: string; days: number; tickets: number }>;
  signed: string[];
  /** Members met this year who held no ticket in any earlier year. Empty when there is no earlier year to compare with. */
  firsts: string[];
  months: Array<{ won: number; top: string | null }>;
  /** Held tickets per 部 number, ascending by 部. */
  slots: Ranked[];
  crush: { name: string; applied: number; won: number; rescued: number | null } | null;
  type: { time: ReplayTime; style: ReplayStyle; share: number; topSlot: number } | null;
  topMember: string | null;
};

export const REPLAY_PAGES = ['intro', 'numbers', 'events', 'online', 'talk', 'real', 'sign', 'first', 'months', 'slots', 'crush', 'venues', 'type', 'outro'] as const;
export type ReplayPage = (typeof REPLAY_PAGES)[number];

const kindOf = (entry: ReplayEntry) => (entry.category === 'サイン会' ? 'sign' : entry.category === 'リアミ' ? 'real' : 'online');
const add = (map: Map<string, number>, key: string, value: number) => map.set(key, (map.get(key) ?? 0) + value);
const ranked = (map: Map<string, number>): Ranked[] =>
  [...map].map(([name, value]) => ({ name, value })).filter((row) => row.value > 0)
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'ja'));
/** Tickets you could attend: the lottery result minus 失効 (never paid). */
const heldOf = (entry: ReplayEntry) => Math.max(0, lotteryResultCounts(entry).won - (entry.lapsedTickets || 0));

function typeOf(heldBySlot: Map<string, number>, members: Ranked[], held: number): MiguriReplay['type'] {
  if (held < 5 || heldBySlot.size < 2 || !members.length) return null;
  // Morning / day / night from the 部 you went to most, so 「第5部」 and 「夜」 never disagree on one page.
  const slots = [...heldBySlot].map(([slot, value]) => [Number(slot), value] as const);
  const maxSlot = Math.max(...slots.map(([slot]) => slot));
  const topSlot = [...slots].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
  // 部1–2 are early even if the viewer never entered the later slots.
  const pos = (topSlot - 1) / Math.max(4, maxSlot - 1);
  const share = members[0].value / held;
  return {
    time: pos < 0.34 ? 'morning' : pos > 0.66 ? 'night' : 'day',
    style: share >= 0.5 ? 'one' : members.length >= 8 ? 'box' : 'balance',
    share,
    topSlot,
  };
}

function signedTicket(entry: ReplayEntry) {
  return kindOf(entry) === 'sign' && entry.status !== 'planned'
    && entryLotteryCounts(entry).won > (entry.lapsedTickets ?? 0);
}

export function buildMiguriReplay({ entries, year, lives, today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Tokyo' }) }: {
  /** Every year's entries: 「はじめて」 compares with earlier years. */
  entries: ReplayEntry[];
  year: number;
  lives: LiveRecord[] | null;
  today?: string;
}): MiguriReplay {
  const valid = entries.filter(({ date }) => yearOf(date) !== null && /^(0[1-9]|1[012])$/.test(date.slice(5, 7)));
  const own = valid.filter((entry) => yearOf(entry.date) === year);
  const results = own.filter(isMiguriLotteryResult);
  let applied = 0, won = 0, seconds = 0;
  const memberApplied = new Map<string, number>(), memberWon = new Map<string, number>(), rescued = new Map<string, number>();
  const online = new Map<string, number>(), real = new Map<string, number>(), talk = new Map<string, number>(), all = new Map<string, number>();
  const groupHeld = new Map<string, number>(), slotHeld = new Map<string, number>();
  const days = new Set<string>();
  const onlineDates = new Map<string, Set<string>>();
  const events = new Map<string, { days: Set<string>; tickets: number }>();
  const venues = new Map<string, { days: Set<string>; tickets: number }>();
  const monthHeld = Array<number>(12).fill(0);
  const monthMember = Array.from({ length: 12 }, () => new Map<string, number>());
  for (const entry of results) {
    const counts = lotteryResultCounts(entry);
    applied += counts.applied;
    won += counts.won;
    const names = laneMembers(entry);
    for (const name of names) {
      add(memberApplied, name, counts.applied);
      add(memberWon, name, counts.won);
      if (entry.rescueWonTickets != null) add(rescued, name, entry.rescueWonTickets);
    }
    const held = heldOf(entry);
    if (held === 0 || entry.date > today) continue;
    const kind = kindOf(entry);
    const month = Number(entry.date.slice(5, 7)) - 1;
    const duration = held * talkSecondsPerTicket(entry);
    days.add(entry.date);
    monthHeld[month] += held;
    for (const name of names) {
      if (kind === 'online') {
        const dates = onlineDates.get(name) ?? new Set<string>();
        dates.add(entry.date);
        onlineDates.set(name, dates);
      }
      add(kind === 'real' ? real : online, name, held);
      add(all, name, held);
      add(monthMember[month], name, held);
      add(talk, name, duration);
      seconds += duration;
    }
    if (entry.group) add(groupHeld, entry.group, held);
    if (entry.slot > 0) add(slotHeld, String(entry.slot), held);
    const title = entry.eventTitle || entry.eventSlug || '';
    if (title) {
      const event = events.get(title) ?? { days: new Set(), tickets: 0 };
      event.days.add(entry.date);
      event.tickets += held;
      events.set(title, event);
    }
    if (kind === 'real' && entry.venue) {
      const venue = venues.get(entry.venue) ?? { days: new Set(), tickets: 0 };
      venue.days.add(entry.date);
      venue.tickets += held;
      venues.set(entry.venue, venue);
    }
  }

  const signedRows = own.filter((entry) => entry.date <= today && signedTicket(entry));
  const signed = [...new Set(signedRows.map((entry) => entry.member))];
  const signingKeys = new Set<string>(), signingDates = new Set<string>();
  for (const entry of signedRows) {
    const event = `${entry.eventSlug || entry.eventTitle || ''}|${entry.date}`;
    const key = `${event}|${entry.member}`;
    if (signingKeys.has(key)) continue;
    signingKeys.add(key);
    signingDates.add(event);
    add(talk, entry.member, SIGN_MINUTES * 60);
    seconds += SIGN_MINUTES * 60;
  }
  const signEvents = signingDates.size;
  const earlier = valid.filter((entry) => (yearOf(entry.date) ?? year) < year && (isMiguriLotteryResult(entry) || signedTicket(entry)));
  const metBefore = new Set(earlier.filter((entry) => signedTicket(entry) || heldOf(entry) > 0).flatMap(laneMembers));
  const met = [...new Set([...ranked(all).map((row) => row.name), ...signed])];
  const firsts = earlier.length ? met.filter((name) => !metBefore.has(name)) : [];

  const eventRows = [...events].map(([title, e]) => ({ title, days: e.days.size, tickets: e.tickets }))
    .sort((a, b) => b.days - a.days || b.tickets - a.tickets || a.title.localeCompare(b.title, 'ja'));
  const attended = lives ? attendedLives(lives, year, today) : null;
  const liveTitles = new Map<string, number>();
  for (const live of attended ?? []) add(liveTitles, live.title, 1);
  const topLive = ranked(liveTitles)[0];

  const crush = [...memberApplied].filter(([, value]) => value >= 10)
    .map(([name, value]) => ({ name, applied: value, won: memberWon.get(name) ?? 0, rescued: rescued.has(name) ? rescued.get(name)! : null }))
    .sort((a, b) => a.won / a.applied - b.won / b.applied || b.applied - a.applied || a.name.localeCompare(b.name, 'ja'))[0] ?? null;
  const members = ranked(all);
  const heldTotal = monthHeld.reduce((sum, value) => sum + value, 0);

  const dates = [...days].sort();
  const talkSeconds = ranked(talk);
  const onlineRows = ranked(online);
  // Rank by held tickets exactly like the chapter. Count a date once across slots.
  const onlineCards = onlineRows.slice(0, 5).map(row => {
    const dates = [...onlineDates.get(row.name)!].sort();
    const months = [...new Set(dates.map(date => Number(date.slice(5, 7))))];
    return { ...row, days: dates.length, first: dates[0], last: dates[dates.length - 1], months };
  });
  return {
    firstDay: dates[0] ?? null, lastDay: dates.at(-1) ?? null,
    year,
    group: (ranked(groupHeld)[0]?.name as MiguriGroupId | undefined) ?? 'sakurazaka',
    days: days.size,
    won,
    applied,
    rate: applied > 0 ? won / applied : null,
    lives: attended ? attended.length : null,
    signEvents,
    topEvent: eventRows[0] ?? null,
    secondEvent: eventRows[1] ? { title: eventRows[1].title, days: eventRows[1].days } : null,
    topLive: topLive ? { title: topLive.name, count: topLive.value } : null,
    online: onlineRows, onlineCards,
    real: ranked(real),
    talkSeconds, totalSeconds: seconds,
    talk: talkSeconds.map((row) => ({ ...row, value: Math.round(row.value / 60) })),
    totalMinutes: Math.round(seconds / 60),
    venues: [...venues].map(([name, v]) => ({ name, days: v.days.size, tickets: v.tickets }))
      .sort((a, b) => b.days - a.days || b.tickets - a.tickets || a.name.localeCompare(b.name, 'ja')),
    signed,
    firsts,
    months: monthMember.map((map, index) => ({ won: monthHeld[index], top: ranked(map)[0]?.name ?? null })),
    slots: [...slotHeld].map(([slot, value]) => ({ name: slot, value })).sort((a, b) => Number(a.name) - Number(b.name)),
    crush,
    type: typeOf(slotHeld, members, heldTotal),
    topMember: members[0]?.name ?? null,
  };
}

/** Pages that have something to show, in deck order. */
export function replayPages(r: MiguriReplay): ReplayPage[] {
  const has: Record<ReplayPage, boolean> = {
    intro: true,
    numbers: r.signEvents > 0 || r.applied > 0 || (r.lives ?? 0) > 0,
    events: Boolean(r.topEvent || r.topLive),
    online: r.online.length > 0,
    talk: r.talk.length > 0,
    real: r.real.length > 0,
    sign: r.signed.length > 0,
    first: r.firsts.length > 0,
    months: r.months.some((month) => month.won > 0),
    slots: r.slots.length >= 2,
    crush: r.crush !== null,
    venues: r.venues.length > 0,
    type: r.type !== null,
    outro: true,
  };
  return REPLAY_PAGES.filter((page) => has[page]);
}

/**
 * 「N月からずっと」 when the top member led every active month from N to the last one, for 3 months or more;
 * otherwise only how many months they led.
 */
export function topMemberStreak(r: MiguriReplay): { from: number | null; months: number } {
  const active = r.months.map((month, index) => ({ ...month, index })).filter((month) => month.won > 0);
  let run = 0;
  while (run < active.length && active[active.length - 1 - run].top === r.topMember) run += 1;
  if (run >= 3) return { from: active[active.length - run].index + 1, months: run };
  return { from: null, months: active.filter((month) => month.top === r.topMember).length };
}
