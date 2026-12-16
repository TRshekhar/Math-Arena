import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import Chip from '../../components/ui/Chip.jsx';
import { useApi } from '../../hooks/useApi';
import { getErrors } from '../../services/admin';
import { admin } from '../../content/admin.js';
import { num, dateTimeText } from '../../utils/adminFormat';
import { cn } from '../../utils/cn';
import { Report, Section, Table } from './parts.jsx';

const copy = admin.errors;

export default function ErrorsPage() {
  const { range } = useOutletContext();
  const [kind, setKind] = useState('server');
  const state = useApi(() => getErrors({ from: range.from, to: range.to, kind, limit: 50 }), [range.from, range.to, kind], { key: `admin-errors:${range.from}:${range.to}:${kind}`, ttl: 60_000 });

  return (
    <Section>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={copy.kindLabel}>
        {copy.kinds.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={kind === item.key}
            onClick={() => setKind(item.key)}
            className={cn('rounded-md border-[1.5px] px-3 py-2 text-sm font-semibold', kind === item.key ? 'border-action bg-action-soft text-action' : 'border-line bg-surface hover:bg-alt')}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted">{copy.intro[kind]}</p>
      <Report state={state}>
        {(d) => (
          <Table
            rows={d.errors}
            rowKey={(row) => `${row.source}|${row.code}|${row.route}|${row.message}`}
            empty={copy.none}
            columns={[
              { key: 'count', label: copy.columns.count, align: 'right', render: (row) => num(row.count) },
              {
                key: 'what',
                label: copy.columns.what,
                render: (row) => (
                  <div className="flex flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <Chip tone={row.status >= 500 ? 'danger' : 'neutral'}>{row.status}</Chip>
                      <span className="font-mono text-xs font-semibold">{row.code}</span>
                    </span>
                    <span className="break-words text-muted">{row.message}</span>
                  </div>
                ),
              },
              {
                key: 'where',
                label: copy.columns.where,
                render: (row) => (
                  <div className="flex flex-col gap-1">
                    <code className="break-all font-mono text-xs">{row.route}</code>
                    <span className="text-xs text-muted">{row.source === 'socket' ? copy.socket : copy.http}</span>
                  </div>
                ),
              },
              { key: 'seen', label: copy.columns.seen, render: (row) => <span className="whitespace-nowrap text-xs text-muted">{dateTimeText(row.firstSeen)}<br />{dateTimeText(row.lastSeen)}</span> },
            ]}
          />
        )}
      </Report>
    </Section>
  );
}
