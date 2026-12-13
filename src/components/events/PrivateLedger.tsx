import { useEffect, useState } from 'react';
import { useStore } from '@nanostores/react';
import { Eye, EyeOff, LockKeyhole, RefreshCw } from 'lucide-react';
import { $auth } from '@/stores/auth';
import { useLanguage } from '@/i18n/use-language';
import { clearShop, ledgerTotals, type LedgerRow } from '@/utils/auth-api';
import { sourceNames, summarizeLedger, yen } from './ledger';

export default function PrivateLedger() {
  const auth = useStore($auth);
  const lang = useLanguage();
  const t = (zh: string, ja: string, en: string) => (lang === 'zh' ? zh : lang === 'ja' ? ja : en);
  return (
    <section className="mx-auto max-w-3xl px-5 py-10 sm:py-16">
      <p className="mb-3 flex items-center gap-2 text-sm text-[var(--text-secondary)]">
        <LockKeyhole size={15} />
        {t('仅自己可见', '自分だけに表示', 'Private')}
      </p>
      <h1 className="mb-7 text-3xl font-bold">{t('推活账本', '推し活家計簿', 'Fan spending')}</h1>
      {auth.loading ? (
        '…'
      ) : auth.isLoggedIn ? (
        <Summary key={auth.userId} t={t} />
      ) : (
        <a className="underline" href="/auth/login?next=%2Fevents%2Fledger">
          {t('登录查看', 'ログインして確認', 'Sign in to view')}
        </a>
      )}
    </section>
  );
}

