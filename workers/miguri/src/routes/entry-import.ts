import type { Env } from '../types.ts';
import { getAuthUserId } from './preferences.ts';
import { error, success } from '../utils/response.ts';
import { syncMiguriEntriesToGoogleCalendar } from './google-calendar.ts';

export const MIGURI_IMPORT_SOURCES = ['fortunemusic', 'fortunemeets'] as const;
export const MIGURI_IMPORT_CATEGORIES = ['個別ミーグリ', '全国ミーグリ', 'リアミ', 'サイン会', 'その他'] as const;
export const MIGURI_IMPORT_MAX_RECORDS = 500;

export type MiguriImportSource = (typeof MIGURI_IMPORT_SOURCES)[number];
export type MiguriImportCategory = (typeof MIGURI_IMPORT_CATEGORIES)[number];
export type MiguriImportGroup = 'nogizaka' | 'hinatazaka' | 'sakurazaka';

export type MiguriImportRecord = {
  source: MiguriImportSource;
  sourceKey: string;
  category: MiguriImportCategory;
  member: string;
  date: string;
  slot: number;
  appliedTickets: number;
  wonTickets: number;
  paidTickets: number;
  unitPriceYen: number;
  spendYen: number;
  signLots: number;
  applicationRound: string;
  sourceSyncedAt: string;
  eventSlug: string;
  title: string;
  venue: string;
  group: MiguriImportGroup | null;
  resultStatus?: 'pending' | 'won' | 'lost' | 'paid';
  /** Meets 保障 applications (R serials) and their wins; null when the extension did not send them. */
  rescueTickets: number | null;
  rescueWonTickets: number | null;
};

export type NormalizedImportRecord = MiguriImportRecord & {
  tickets: number;
  status: 'planned' | 'won' | 'lost' | 'paid';
  resultStatus: 'pending' | 'won' | 'lost' | 'paid';
  musicChecked?: boolean;
  /** Explicitly cancelled or lapsed. A missing holding alone does not prove cancellation. */
  lapsedTickets: number;
};

// The extension keeps the original base36 slot hash, followed by a per-account, per-slot SHA-256.
const SCOPED_MEETS = /^(fortunemeets:[a-z0-9]{2,14}):m2:[0-9a-f]{64}$/;
const LEGACY_MEETS = /^fortunemeets:[a-z0-9]{2,14}$/;
const GROUPS: MiguriImportGroup[] = ['nogizaka', 'hinatazaka', 'sakurazaka'];
const MAX_TEXT_LENGTH = 200;
const MAX_TICKETS = 999;
const MAX_SLOT = 99;
const MAX_UNIT_PRICE_YEN = 100_000;
const MAX_SPEND_YEN = 100_000_000;
const QUERY_CHUNK_SIZE = 80;
const WRITE_CHUNK_SIZE = 50;

function normalizeMemberName(name: string): string {
  return name.replace(/[\s\u3000]+/g, '').trim();
}

function normalizeText(value: unknown, maxLength = MAX_TEXT_LENGTH): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.replace(/[\s\u3000]+/g, ' ').trim();
  if (normalized.length > maxLength) return null;
  return normalized;
}

function normalizeCount(value: unknown): number | null {
  const count = Number(value);
  if (!Number.isInteger(count) || count < 0 || count > MAX_TICKETS) return null;
  return count;
}

function normalizeMoney(value: unknown, max: number): number | null {
  const amount = Number(value);
  if (!Number.isInteger(amount) || amount < 0 || amount > max) return null;
  return amount;
}

function normalizeIsoTimestamp(value: unknown): string | null {
  if (value === '') return '';
  const text = normalizeText(value, 40);
  if (text === null) return null;
  if (!text) return '';
  const parsed = Date.parse(text);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (year < 2015 || year > 2100) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

function chunk<T>(values: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < values.length; index += size) {
    chunks.push(values.slice(index, index + size));
  }
  return chunks;
}

