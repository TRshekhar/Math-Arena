import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Select } from '../../components/ui/Input.jsx';
import { useApi } from '../../hooks/useApi';
import { getFunnel, getSources } from '../../services/admin';
import { admin } from '../../content/admin.js';
import { num, pct } from '../../utils/adminFormat';
import { Report, Section, Table, BLUE } from './parts.jsx';

const copy = admin.funnel;
const STEPS = ['visits', 'signupStarted', 'signedUp', 'firstContest'];
// The rate that explains the step above, shown between two rows.
const RATE_BETWEEN = { signupStarted: 'visitToSignupStarted', signedUp: 'signupStartedToSignedUp', firstContest: 'signedUpToFirstContest' };

function Steps({ steps }) {
  const max = Math.max(1, ...STEPS.map((key) => steps[key]));
  return (
    <ol className="m-0 flex list-none flex-col gap-1 p-0">
      {STEPS.map((key, i) => (
        <li key={key} className="flex flex-col gap-1">
          {i > 0 && (
            <p className="pl-1 font-mono text-xs text-muted">
              ↓ {pct(steps[RATE_BETWEEN[key]])} {copy.rate[RATE_BETWEEN[key]]}
            </p>
          )}
          <div className="grid grid-cols-[minmax(120px,32%)_1fr_auto] items-center gap-3 text-sm">
            <span>{copy.steps[key]}</span>
            <span className="h-5 rounded-r-xs bg-alt">
              <span className="block h-full rounded-r-xs" style={{ width: `${(steps[key] / max) * 100}%`, background: BLUE, minWidth: steps[key] ? 3 : 0 }} />
            </span>
            <span className="font-mono tabular-nums">{num(steps[key])}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function FunnelPage() {
  const { range } = useOutletContext();
  const [source, setSource] = useState('');
  const sources = useApi(() => getSources({ from: range.from, to: range.to }), [range.from, range.to], { key: `admin-sources:${range.from}:${range.to}`, ttl: 60_000 });
  const funnel = useApi(() => getFunnel({ from: range.from, to: range.to, source: source || undefined }), [range.from, range.to, source], { key: `admin-funnel:${range.from}:${range.to}:${source}`, ttl: 60_000 });
  const list = sources.data?.sources || [];

  return (
    <div className="flex flex-col gap-6">
      <Section title={copy.title} note={funnel.data?.note}>
        <Select id="funnel-source" label={copy.sourceLabel} value={source} onChange={(e) => setSource(e.target.value)} className="max-w-xs">
          <option value="">{copy.allSources}</option>
          {list.map((row) => <option key={row.source} value={row.source}>{row.source}</option>)}
        </Select>
        <Report state={funnel}>
          {(d) => (
            <>
              <Steps steps={d.steps} />
              {d.steps.visits === 0 && <p className="rounded-md bg-alt px-3 py-2 text-sm text-muted">{copy.noTracking}</p>}
              {d.steps.visitToSignedUp != null && <p className="text-sm font-semibold">{copy.overall(pct(d.steps.visitToSignedUp))}</p>}
            </>
          )}
        </Report>
      </Section>

      <Section title={copy.sourcesTitle} note={copy.sourcesNote}>
        <Report state={sources}>
          {(d) => (
            <Table
              rows={d.sources}
              rowKey={(row) => row.source}
              columns={[
                { key: 'source', label: copy.columns.source, render: (row) => <strong className="font-semibold">{row.source}</strong> },
                { key: 'visits', label: copy.columns.visits, align: 'right', render: (row) => num(row.visits) },
                { key: 'signupStarted', label: copy.columns.started, align: 'right', render: (row) => num(row.signupStarted) },
                { key: 'signedUp', label: copy.columns.signedUp, align: 'right', render: (row) => num(row.signedUp) },
                { key: 'firstContest', label: copy.columns.firstContest, align: 'right', render: (row) => num(row.firstContest) },
                { key: 'visitToSignedUp', label: copy.columns.rate, align: 'right', render: (row) => pct(row.visitToSignedUp) },
              ]}
            />
          )}
        </Report>
      </Section>
    </div>
  );
}
