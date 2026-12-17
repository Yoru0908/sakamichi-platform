import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { yen, type summarizeLedger } from '../events/ledger';

export type ReplaySpending = ReturnType<typeof summarizeLedger>;

// This only renders in the signed-in player. No ShareSpec or snapshot exists for this page.
export default function ReplayLedger({
  summary,
  year,
  lang,
}: {
  summary: ReplaySpending;
  year: number;
  lang: 'zh' | 'ja';
}) {
  const [shown, show] = useState(false);
  const zh = lang === 'zh';
  return (
    <>
      <div className="mr-head">
        <p className="mr-eyebrow">
          {year} · {zh ? '仅自己可见' : '自分だけに表示'}
        </p>
        <h2 className="mr-title">{zh ? '这一年的推活账本' : '今年の推し活家計簿'}</h2>
      </div>
      <div className="mr-hero">
        <p className="mr-note">{zh ? '已同步的购买记录' : '同期した購入履歴'}</p>
        <strong className="mr-ledger-total">
          {shown ? yen(summary.yen) : summary.count + (zh ? ' 笔' : '件')}
        </strong>
        {summary.groups.map((group) => (
          <div key={group.name} className="mr-ledger-row">
            <b>{group.name}</b>
            <span>{shown ? yen(group.yen) : group.count + (zh ? ' 笔' : '件')}</span>
            <i style={{ width: 100 * (shown ? group.yen / summary.yen : group.count / summary.count) + '%' }} />
          </div>
        ))}
      </div>
      <div className="mr-foot">
        <div className="mr-cta">
          <button type="button" onClick={() => show((v) => !v)} aria-pressed={shown}>
            {shown ? <EyeOff size={16} /> : <Eye size={16} />}{' '}
            {zh ? (shown ? '隐藏金额' : '查看实付') : shown ? '金額を隠す' : '支払額を見る'}
          </button>
        </div>
        <p className="mr-note">
          {zh ? '本页不会出现在分享链接、图片或视频中。' : 'このページはリンク・画像・動画に含まれません。'}
        </p>
      </div>
    </>
  );
}