export function normalizeImportRecord(input: unknown): NormalizedImportRecord | null {
  if (!input || typeof input !== 'object') return null;
  let raw = input as Record<string, unknown>;

  if (!MIGURI_IMPORT_SOURCES.includes(raw.source as MiguriImportSource)) return null;
  const source = raw.source as MiguriImportSource;

  const rawSourceKey = normalizeText(raw.sourceKey, 160);
  if (!rawSourceKey || !/^[\w:./|@+-]+$/.test(rawSourceKey)) return null;
  const sourceKey = rawSourceKey.startsWith(`${source}:`)
    ? rawSourceKey
    : `${source}:${rawSourceKey}`;

  if (source === 'fortunemeets' && sourceKey.includes(':m2:') && !SCOPED_MEETS.test(sourceKey)) return null;

  if (typeof raw.member !== 'string') return null;
  const member = normalizeMemberName(raw.member);
  if (!member || member.length > 60) return null;

  const date = normalizeText(raw.date, 10);
  if (!date || !isIsoDate(date)) return null;

  const slot = Number(raw.slot ?? 0);
  if (!Number.isInteger(slot) || slot < 0 || slot > MAX_SLOT) return null;

  const appliedTickets = normalizeCount(raw.appliedTickets);
  let wonTickets = normalizeCount(raw.wonTickets);
  const paidTickets = normalizeCount(raw.paidTickets);
  const signLots = normalizeCount(raw.signLots ?? 0);
  const unitPriceYen = normalizeMoney(raw.unitPriceYen ?? 0, MAX_UNIT_PRICE_YEN);
  let spendYen = normalizeMoney(raw.spendYen ?? 0, MAX_SPEND_YEN);
  if (
    appliedTickets === null
    || wonTickets === null
    || paidTickets === null
    || signLots === null
    || unitPriceYen === null
    || spendYen === null
  ) return null;

  // 失効 page: the whole application is void (手続き期限切れキャンセル) yet the page still lists the original 当選数.
  // The extension sends wonTickets=0 for it; lotteryWon is the lottery result. Keep that result for 当選率, but every
  // one of those tickets is lapsed: nothing was paid, nothing can be attended.
  let lapsedTickets = 0;
  if (source === 'fortunemusic' && raw.lotteryReviewRequired === true) {
    const shown = normalizeCount(raw.lotteryWon);
    if (shown !== null && shown <= appliedTickets) {
      wonTickets = shown;
      lapsedTickets = shown;
      spendYen = 0;
      raw = { ...raw, resultStatus: shown > 0 ? 'won' : 'lost' };
    }
  }

  if (source === 'fortunemusic') {
    if (raw.musicCancelledTickets !== undefined) {
      const cancelled = normalizeCount(raw.musicCancelledTickets);
      if (cancelled === null || raw.musicChecked !== true) return null;
      lapsedTickets = Math.max(lapsedTickets, cancelled);
    }
    if (paidTickets + lapsedTickets > wonTickets || (raw.resultStatus === 'pending' && paidTickets)) return null;
    // The pre-1.1.29 client sent a forecast for every win. Never persist it as money paid.
    spendYen = paidTickets * 1200;
    if (paidTickets) raw = { ...raw, resultStatus: 'paid' };
  }

  const category = MIGURI_IMPORT_CATEGORIES.includes(raw.category as MiguriImportCategory)
    ? (raw.category as MiguriImportCategory)
    : 'その他';
  const tickets = category === 'サイン会' && signLots > 0
    ? signLots
    : source === 'fortunemeets'
      ? wonTickets || appliedTickets
      : paidTickets || wonTickets || appliedTickets;
  if (tickets <= 0) return null;

  const inferredResultStatus = paidTickets > 0
    ? 'paid'
    : wonTickets > 0
      ? 'won'
      : 'pending';
  const resultStatus = raw.resultStatus === undefined
    ? inferredResultStatus
    : ['pending', 'won', 'lost', 'paid'].includes(`${raw.resultStatus}`)
      ? raw.resultStatus as NormalizedImportRecord['resultStatus']
      : null;
  if (!resultStatus) return null;

  const group = GROUPS.includes(raw.group as MiguriImportGroup)
    ? (raw.group as MiguriImportGroup)
    : null;
  const eventSlug = normalizeText(raw.eventSlug ?? '', 80);
  const title = normalizeText(raw.title ?? '');
  const venue = normalizeText(raw.venue ?? '', 80);
  const applicationRound = normalizeText(raw.applicationRound ?? '', 40);
  const sourceSyncedAt = normalizeIsoTimestamp(raw.sourceSyncedAt ?? '');
  if (
    eventSlug === null
    || title === null
    || venue === null
    || applicationRound === null
    || sourceSyncedAt === null
  ) return null;
  if (eventSlug && !/^[\w-]+$/.test(eventSlug)) return null;

  // Optional and lenient: a bad 保障 count is dropped (null = unknown), it never rejects the record.
  const rescueTickets = raw.rescueTickets == null ? null : normalizeCount(raw.rescueTickets);
  const rescue = rescueTickets !== null && rescueTickets <= appliedTickets ? rescueTickets : null;
  const rescueWon = rescue === null || raw.rescueWonTickets == null ? null : normalizeCount(raw.rescueWonTickets);

  return {
    source,
    sourceKey,
    category,
    member,
    date,
    slot,
    appliedTickets,
    wonTickets,
    paidTickets,
    unitPriceYen,
    spendYen,
    signLots,
    applicationRound,
    sourceSyncedAt,
    tickets,
    status: resultStatus === 'pending' ? 'planned' : resultStatus,
    resultStatus,
    eventSlug,
    title,
    venue,
    group,
    rescueTickets: rescue,
    rescueWonTickets: rescueWon !== null && rescue !== null && rescueWon <= Math.min(rescue, wonTickets) ? rescueWon : null,
    lapsedTickets,
    ...(source === 'fortunemusic' && raw.musicChecked === true ? {musicChecked:true} : {}),
  };
}

