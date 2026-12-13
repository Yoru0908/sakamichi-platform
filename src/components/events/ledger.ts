import type { LedgerRow } from '../../utils/auth-api.ts';

export const sourceNames: Record<string, string> = {
  sakukoi: 'サクコイ',
  hinakoi: 'ひなこい',
  unisonair: 'UNI’S ON AIR',
  nogikoi: '乃木恋',
  nogifes: '乃木フェス',
  nogifra: '乃木坂的フラクタル',
  saku_goods: '櫻坂46',
  hina_goods: '日向坂46',
  nogi_goods: '乃木坂46',
  saku_fc: '櫻坂46 FC',
  hina_fc: '日向坂46 FC',
  sakucolle: 'サクコレ',
};
export const yen = (amount: number) => '¥' + amount.toLocaleString('ja-JP');
const categories = ['App Pay', 'Goods', 'FC Goods', 'サクコレ'];
export function summarizeLedger(rows: LedgerRow[], year: string) {
  const groups = categories.map((name) => ({ name, yen: 0, count: 0, items: [] as LedgerRow[] }));
  let yen = 0,
    count = 0;
  for (const row of rows) {
    if (row.year !== year || !Object.hasOwn(sourceNames, row.source)) continue;
    const group =
      groups[
        row.source === 'sakucolle' ? 3 : row.source.endsWith('_fc') ? 2 : row.source.endsWith('_goods') ? 1 : 0
      ];
    group.items.push(row);
    group.yen += row.yen;
    group.count += row.count;
    yen += row.yen;
    count += row.count;
  }
  return { yen, count, groups: groups.filter((g) => g.count).sort((a, b) => b.yen - a.yen) };
}
