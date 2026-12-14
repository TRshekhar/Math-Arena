import { useState } from 'react';
import Card from '../../components/ui/Card.jsx';
import Button from '../../components/ui/Button.jsx';
import { Loading, ErrorBlock, Empty } from '../../components/ui/StateBlock.jsx';
import { useApi } from '../../hooks/useApi';
import { listAudit } from '../../services/admin';
import { admin } from '../../content/admin.js';
import { dateTimeText } from '../../utils/adminFormat';

const copy = admin.audit;

function describe(row) {
  const d = row.details || {};
  if (row.action === 'user.level_set') return `${d.before?.levelKey} → ${d.after?.levelKey}${d.note ? ` · ${d.note}` : ''}`;
  if (row.action === 'level.updated' || row.action === 'level.created') return d.key || '';
  return '';
}

export default function AuditPage() {
  const [page, setPage] = useState(1);
  const data = useApi(() => listAudit({ page, limit: 25 }), [page], { key: `admin-audit:${page}`, ttl: 15_000 });
  const d = data.data;
  if (data.loading && !d) return <Loading />;
  if (data.error && !d) return <ErrorBlock message={data.error} onRetry={data.reload} />;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted">{copy.intro}</p>
      <Card padded={false} className="overflow-hidden">
        {d.items.length === 0 ? (
          <div className="p-5"><Empty>{copy.empty}</Empty></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead><tr className="bg-alt">{copy.cols.map((c) => <th key={c} scope="col" className="label-caps border-b border-line px-4 py-3 text-muted">{c}</th>)}</tr></thead>
              <tbody>
                {d.items.map((r) => (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap border-b border-line px-4 py-3 font-mono text-muted">{dateTimeText(r.at)}</td>
                    <td className="border-b border-line px-4 py-3">{r.admin || '–'}</td>
                    <td className="border-b border-line px-4 py-3">{copy.actions[r.action] || r.action}{r.target ? <span className="text-muted"> · {r.target}</span> : null}</td>
                    <td className="border-b border-line px-4 py-3 text-muted">{describe(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-sm text-muted">{copy.page(d.page, d.pages)}</span>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" disabled={d.page <= 1} onClick={() => setPage(d.page - 1)}>{admin.users.prev}</Button>
            <Button variant="ghost" size="sm" disabled={d.page >= d.pages} onClick={() => setPage(d.page + 1)}>{admin.users.next}</Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