export function normalizeImportRecords(input: unknown): {
  records: NormalizedImportRecord[];
  invalidIndexes: number[];
  duplicateCount: number;
} {
  if (!Array.isArray(input)) {
    return { records: [], invalidIndexes: [], duplicateCount: 0 };
  }

  const deduped = new Map<string, NormalizedImportRecord>();
  const invalidIndexes: number[] = [];
  let duplicateCount = 0;

  input.forEach((item, index) => {
    const record = normalizeImportRecord(item);
    if (!record) {
      invalidIndexes.push(index);
      return;
    }
    if (deduped.has(record.sourceKey)) duplicateCount += 1;
    deduped.set(record.sourceKey, record);
  });

  return {
    records: Array.from(deduped.values()),
    invalidIndexes,
    duplicateCount,
  };
}

function nanoid(size = 12): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let id = '';
  const bytes = crypto.getRandomValues(new Uint8Array(size));
  for (const byte of bytes) id += chars[byte % chars.length];
  return id;
}

async function findExistingSourceKeys(
  env: Env,
  userId: string,
  sourceKeys: string[],
): Promise<Set<string>> {
  const found = new Set<string>();
  for (const sourceKeyChunk of chunk(sourceKeys, QUERY_CHUNK_SIZE)) {
    const placeholders = sourceKeyChunk.map(() => '?').join(', ');
    const rows = await env.MIGURI_DB.prepare(`
      SELECT source_key
      FROM miguri_user_entries
      WHERE user_id = ? AND source_key IN (${placeholders})
    `).bind(userId, ...sourceKeyChunk).all<{ source_key: string }>();
    for (const row of rows.results || []) found.add(row.source_key);
  }
  return found;
}

async function findKnownEventSlugs(
  env: Env,
  requestedSlugs: string[],
): Promise<Set<string>> {
  const known = new Set<string>();
  for (const slugChunk of chunk(requestedSlugs, QUERY_CHUNK_SIZE)) {
    const placeholders = slugChunk.map(() => '?').join(', ');
    const rows = await env.MIGURI_DB.prepare(
      `SELECT slug FROM miguri_events WHERE slug IN (${placeholders})`,
    ).bind(...slugChunk).all<{ slug: string }>();
    for (const row of rows.results || []) known.add(row.slug);
  }
  return known;
}

