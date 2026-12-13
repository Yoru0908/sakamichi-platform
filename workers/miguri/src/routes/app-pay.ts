import type { Env } from '../types.ts';
import { getAuthUserId } from './preferences.ts';
import { json } from '../utils/response.ts';

const games = new Set(['sakukoi','hinakoi','unisonair','nogikoi','nogifes','nogifra']);
type Receipt = { key: string; game: string; day: string; yen: number };

function valid(row: Receipt) {
  if (!row || typeof row !== 'object' || Object.keys(row).length !== 4 ||
      typeof row.key !== 'string' || !/^[a-f0-9]{64}$/.test(row.key) || !games.has(row.game) ||
      !Number.isSafeInteger(row.yen) || row.yen <= 0 || row.yen > 10000000 ||
      typeof row.day !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(row.day)) return false;
  const date = Date.parse(row.day);
  return Number.isFinite(date) && new Date(date).toISOString().slice(0, 10) === row.day && date <= Date.now() + 9*3600000;
}

function reply(status: number, data: unknown) {
  return json(status === 200 ? { success: true, data } : { success: false, error: data }, status,
    { 'Cache-Control': 'private, no-store' });
}

export async function handleAppPay(req: Request, env: Env) {
  const id = await getAuthUserId(req, env);
  if (!id) return reply(401, 'login_required');
  const db = env.MIGURI_DB;
  // Bind the preview to the signed-in account even if cookies change before confirmation.
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('app-pay:owner:' + id));
  const owner = Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2, '0')).join('');
  if (req.method === 'GET') {
    const rows = await db.prepare(`SELECT substr(purchased_on, 1, 4) AS year, game, COUNT(*) AS count, SUM(yen) AS yen
      FROM miguri_app_pay WHERE user_id = ? GROUP BY year, game ORDER BY year DESC, yen DESC`).bind(id).all();
    return reply(200, { owner, totals: rows.results });
  }
  if (req.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return reply(415, 'json_required');
  if (Number(req.headers.get('content-length')) > 800000) return reply(413, 'too_large');
  const body = await req.json<{owner?: string; records?: Receipt[]}>().catch(() => null);
  if (body?.owner !== owner) return reply(409, 'account_changed');
  if (req.method === 'DELETE') {
    await db.prepare('DELETE FROM miguri_app_pay WHERE user_id = ?').bind(id).run();
    return reply(200, { cleared: true });
  }
  const rows = body.records;
  if (!Array.isArray(rows) || !rows.length || rows.length > 5000 || !rows.every(valid) ||
      new Set(rows.map(row => row.key)).size !== rows.length) return reply(400, 'invalid_receipts');
  // One atomic statement using bound JSON. Re-reading never adds the same purchase twice.
  const result = await db.prepare(`INSERT INTO miguri_app_pay (user_id,order_key,game,purchased_on,yen)
    SELECT ?, value->>'$.key',value->>'$.game',value->>'$.day',value->>'$.yen'
    FROM json_each(?) WHERE 1 ON CONFLICT(user_id,order_key) DO NOTHING`).bind(id, JSON.stringify(rows)).run();
  return reply(200, { added: result.meta.changes });
}
