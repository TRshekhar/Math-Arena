import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Container from '../../components/ui/Container.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Chip from '../../components/ui/Chip.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useContest } from '../../context/ContestContext.jsx';
import { app } from '../../content/app.js';
import { Empty, ErrorBlock, Loading } from '../../components/ui/StateBlock.jsx';
import { listHistory } from '../../services/history';
import { cancelContest, getContest, listContests } from '../../services/contests';
import { cancelScreen } from '../../services/screen';
import { clearLocal, loadSnapshot } from '../../utils/screenLocal';
import { useToast } from '../../hooks/useToast';
import { getProfile } from '../../services/profile';
import { useApi } from '../../hooks/useApi';
import { shortDate } from '../../utils/apiData';
import { useMockApi } from '../../config/env';
import { features } from '../../config/features';
import { ROUTES } from '../../config/routes';
import { usePageTitle } from '../../hooks/usePageTitle';
import { useAccountPrefs } from '../../hooks/useAccountPrefs';
import { usualParts } from '../../utils/accountPrefs';

const copy = app.home;

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return copy.greetings.morning;
  if (hour < 17) return copy.greetings.afternoon;
  return copy.greetings.evening;
}

export default function HomePage() {
  usePageTitle('Home');
  const { user } = useAuth();
  const navigate = useNavigate();
  const { setMode, setSeconds, setName, setQuestionIds, setSetup, setCreated } = useContest();
  const first = (user?.name || '').split(' ')[0];
  const { data: history, loading, error, reload } = useApi(() => listHistory({ page: 1, limit: 5 }), [], { key: 'history:home' });
  const rows = history?.items || [];
  const profile = useApi(getProfile, [], { key: 'profile' });
  const open = useApi(listContests, [], { key: 'contests' });
  const toast = useToast();
  const [account] = useAccountPrefs();
  const [cancelling, setCancelling] = useState('');
  // Opens a saved contest again. Multi device: its QR page, to open the lobby. Single device: the Arena,
  // from the start if it was never started, or where it stopped if it is live.
  async function reopen(item) {
    setCancelling(item.id);
    try {
      const full = await getContest(item.id);
      const settings = full?.raw?.settings || {};
      const single = full.deviceMode === 'single';
      if (single) {
        // The server keeps only a summary of a single-screen contest. Its questions and settings were kept in the
        // browser that created it, so they are only here if this is that browser.
        const snap = loadSnapshot(item.id);
        if (!snap?.questionIds?.length) {
          toast(copy.singleMissing);
          return;
        }
        setMode('single');
        setName(snap.name || full.name);
        setQuestionIds(snap.questionIds);
        if (snap.seconds) setSeconds(snap.seconds);
        setSetup((current) => ({ ...current, ...snap.setup, contestType: 'versus' }));
        setCreated(full);
        navigate(ROUTES.arena);
        return;
      }
      setMode(single ? 'single' : 'multi');
      setName(full.name);
      setQuestionIds(full.questions.map((q) => (typeof q === 'object' ? q.questionId ?? q.id : q)).filter((id) => id !== undefined));
      setSetup((current) => ({
        ...current,
        ...settings,
        contestType: full.type || current.contestType,
        maxParticipants: String(settings.maxParticipants ?? current.maxParticipants),
        teamSize: String(settings.teamSize ?? current.teamSize),
        teamNames: Array.isArray(settings.teamNames) ? settings.teamNames : current.teamNames,
      }));
      setCreated(full);
      // A many-device contest that is already running goes straight back to its live screen.
      navigate(item.status === 'live' ? ROUTES.arena : ROUTES.scan);
    } catch (e) {
      toast(e.message || copy.reopenError);
    } finally {
      setCancelling('');
    }
  }

  async function cancel(item) {
    if (!window.confirm(copy.cancelConfirm(item.name))) return;
    setCancelling(item.id);
    try {
      await (item.deviceMode === 'single' && item.status === 'live' ? cancelScreen(item.id) : cancelContest(item.id));
      if (item.deviceMode === 'single') clearLocal(item.id);
      open.reload();
      profile.reload();
    } catch (e) {
      toast(e.message || copy.cancelError);
    } finally {
      setCancelling('');
    }
  }
  // "Where you left off": a contest still open (running first), else the last finished one; and the usual setup.
  const openItems = open.data || [];
  const resume = openItems.find((item) => item.status === 'live') || openItems[0] || null;
  const lastDone = rows.find((row) => row.status === 'finished') || null;
  const usual = account.remember ? usualParts(account) : null;
  const hosted = profile.data?.stats?.contestsHosted;
  const openNow = profile.data?.stats?.contestsOpen;
  const stats = [
    { value: hosted ?? rows.length, label: copy.stats.played },
    { value: openNow ?? (open.data || []).length, label: copy.stats.multi },
    { value: rows.filter((row) => row.status === 'finished').length, label: copy.stats.single },
    { value: rows.length ? shortDate(rows[0].date) : '—', label: copy.stats.last },
  ];

  return (
    <>
      <Container className="pb-5 pt-9">
        <h1 className="text-[clamp(1.9rem,4vw,2.7rem)] leading-[1.06]">
          {greeting()}, {first}.
        </h1>
      </Container>

      <Container className="flex flex-col gap-8">
        <div className={features.subscriptions ? 'grid gap-5 md:grid-cols-[1.6fr_1fr]' : ''}>
          <div className="flex min-w-0 flex-col gap-4 rounded-lg bg-action p-7 text-white">
            <h2 className="text-2xl text-white">{copy.startTitle}</h2>
            <p className="max-w-[46ch] text-[#CBD6F2]">{copy.startText}</p>
            <div className="flex flex-wrap gap-3">
              <Button
                to={ROUTES.dashboard}
                variant="light"
                size="lg"
                aria-label={copy.singleLabel}
                title={copy.singleLabel}
                className="min-w-20 text-2xl"
                onClick={() => setMode('single')}
              >
                <span aria-hidden="true">{copy.single}</span>
              </Button>
              <Button
                to={ROUTES.dashboard}
                variant="light"
                size="lg"
                aria-label={copy.multiLabel}
                title={copy.multiLabel}
                className="min-w-20 text-2xl"
                onClick={() => setMode('multi')}
              >
                <span aria-hidden="true">{copy.multi}</span>
              </Button>
            </div>
          </div>

          {features.subscriptions && (
            <Card className="flex flex-col gap-3">
              <h2 className="text-lg">{copy.planTitle}</h2>
              <Button to={ROUTES.plans} variant="outline" className="self-start">
                {copy.planLink}
              </Button>
            </Card>
          )}
        </div>

        {(resume || lastDone || usual) && (
          <section className="flex flex-col gap-3" aria-label={copy.continue.title}>
            <h2 className="text-xl">{copy.continue.title}</h2>
            <Card className="flex flex-col gap-4">
              {resume ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <Chip tone={resume.status === 'live' ? 'success' : 'action'}>{resume.status === 'live' ? copy.continue.openLive : copy.continue.openReady}</Chip>
                    <p className="mt-2 font-semibold">{resume.name}</p>
                    <p className="text-sm text-muted">
                      {resume.type === 'versus' ? 'Versus' : 'Test'} · {resume.deviceMode === 'single' ? copy.oneScreen : `${copy.manyDevices} · ${resume.questionCount} questions`}
                    </p>
                  </div>
                  <Button sound="on" variant={resume.status === 'live' ? 'primary' : 'outline'} disabled={cancelling === resume.id} onClick={() => reopen(resume)}>
                    {resume.deviceMode === 'single' ? (resume.status === 'live' ? copy.resume : copy.play) : resume.status === 'live' ? copy.rejoin : copy.reopen}
                  </Button>
                </div>
              ) : (
                lastDone && (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <Chip tone="neutral">{copy.continue.lastDone}</Chip>
                      <p className="mt-2 font-semibold">{lastDone.name}</p>
                      <p className="text-sm text-muted">{shortDate(lastDone.date)}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button to={ROUTES.historyItem(lastDone.id)} variant="outline">{copy.continue.results}</Button>
                      <Button to={ROUTES.insights} variant="ghost">{copy.continue.insights}</Button>
                    </div>
                  </div>
                )
              )}
              {usual && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                  <div className="min-w-0">
                    <p className="label-caps">{copy.continue.usual}</p>
                    <p className="font-semibold">{copy.continue.usualText(usual)}</p>
                  </div>
                  <Button to={ROUTES.dashboard} variant="outline" onClick={() => setMode(usual.mode)}>
                    {copy.continue.usualStart}
                  </Button>
                </div>
              )}
            </Card>
          </section>
        )}

        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl">{copy.statsTitle}</h2>
            {useMockApi && <Chip tone="neutral">{copy.sample}</Chip>}
          </div>
          <div className="grid grid-cols-2 gap-3.5 md:grid-cols-4">
            {stats.map((stat) => (
              <Card key={stat.label} className="p-4">
                <p className="font-display text-3xl font-extrabold tabular-nums">{loading ? '…' : stat.value}</p>
                <p className="mt-1 text-sm text-muted">{stat.label}</p>
              </Card>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-xl">{copy.upcomingTitle}</h2>
          {open.loading && <Loading />}
          {open.error && <ErrorBlock message={open.error} onRetry={open.reload} />}
          {!open.loading && !open.error && (open.data || []).length === 0 && <Empty>{copy.upcomingEmpty}</Empty>}
          {!open.loading && !open.error && (open.data || []).length > 0 && (
            <Card padded={false}>
              <ul className="m-0 list-none p-0">
                {open.data.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5 last:border-b-0">
                    <div className="min-w-0">
                      <p className="font-semibold">{item.name}</p>
                      <p className="text-sm text-muted">
                        {item.type === 'versus' ? 'Versus' : 'Test'} · {item.deviceMode === 'single' ? copy.oneScreen : `${copy.manyDevices} · ${item.questionCount} questions`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {item.joinCode && item.deviceMode !== 'single' && <Chip tone="neutral">{copy.joinCode} {item.joinCode}</Chip>}
                      <Chip tone={item.status === 'live' ? 'success' : 'action'}>{item.status}</Chip>
                      <Button sound="on" size="sm" variant={item.status === 'live' ? 'primary' : 'outline'} disabled={cancelling === item.id} onClick={() => reopen(item)}>
                        {item.deviceMode === 'single' ? (item.status === 'live' ? copy.resume : copy.play) : item.status === 'live' ? copy.rejoin : copy.reopen}
                      </Button>
                      <Button size="sm" variant="danger" disabled={cancelling === item.id} onClick={() => cancel(item)}>
                        {copy.cancel}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-xl">{copy.recentTitle}</h2>
            <Link to={ROUTES.history} className="font-semibold text-action">
              {copy.viewAll}
            </Link>
          </div>
          {loading && <Loading />}
          {error && <ErrorBlock message={`${copy.loadError} ${error}`} onRetry={reload} />}
          {!loading && !error && rows.length === 0 && <Empty>{copy.noContests}</Empty>}
          {!loading && !error && rows.length > 0 && (
            <Card padded={false}>
              <ul className="m-0 list-none p-0">
                {rows.slice(0, 3).map((row) => (
                  <li key={row.id} className="border-b border-line last:border-b-0">
                    <Link
                      to={ROUTES.historyItem(row.id)}
                      className="flex items-center justify-between gap-4 px-5 py-3.5 text-ink no-underline hover:bg-alt"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold">{row.name}</p>
                        <p className="text-sm text-muted">
                          {shortDate(row.date)}
                          {row.type && ` · ${row.type}`}
                          {row.players !== undefined && ` · ${row.players} ${Number(row.players) === 1 ? 'player' : 'players'}`}
                        </p>
                      </div>
                      {row.winner && <Chip tone="success">{row.winner}</Chip>}
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>
      </Container>
    </>
  );
}