async function resolveImportEventSlugs(
  env: Env,
  records: NormalizedImportRecord[],
): Promise<Map<string, string>> {
  const resolved = new Map<string, string>();
  const requestedSlugs = Array.from(new Set(
    records.map((record) => record.eventSlug).filter(Boolean),
  ));
  const knownEventSlugs = await findKnownEventSlugs(env, requestedSlugs);
  for (const record of records) {
    if (knownEventSlugs.has(record.eventSlug)) {
      resolved.set(record.sourceKey, record.eventSlug);
    }
  }

  const inferable = records.filter((record) => (
    !resolved.has(record.sourceKey)
    && record.source === 'fortunemusic'
    && record.category === '個別ミーグリ'
    && record.group
    && record.slot > 0
  ));
  if (inferable.length === 0) return resolved;

  const groups = Array.from(new Set(inferable.map((record) => record.group!)));
  const dates = Array.from(new Set(inferable.map((record) => record.date)));
  const candidates = new Map<string, Set<string>>();
  for (const dateChunk of chunk(dates, QUERY_CHUNK_SIZE - groups.length)) {
    const groupPlaceholders = groups.map(() => '?').join(', ');
    const datePlaceholders = dateChunk.map(() => '?').join(', ');
    const rows = await env.MIGURI_DB.prepare(`
      SELECT DISTINCT e.slug, e.group_id, sm.event_date, sm.slot_number, sm.member_name
      FROM miguri_events e
      JOIN miguri_slot_members sm ON sm.event_slug = e.slug
      WHERE e.group_id IN (${groupPlaceholders})
        AND sm.event_date IN (${datePlaceholders})
    `).bind(...groups, ...dateChunk).all<{
      slug: string;
      group_id: MiguriImportGroup;
      event_date: string;
      slot_number: number;
      member_name: string;
    }>();
    for (const row of rows.results || []) {
      const key = `${row.group_id}|${row.event_date}|${row.slot_number}|${normalizeMemberName(row.member_name)}`;
      if (!candidates.has(key)) candidates.set(key, new Set());
      candidates.get(key)!.add(row.slug);
    }
  }

  for (const record of inferable) {
    const key = `${record.group}|${record.date}|${record.slot}|${record.member}`;
    const matches = candidates.get(key);
    if (matches?.size === 1) resolved.set(record.sourceKey, matches.values().next().value!);
  }
  return resolved;
}

async function loadImportedEntries(
  env: Env,
  userId: string,
  sourceKeys: string[],
) {
  const entries: unknown[] = [];
  for (const sourceKeyChunk of chunk(sourceKeys, QUERY_CHUNK_SIZE)) {
    const placeholders = sourceKeyChunk.map(() => '?').join(', ');
    const rows = await env.MIGURI_DB.prepare(`
      SELECT e.id, e.event_slug, e.member_name, e.event_date, e.slot_number, e.tickets, e.status,
             e.source, e.source_key, e.category, e.venue,
             e.applied_tickets, e.won_tickets, e.paid_tickets, e.lapsed_tickets,
             e.rescue_tickets, e.rescue_won_tickets,
             e.unit_price_yen, e.spend_yen, e.sign_lots,
             e.application_round, e.source_synced_at,
             COALESCE(m.title, e.import_title) AS event_title,
             COALESCE(m.group_id, e.import_group) AS group_id,
             s.start_time, s.end_time
      FROM miguri_user_entries e
      LEFT JOIN miguri_events m ON m.slug = e.event_slug
      LEFT JOIN miguri_event_slots s
        ON s.event_slug = e.event_slug
       AND s.event_date = e.event_date
       AND s.slot_number = e.slot_number
      WHERE e.user_id = ? AND e.source_key IN (${placeholders})
      ORDER BY e.event_date, e.slot_number, e.member_name
    `).bind(userId, ...sourceKeyChunk).all<any>();

    entries.push(...(rows.results || []).map((row) => ({
      id: row.id,
      eventSlug: row.event_slug,
      eventTitle: row.event_title,
      group: row.group_id,
      member: row.member_name,
      date: row.event_date,
      slot: row.slot_number,
      tickets: row.tickets,
      status: row.status,
      startTime: row.start_time,
      endTime: row.end_time,
      source: row.source,
      sourceKey: row.source_key,
      category: row.category,
      venue: row.venue,
      appliedTickets: row.applied_tickets,
      wonTickets: row.won_tickets,
      paidTickets: row.paid_tickets,
      lapsedTickets: row.lapsed_tickets ?? 0,
      rescueTickets: row.rescue_tickets ?? null,
      rescueWonTickets: row.rescue_won_tickets ?? null,
      unitPriceYen: row.unit_price_yen ?? 0,
      spendYen: row.spend_yen ?? 0,
      signLots: row.sign_lots ?? 0,
      applicationRound: row.application_round || null,
      sourceSyncedAt: row.source_synced_at || null,
    })));
  }
  return entries;
}

