import { useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Container from '../../components/ui/Container.jsx';
import Button from '../../components/ui/Button.jsx';
import Chip from '../../components/ui/Chip.jsx';
import { Empty, ErrorBlock, Loading } from '../../components/ui/StateBlock.jsx';
import { HISTORY_PAGE_SIZE, listHistory } from '../../services/history';
import { useApi } from '../../hooks/useApi';
import { app } from '../../content/app.js';
import { ROUTES } from '../../config/routes';
import { useMockApi } from '../../config/env';
import { usePageTitle } from '../../hooks/usePageTitle';
import { shortDate } from '../../utils/apiData';
import { cn } from '../../utils/cn';

const copy = app.history;

export default function HistoryPage() {
  usePageTitle('History');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useApi(() => listHistory({ page, limit: HISTORY_PAGE_SIZE }), [page], { key: `history:${page}` });
  const all = data?.items || [];
  const total = data?.total ?? all.length;
  const pages = data?.pages ?? 1;
  const rows = all.filter((row) => filter === 'all' || row.type === filter);
  const go = (next) => {
    setPage(Math.min(Math.max(1, next), pages));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  // Up to five page numbers around the current page, with the first and last always reachable.
  const numbers = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);

  return (
    <>
      <PageHeader eyebrow={copy.eyebrow} title={copy.title}>
        {useMockApi && <Chip tone="neutral">{copy.sample}</Chip>}
      </PageHeader>

      <Container className="flex flex-col gap-4">
        {loading && <Loading />}
        {error && <ErrorBlock message={`${copy.loadError} ${error}`} onRetry={reload} />}

        {!loading && !error && total === 0 && (
          <Empty action={<Button to={ROUTES.start}>{copy.start}</Button>}>{copy.empty}</Empty>
        )}

        {!loading && !error && total > 0 && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div role="group" aria-label="Filter by mode" className="flex flex-wrap gap-2">
                {copy.filters.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={filter === item.key}
                    onClick={() => setFilter(item.key)}
                    className={cn(
                      'cursor-pointer rounded-md border-[1.5px] px-3.5 py-1.5 text-sm font-semibold',
                      filter === item.key ? 'border-action bg-action text-white' : 'border-line bg-surface hover:bg-alt',
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <p className="text-sm text-muted">{copy.showing(rows.length, all.length, total, page, pages)}</p>
            </div>

            <div className="overflow-x-auto rounded-lg border border-line bg-surface">
              <table className="w-full min-w-[620px] border-collapse text-left">
                <thead>
                  <tr className="bg-alt">
                    {copy.columns.map((column) => (
                      <th key={column} scope="col" className="label-caps border-b border-line px-4 py-3 text-muted">
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {rows.map((row) => (
                    <tr key={row.id} className="border-b border-line last:border-b-0 hover:bg-alt">
                      <td className="px-4 py-3.5 font-semibold">
                        <Link to={ROUTES.historyItem(row.id)} className="text-action">
                          {row.name}
                        </Link>
                      </td>
                      <td className="px-4 py-3.5">{shortDate(row.date)}</td>
                      <td className="px-4 py-3.5">{row.type || '—'}</td>
                      <td className="px-4 py-3.5">{row.players ?? '—'}{row.capacity ? ` / ${row.capacity}` : ''}</td>
                      <td className="px-4 py-3.5">{row.questions ?? '—'}</td>
                      <td className="px-4 py-3.5">{row.winner ? <Chip tone="success">{row.winner}</Chip> : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {pages > 1 && (
              <nav aria-label={copy.pagination.label} className="flex flex-wrap items-center justify-center gap-2">
                <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => go(page - 1)}>{copy.pagination.prev}</Button>
                {numbers.map((n, i) => (
                  <span key={n} className="flex items-center gap-2">
                    {i > 0 && n - numbers[i - 1] > 1 && <span aria-hidden="true" className="text-muted">…</span>}
                    <button
                      type="button"
                      aria-label={copy.pagination.page(n)}
                      aria-current={n === page ? 'page' : undefined}
                      onClick={() => go(n)}
                      className={cn(
                        'h-9 min-w-9 cursor-pointer rounded-md border-[1.5px] px-2 text-sm font-semibold tabular-nums',
                        n === page ? 'border-action bg-action text-white' : 'border-line bg-surface hover:bg-alt',
                      )}
                    >
                      {n}
                    </button>
                  </span>
                ))}
                <Button variant="ghost" size="sm" disabled={page >= pages} onClick={() => go(page + 1)}>{copy.pagination.next}</Button>
              </nav>
            )}

            <div>
              <Button to={ROUTES.start}>{copy.start}</Button>
            </div>
          </>
        )}
      </Container>
    </>
  );
}
