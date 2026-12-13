import { ticketPrices } from './live-ticket-prices.ts';
import type { EventHistoryRecord } from './event-attendance.ts';
import { parseSakamichiEventId } from './sakamichi-event-id.ts';

type Mark = Pick<EventHistoryRecord, 'id' | 'grp' | 'date' | 'title' | 'cost'>;
type Price = { yen: number; url: string };
export type TicketCost =
  | { kind: 'recorded'; yen: number }
  | { kind: 'estimate'; yen: number; url: string }
  | { kind: 'unknown' };
export interface LiveTicketSummary {
  asOf: string;
  recorded: number; recordedYen: number;
  estimated: number; estimatedYen: number;
  unknown: number;
}

const byId = new Map<string, Price>();
for (const [yen, url, ids] of ticketPrices) {
  for (const id of ids) byId.set(id, { yen, url });
}

// History stores a title snapshot, not the schedule's kind. Only use the title to flag
// an unpriced concert for review, never to infer a price from a similarly named tour.
const notConcert = /ミーグリ|ミート|握手|サイン会|リアミ|Meet|オンライン|生配信|配信限定|ライブ配信|配信ライブ|ライブビューイング|生中継|上映|放送|発売|DVD|Blu.?ray|記者会見|前夜祭|ミニライブ/i;
const concert = /ライブ|コンサート|ツアー|卒業セレモニー|ひな誕祭|ひなくり|ひなたフェス|おもてなし会|\b(live|concert|tour|showcase)\b/i;

export function liveTicket(mark: Mark, today: string): TicketCost | null {
  if (mark.date > today || !mark.id.endsWith(':' + mark.date) || parseSakamichiEventId(mark.id)?.grp !== mark.grp) return null;
  const price = byId.get(mark.id);
  if (!price && (notConcert.test(mark.title) || !concert.test(mark.title))) return null;
  if (mark.cost.ticket !== undefined) return { kind: 'recorded', yen: mark.cost.ticket };
  return price ? { kind: 'estimate', ...price } : { kind: 'unknown' };
}

export function summarizeLiveTickets(marks: Mark[], asOf: string): LiveTicketSummary {
  const total: LiveTicketSummary = { asOf, recorded: 0, recordedYen: 0, estimated: 0, estimatedYen: 0, unknown: 0 };
  for (const mark of new Map(marks.map(m => [m.id, m])).values()) {
    const ticket = liveTicket(mark, asOf);
    if (!ticket) continue;
    if (ticket.kind === 'recorded') { total.recorded++; total.recordedYen += ticket.yen; }
    else if (ticket.kind === 'estimate') { total.estimated++; total.estimatedYen += ticket.yen; }
    else total.unknown++;
  }
  return total;
}

// Only the current page may be in memory when a memo is edited.
export function updateLiveTickets(total: LiveTicketSummary, before: Mark, after: Mark): LiveTicketSummary {
  const old = summarizeLiveTickets([before], total.asOf);
  const next = summarizeLiveTickets([after], total.asOf);
  const result = { ...total };
  for (const key of ['recorded', 'recordedYen', 'estimated', 'estimatedYen', 'unknown'] as const) {
    result[key] += next[key] - old[key];
  }
  return result;
}