// 失効: the official Music history drops unpaid wins, so re-reading the same application shows fewer won
// tickets with the same applied count (a lottery result never shrinks). Keep won_tickets (the lottery result used
// by 当選率) and record the difference as lapsed_tickets; held = won - lapsed. SQLite evaluates every SET
// expression against the old row, so the CASEs all see the saved values.
const LAPSED_SQL = `excluded.source = 'fortunemusic'
      AND excluded.applied_tickets = miguri_user_entries.applied_tickets
      AND excluded.won_tickets < miguri_user_entries.won_tickets`;
function upsertEntrySql(legacy: boolean, checked = false) {
  // A legacy client racing the first migration must not recreate the unscoped row.
  const guard = legacy ? `WHERE NOT EXISTS (
      SELECT 1 FROM miguri_user_entries
      WHERE user_id = ? AND source_key >= ? AND source_key < ?
    )` : 'WHERE 1';
  return `
    INSERT INTO miguri_user_entries (
      id, user_id, event_slug, member_name, event_date, slot_number, tickets, status,
      source, source_key, category, venue, import_title, import_group,
      applied_tickets, won_tickets, paid_tickets,
      unit_price_yen, spend_yen, sign_lots, application_round, source_synced_at,
      rescue_tickets, rescue_won_tickets, lapsed_tickets
    )
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    ${guard}
    ON CONFLICT(user_id, source_key) WHERE source_key IS NOT NULL DO UPDATE SET
      event_slug = excluded.event_slug,
      member_name = excluded.member_name,
      event_date = excluded.event_date,
      slot_number = excluded.slot_number,
      tickets = CASE WHEN ${LAPSED_SQL} THEN miguri_user_entries.tickets ELSE excluded.tickets END,
      status = CASE WHEN ${LAPSED_SQL} THEN miguri_user_entries.status ELSE excluded.status END,
      source = excluded.source,
      category = excluded.category,
      venue = excluded.venue,
      import_title = excluded.import_title,
      import_group = excluded.import_group,
      applied_tickets = excluded.applied_tickets,
      won_tickets = CASE WHEN ${LAPSED_SQL} THEN miguri_user_entries.won_tickets ELSE excluded.won_tickets END,
      lapsed_tickets = CASE WHEN ${LAPSED_SQL} THEN miguri_user_entries.won_tickets - excluded.won_tickets + excluded.lapsed_tickets ELSE excluded.lapsed_tickets END,
      paid_tickets = excluded.paid_tickets,
      unit_price_yen = excluded.unit_price_yen,
      spend_yen = excluded.spend_yen,
      sign_lots = excluded.sign_lots,
      application_round = excluded.application_round,
      source_synced_at = excluded.source_synced_at,
      -- A sync from an extension without 保障 counts keeps the last known ones instead of erasing them.
      rescue_tickets = CASE WHEN excluded.rescue_tickets IS NULL THEN miguri_user_entries.rescue_tickets ELSE excluded.rescue_tickets END,
      rescue_won_tickets = CASE WHEN excluded.rescue_tickets IS NULL THEN miguri_user_entries.rescue_won_tickets ELSE excluded.rescue_won_tickets END,
      updated_at = datetime('now')
    -- Never let a legacy extension / missing page erase evidence from a successful check.
    ${checked ? '' : `WHERE excluded.source <> 'fortunemusic'
      OR excluded.lapsed_tickets > 0 OR excluded.paid_tickets > 0
      OR (miguri_user_entries.paid_tickets = 0 AND miguri_user_entries.lapsed_tickets = 0
          AND (miguri_user_entries.spend_yen = 0 OR excluded.won_tickets <> miguri_user_entries.won_tickets
             OR excluded.applied_tickets <> miguri_user_entries.applied_tickets))`}
  `;
}
export const UPSERT_CHECKED_MUSIC_SQL = upsertEntrySql(false, true);
export const UPSERT_ENTRY_SQL = upsertEntrySql(false);
const UPSERT_LEGACY_SQL = upsertEntrySql(true);

// The old row had no owner within Meets. The first re-sync claims it in place so
// local notes, the row ID and calendar references survive. Later accounts insert their own rows.
const CLAIM_MEETS_SQL = `
  UPDATE miguri_user_entries SET source_key = ?
  WHERE user_id = ? AND source = 'fortunemeets' AND source_key = ?
    AND NOT EXISTS (SELECT 1 FROM miguri_user_entries WHERE user_id = ? AND source_key = ?)
`;
const OLD_CLIENT_ERROR = 'Meets 已启用多账号同步，请更新至扩展 v1.1.24 或以上后重试。';

