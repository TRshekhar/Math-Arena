import { useEffect, useState } from 'react';
import Card from '../../components/ui/Card.jsx';
import Button from '../../components/ui/Button.jsx';
import Chip from '../../components/ui/Chip.jsx';
import { Input, Select } from '../../components/ui/Input.jsx';
import { Loading, ErrorBlock, Empty } from '../../components/ui/StateBlock.jsx';
import { useApi } from '../../hooks/useApi';
import { listAdminUsers, listLevels } from '../../services/admin';
import { admin } from '../../content/admin.js';
import { num, dateText } from '../../utils/adminFormat';
import UserDialog from './UserDialog.jsx';

const copy = admin.users;

export default function UsersPage() {
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);

  // wait for a pause in typing before asking the server
  useEffect(() => {
    const id = setTimeout(() => { setSearch(text.trim()); setPage(1); }, 300);
    return () => clearTimeout(id);
  }, [text]);

  const levels = useApi(listLevels, [], { key: 'admin-levels' });
  const data = useApi(() => listAdminUsers({ search, level, page, limit: 20 }), [search, level, page], { key: `admin-users:${search}:${level}:${page}`, ttl: 30_000 });
  const d = data.data;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <Input id="user-search" label={copy.search} type="search" className="w-72 max-w-full" value={text} onChange={(e) => setText(e.target.value)} />
        <Select id="user-level" label={copy.level} className="w-48" value={level} onChange={(e) => { setLevel(e.target.value); setPage(1); }}>
          <option value="">{copy.anyLevel}</option>
          {(levels.data?.items || []).map((l) => <option key={l.key} value={l.key}>{l.name}</option>)}
        </Select>
      </div>

      {data.loading && !d && <Loading />}
      {data.error && !d && <ErrorBlock message={data.error} onRetry={data.reload} />}
      {d && (
        <Card padded={false} className={`overflow-hidden transition-opacity ${data.loading ? 'opacity-60' : ''}`}>
          {d.items.length === 0 ? (
            <div className="p-5"><Empty>{copy.empty}</Empty></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                <thead>
                  <tr className="bg-alt">{copy.cols.map((c, i) => <th key={c} scope="col" className={`label-caps border-b border-line px-4 py-3 text-muted ${i >= 2 && i <= 4 ? 'text-right' : ''}`}>{c}</th>)}</tr>
                </thead>
                <tbody className="tabular-nums">
                  {d.items.map((u) => {
                    const ent = u.entitlements;
                    return (
                      <tr key={u.id} className="cursor-pointer hover:bg-alt/60" onClick={() => setOpen(u.id)}>
                        <td className="border-b border-line px-4 py-3">
                          <button type="button" onClick={(e) => { e.stopPropagation(); setOpen(u.id); }} className="cursor-pointer border-0 bg-transparent p-0 text-left font-semibold text-action hover:underline">{u.name}</button>
                          {u.role === 'super_admin' && <Chip tone="action" className="ml-2">{copy.superAdmin}</Chip>}
                          <span className="block text-muted">{u.email}</span>
                        </td>
                        <td className="border-b border-line px-4 py-3">
                          <Chip tone={ent.level.key === 'free' ? 'neutral' : 'success'}>{ent.level.name}</Chip>
                          {ent.overridden && <Chip tone="warn" className="ml-1">{copy.custom}</Chip>}
                          {ent.expiresAt && <span className="block text-xs text-muted">{copy.expires(dateText(ent.expiresAt))}</span>}
                        </td>
                        <td className="border-b border-line px-4 py-3 text-right font-mono">{num(u.contests)}</td>
                        <td className="border-b border-line px-4 py-3 text-right font-mono">{num(u.participants)}</td>
                        <td className="border-b border-line px-4 py-3 text-right font-mono">{u.questionCount}{u.questionQuota != null ? ` / ${u.questionQuota}` : ''}</td>
                        <td className="border-b border-line px-4 py-3">{dateText(u.createdAt)}</td>
                        <td className="border-b border-line px-4 py-3">{u.lastContestAt ? dateText(u.lastContestAt) : copy.never}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <span className="text-sm text-muted">{copy.page(d.page, d.pages, d.total)}</span>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" disabled={d.page <= 1} onClick={() => setPage(d.page - 1)}>{copy.prev}</Button>
              <Button variant="ghost" size="sm" disabled={d.page >= d.pages} onClick={() => setPage(d.page + 1)}>{copy.next}</Button>
            </div>
          </div>
        </Card>
      )}

      <UserDialog userId={open} onClose={() => setOpen(null)} onSaved={data.reload} />
    </div>
  );
}