function Summary({ t }: { t: (zh: string, ja: string, en: string) => string }) {
  const [data, setData] = useState<{ shopOwner: string; totals: LedgerRow[] }>();
  const [error, setError] = useState(false);
  const [version, reload] = useState(0);
  const [chosen, choose] = useState('');
  const [visible, show] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    setError(false);
    setData(undefined);
    show(false);
    ledgerTotals()
      .then((result) => {
        if (!live) return;
        if (result.success && result.data && Array.isArray(result.data.totals)) setData(result.data);
        else setError(true);
      })
      .catch(() => {
        if (live) setError(true);
      });
    return () => {
      live = false;
    };
  }, [version]);
  const years = Array.from(new Set(data?.totals.map((r) => r.year)))
    .sort()
    .reverse();
  const year = years.includes(chosen) ? chosen : years[0];
  const summary = summarizeLedger(data?.totals || [], year);
  const amount = (n: number) => (visible ? yen(n) : '••••');
  const count = (n: number) => n + t(' 笔', '件', ' purchases');
  const remove = async () => {
    if (
      !data ||
      busy ||
      !window.confirm(
        t(
          '清除全部年份的周边和サクコレ记录？App Pay 充值记录保留。',
          '全期間のグッズ・サクコレ記録を削除しますか？アプリペイは残ります。',
          'Clear all merchandise and Sakucolle years? App Pay will be kept.',
        ),
      )
    )
      return;
    setBusy(true);
    try {
      const res = await clearShop(data.shopOwner);
      if (res.success) reload((v) => v + 1);
      else setError(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  const toggle = t(
    visible ? '隐藏金额' : '查看金额',
    visible ? '金額を隠す' : '金額を表示',
    visible ? 'Hide amounts' : 'Show amounts',
  );
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-5 border-b border-current/15 pb-3">
        {years.map((y) => (
          <button
            key={y}
            className="min-h-11 font-semibold aria-pressed:underline underline-offset-8"
            aria-pressed={year === y}
            onClick={() => choose(y)}
          >
            {y}
          </button>
        ))}
        <button
          className="ml-auto flex min-h-11 items-center gap-2 text-sm"
          disabled={busy}
          onClick={() => reload((v) => v + 1)}
        >
          <RefreshCw size={15} />
          {t('刷新', '更新', 'Refresh')}
        </button>
      </div>
      {error && (
        <p role="alert" className="my-5">
          {t('操作失败，请刷新重试。', '更新して再試行してください。', 'Refresh and retry.')}
        </p>
      )}
      {!data && !error && (
        <p role="status" className="my-6">
          …
        </p>
      )}
      {data && !year && (
        <p className="my-6">
          {t('还没有同步的购买记录。', '購入記録はまだありません。', 'No purchases synced yet.')}
        </p>
      )}
      {year && (
        <div className="tabular-nums">
          <div className="mt-8 flex items-center justify-between gap-2">
            <span>
              {t('已同步实付', '同期済みの支払い', 'Synced spending')} · {count(summary.count)}
            </span>
            <button className="flex min-h-11 items-center gap-2 text-sm" onClick={() => show((v) => !v)}>
              {visible ? <EyeOff size={16} /> : <Eye size={16} />}
              {toggle}
            </button>
          </div>
          <strong className="block text-4xl font-extrabold sm:text-6xl">{amount(summary.yen)}</strong>
          <p className="mb-8 mt-3 text-sm text-[var(--text-secondary)]">
            {t(
              '不含会费、门票、咪咕力或应用内购。分享和视频不含账本。',
              '会費・ライブ・ミーグリ・アプリ内課金は対象外。共有や動画には含まれません。',
              'Excludes membership, tickets, meetups and in-app payments. Never shared or exported.',
            )}
          </p>
          {summary.groups.map((group) => (
            <div key={group.name} className="border-t border-current/15 py-5">
              <h2 className="flex justify-between gap-2 text-lg font-bold">
                <span>{group.name}</span>
                {amount(group.yen)}
              </h2>
              {visible && (
                <div className="my-3 h-1 overflow-hidden rounded bg-current/10">
                  <div style={{ width: (group.yen / summary.yen) * 100 + '%' }} className="h-full bg-purple-500" />
                </div>
              )}
              {group.items.map((i) => (
                <div
                  className="mt-2 flex flex-wrap justify-between gap-2 text-sm text-[var(--text-secondary)]"
                  key={i.source}
                >
                  <span>
                    {sourceNames[i.source]} · {count(i.count)}
                  </span>
                  {group.name !== 'サクコレ' && <span>{amount(i.yen)}</span>}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
      <section className="space-y-3 border-t border-current/15 pt-6 text-sm leading-6">
        <h2 className="text-lg font-bold">{t('导入记录', '履歴の取り込み', 'Import purchases')}</h2>
        <p>
          <a className="underline" href="/miguri/">
            App Pay ↗
          </a>{' '}
          ·{' '}
          {t(
            '在 Dashboard 单独同步，确认保存后回来刷新。',
            'ダッシュボードで同期・保存した後、ここで更新します。',
            'Sync and save from the dashboard, then refresh here.',
          )}
        </p>
        <p>
          {t(
            '在 Miguri 面板选择商城并点击「同步周边与 FC」（插件 1.1.28），或在购买履历页点击插件图标，逐页核对保存。手机上的サクコレ付费购点履历可粘贴到插件选项。',
            '拡張機能 1.1.28 ではミーグリ画面で購入先を選び「グッズ・FCを同期」を押してください。履歴画面で拡張機能をクリックしても取り込めます。サクコレは有料購入履歴をオプションに貼り付けられます。',
            'With extension 1.1.28, select a store on the Miguri dashboard or click the extension on each history page. Paste paid Sakucolle receipts in extension options.',
          )}
        </p>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {Object.entries({
            saku_goods: 'https://store.plusmember.jp/sakurazaka46/',
            hina_goods: 'https://store.plusmember.jp/hinatazaka46/',
            nogi_goods: 'https://www.nogizaka46shop.com/',
            saku_fc: 'https://sakurazaka46.com/s/s46/order_history',
            hina_fc: 'https://www.hinatazaka46.com/s/official/item/list',
            sakucolle: 'https://www.sakucolle.sakurazaka46.com/mypage',
          }).map(([key, url]) => (
            <a className="underline" key={key} href={url} rel="noreferrer" target="_blank">
              {sourceNames[key]} ↗
            </a>
          ))}
        </div>
        {data?.totals.some((r) => r.source.includes('_') || r.source === 'sakucolle') && (
          <>
            <p>
              {t(
                '重复订单会跳过。退款后请清除并重新导入。',
                '重複分は除外します。返金後は削除して再度取り込んでください。',
                'Duplicates are skipped. Clear and import again after refunds.',
              )}
            </p>
            <button className="min-h-11 text-red-600 dark:text-red-400" disabled={busy} onClick={remove}>
              {t(
                '清除所有周边与购点记录',
                'グッズ・サクコレの全記録を削除',
                'Clear merchandise and Sakucolle records',
              )}
            </button>
          </>
        )}
      </section>
    </>
  );
}
