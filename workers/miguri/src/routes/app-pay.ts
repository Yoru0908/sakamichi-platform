import type { Env } from '../types.ts';
import { getAuthUserId } from './preferences.ts';
import { json } from '../utils/response.ts';

const games = new Set(['sakukoi','hinakoi','unisonair','nogikoi','nogifes','nogifra']);
const shops = new Set(['saku_goods','hina_goods','nogi_goods','saku_fc','hina_fc','sakucolle']);
type Ledger = 'app-pay' | 'shop';
type Receipt = { key: string; game?: string; source?: string; day: string; yen: number };

function valid(row: Receipt, ledger: Ledger) {
  if (!row || typeof row !== 'object' || Object.keys(row).length !== 4 ||
      typeof row.key !== 'string' || !/^[a-f0-9]{64}$/.test(row.key) || !(ledger === 'shop'
        ? typeof row.source === 'string' && shops.has(row.source)
        : typeof row.game === 'string' && games.has(row.game)) ||
      !Number.isSafeInteger(row.yen) || row.yen <= 0 || row.yen > 10000000 ||
      typeof row.day !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(row.day)) return false;
  const date = Date.parse(row.day);
  return Number.isFinite(date) && new Date(date).toISOString().slice(0, 10) === row.day && date <= Date.now() + 9*3600000;
}

async function ownerFor(id: string, ledger: Ledger) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ledger + ':owner:' + id));
  return Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2, '0')).join('');
}

function reply(status: number, data: unknown) {
  return json(status === 200 ? { success: true, data } : { success: false, error: data }, status,
    { 'Cache-Control': 'private, no-store' });
}

export const handleAppPay = (req: Request, env: Env) => handleReceipts(req, env, 'app-pay');
export const handleShop = (req: Request, env: Env) => handleReceipts(req, env, 'shop');

async function handleReceipts(req: Request, env: Env, ledger: Ledger) {
  // Identifiers are fixed by route, never taken from request fields.
  const table = ledger === 'shop' ? 'miguri_shop' : 'miguri_app_pay';
  const field = ledger === 'shop' ? 'source' : 'game';
  const conflict = ledger === 'shop' ? 'user_id,source,order_key' : 'user_id,order_key';
  const id = await getAuthUserId(req, env);
  if (!id) return reply(401, 'login_required');
  const db = env.MIGURI_DB;
  // Bind the preview to the signed-in account even if cookies change before confirmation.
  const owner = await ownerFor(id, ledger);
  if (req.method === 'GET') {
    const rows = await db.prepare(`SELECT substr(purchased_on, 1, 4) AS year, ${field}, COUNT(*) AS count, SUM(yen) AS yen
      FROM ${table} WHERE user_id = ? GROUP BY year, ${field} ORDER BY year DESC, yen DESC`).bind(id).all();
    return reply(200, { owner, totals: rows.results });
  }
  if (req.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return reply(415, 'json_required');
  if (Number(req.headers.get('content-length')) > 800000) return reply(413, 'too_large');
  const body = await req.json<{owner?: string; records?: Receipt[]}>().catch(() => null);
  if (body?.owner !== owner) return reply(409, 'account_changed');
  if (req.method === 'DELETE') {
    await db.prepare(`DELETE FROM ${table} WHERE user_id = ?`).bind(id).run();
    return reply(200, { cleared: true });
  }
  const rows = body.records;
  if (!Array.isArray(rows) || !rows.length || rows.length > 5000 || !rows.every(row => valid(row, ledger)) ||
      new Set(rows.map(row => row.key)).size !== rows.length) return reply(400, 'invalid_receipts');
  // One atomic statement using bound JSON. Re-reading never adds the same purchase twice.
  const result = await db.prepare(`INSERT INTO ${table} (user_id,order_key,${field},purchased_on,yen)
    SELECT ?, value->>'$.key',value->>'$.${field}',value->>'$.day',value->>'$.yen'
    FROM json_each(?) WHERE 1 ON CONFLICT(${conflict}) DO NOTHING`).bind(id, JSON.stringify(rows)).run();
  return reply(200, { added: result.meta.changes });
}

// Read in one statement under one login, including when a different tab switches accounts.
export async function handleLedger(req: Request, env: Env) {
  const id = await getAuthUserId(req, env);
  if (!id) return reply(401, 'login_required');
  const rows = await env.MIGURI_DB.prepare(`
    SELECT substr(purchased_on,1,4) AS year, source, COUNT(*) AS count, SUM(yen) AS yen
    FROM (
      SELECT purchased_on,game AS source,yen FROM miguri_app_pay WHERE user_id = ?
      UNION ALL
      SELECT purchased_on,source,yen FROM miguri_shop WHERE user_id = ?
    ) GROUP BY year,source ORDER BY year DESC, yen DESC, source`).bind(id,id).all();
  return reply(200, {shopOwner:await ownerFor(id, 'shop'), totals:rows.results});
}