export async function handleImportMiguriEntries(req: Request, env: Env): Promise<Response> {
  const userId = await getAuthUserId(req, env);
  if (!userId) return error('需要登录 46log 后才能自动保存', 401);

  let body: { records?: unknown };
  try {
    body = await req.json();
  } catch {
    return error('无效的请求体', 400);
  }

  if (!body || !Array.isArray(body.records)) return error('缺少 records', 400);
  if (body.records.length === 0) return error('没有可导入的记录', 400);
  if (body.records.length > MIGURI_IMPORT_MAX_RECORDS) return error('单次导入记录过多', 413);

  const { records, invalidIndexes, duplicateCount } = normalizeImportRecords(body.records);
  if (invalidIndexes.length > 0) {
    return error(`第 ${invalidIndexes.slice(0, 5).map((index) => index + 1).join('、')} 条记录格式无效`, 400);
  }

  const sourceKeys = records.map((record) => record.sourceKey);
  const hasLegacy = sourceKeys.some(key => LEGACY_MEETS.test(key));
  if (hasLegacy) {
    const upgraded = sourceKeys.some(key => SCOPED_MEETS.test(key)) || await env.MIGURI_DB.prepare(`
      SELECT 1 FROM miguri_user_entries WHERE user_id = ? AND source_key GLOB 'fortunemeets:*:m2:*' LIMIT 1
    `).bind(userId).first();
    if (upgraded) return error(OLD_CLIENT_ERROR, 409);
  }
  const existingKeys = await findExistingSourceKeys(env, userId, sourceKeys);
  const resolvedEventSlugs = await resolveImportEventSlugs(env, records);

  const upsert = (record: NormalizedImportRecord) => {
    const key = record.sourceKey;
    const legacy = LEGACY_MEETS.test(key);
    return env.MIGURI_DB.prepare(legacy ? UPSERT_LEGACY_SQL : record.musicChecked ? UPSERT_CHECKED_MUSIC_SQL : UPSERT_ENTRY_SQL).bind(
      nanoid(),
      userId,
      resolvedEventSlugs.get(record.sourceKey) || '',
      record.member,
      record.date,
      record.slot,
      record.tickets,
      record.status,
      record.source,
      record.sourceKey,
      record.category,
      record.venue,
      record.title,
      record.group,
      record.appliedTickets,
      record.wonTickets,
      record.paidTickets,
      record.unitPriceYen,
      record.spendYen,
      record.signLots,
      record.applicationRound,
      record.sourceSyncedAt,
      record.rescueTickets,
      record.rescueWonTickets,
      record.lapsedTickets,
      ...(legacy ? [userId, key + ':m2:', key + ':m2;'] : []),
    );
  };

  for (const group of chunk(records, WRITE_CHUNK_SIZE)) {
    const statements = [];
    const claims = new Map<number, string>();
    for (const record of group) {
      const key = record.sourceKey;
      const base = SCOPED_MEETS.exec(key)?.[1];
      if (base && !existingKeys.has(key)) {
        claims.set(statements.length, key);
        statements.push(env.MIGURI_DB.prepare(CLAIM_MEETS_SQL).bind(key, userId, base, userId, key));
      }
      statements.push(upsert(record));
    }
    // Each claim and its upsert must be in the same D1 transaction.
    const results = await env.MIGURI_DB.batch(statements);
    for (const [index, key] of claims) {
      if (results[index].meta.changes) existingKeys.add(key);
    }
  }

  const entries = await loadImportedEntries(env, userId, sourceKeys);
  if (hasLegacy && entries.length !== records.length) return error(OLD_CLIENT_ERROR, 409);
  const affectedIds = entries.map((entry: any) => entry.id);
  try {
    await syncMiguriEntriesToGoogleCalendar(env, userId, affectedIds);
  } catch (err) {
    console.error('[Miguri] Google Calendar sync failed after import:', err);
  }

  return success({
    data: {
      entries,
      imported: entries.length,
      created: records.filter((record) => !existingKeys.has(record.sourceKey)).length,
      updated: records.filter((record) => existingKeys.has(record.sourceKey)).length,
      duplicates: duplicateCount,
    },
  });
}
