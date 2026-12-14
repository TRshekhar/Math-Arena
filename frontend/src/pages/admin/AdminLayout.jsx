import { useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import ErrorBoundary from '../../components/ui/ErrorBoundary.jsx';
import Container from '../../components/ui/Container.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import { Loading, ErrorBlock } from '../../components/ui/StateBlock.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { useApi } from '../../hooks/useApi';
import { usePageTitle } from '../../hooks/usePageTitle';
import { checkAdmin } from '../../services/admin';
import { ROUTES } from '../../config/routes';
import { admin } from '../../content/admin.js';
import { cn } from '../../utils/cn';

const TABS = [ROUTES.admin, ROUTES.adminUsers, ROUTES.adminContests, ROUTES.adminLevels, ROUTES.adminAudit];
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }); // YYYY-MM-DD
const daysAgo = (n) => {
  const d = new Date(`${today()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

// Period picker. Presets first, a custom range behind "Custom". Shared by the screens that show a period.
function RangeBar({ value, onChange, timezone }) {
  const c = admin.range;
  return (
    <div className="flex flex-wrap items-end gap-3" role="group" aria-label={c.label}>
      <div className="flex flex-wrap gap-1.5">
        {c.presets.map((preset) => (
          <button
            key={preset.key}
            type="button"
            aria-pressed={value.preset === preset.key}
            onClick={() => onChange(preset.key === 'custom' ? { ...value, preset: 'custom' } : { preset: preset.key, from: daysAgo(preset.days - 1), to: today() })}
            className={cn('rounded-md border-[1.5px] px-3 py-2 text-sm font-semibold', value.preset === preset.key ? 'border-action bg-action-soft text-action' : 'border-line bg-surface hover:bg-alt')}
          >
            {preset.label}
          </button>
        ))}
      </div>
      {value.preset === 'custom' && (
        <div className="flex flex-wrap gap-3">
          <Input id="range-from" label={c.from} type="date" max={value.to} value={value.from} onChange={(e) => onChange({ ...value, from: e.target.value })} />
          <Input id="range-to" label={c.to} type="date" min={value.from} max={today()} value={value.to} onChange={(e) => onChange({ ...value, to: e.target.value })} />
        </div>
      )}
      <p className="pb-2 text-sm text-muted">{c.note(timezone)}</p>
    </div>
  );
}

export default function AdminLayout() {
  usePageTitle('Admin');
  const { pathname } = useLocation();
  const access = useApi(checkAdmin, []);
  const [range, setRange] = useState(() => ({ preset: '30', from: daysAgo(29), to: today() }));
  const context = useMemo(() => ({ range }), [range]);

  if (access.loading) return <Container className="pt-10"><Loading label={admin.denied.check} /></Container>;
  if (access.error) {
    const refused = /super admin|forbidden|not available/i.test(access.error);
    return (
      <Container className="pt-10">
        {refused ? (
          <div className="max-w-md rounded-lg border border-line bg-surface p-6">
            <h1 className="text-2xl">{admin.denied.title}</h1>
            <p className="mt-2 text-muted">{admin.denied.body}</p>
          </div>
        ) : (
          <ErrorBlock message={access.error} onRetry={access.reload} />
        )}
      </Container>
    );
  }

  const showRange = [ROUTES.admin, ROUTES.adminContests].some((path) => pathname === path || pathname === `${path}/`);
  return (
    <>
      <PageHeader eyebrow={admin.eyebrow} title={admin.title} subtitle={admin.subtitle} />
      <Container className="flex flex-col gap-5">
        <nav aria-label="Admin" className="-mx-1 flex gap-1 overflow-x-auto px-1">
          {admin.tabs.map((tab, i) => (
            <NavLink
              key={tab.key}
              to={TABS[i]}
              end={i === 0}
              className={({ isActive }) => cn('whitespace-nowrap rounded-md px-3 py-2 text-sm no-underline', isActive ? 'bg-action-soft font-semibold text-action' : 'font-medium hover:bg-alt')}
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>
        {showRange && <RangeBar value={range} onChange={setRange} timezone="IST" />}
        <ErrorBoundary resetKey={pathname}>
          <Outlet context={context} />
        </ErrorBoundary>
      </Container>
    </>
  );
}
