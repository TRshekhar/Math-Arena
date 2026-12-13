import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { invalidate } from '../../../store/cache.js';
import { sfx } from '../../../lib/sound';
import { useContest } from '../../../context/ContestContext.jsx';
import { useLiveContest } from '../../../arena/live/useLiveContest';
import { useRemaining } from '../../../arena/live/useRemaining';
import Button from '../../../components/ui/Button.jsx';
import Dialog from '../../../components/ui/Dialog.jsx';
import Card from '../../../components/ui/Card.jsx';
import { ErrorBlock, Loading } from '../../../components/ui/StateBlock.jsx';
import { contest } from '../../../content/contest.js';
import { ROUTES } from '../../../config/routes';
import IntroScene from '../components/IntroScene.jsx';
import TestWelcome from './TestWelcome.jsx';
import TestCrowd from './TestCrowd.jsx';
import TestBoardDialog from './TestBoardDialog.jsx';
import ReportsDialog from './ReportsDialog.jsx';
import { TestClock, TestQuestion, stepFor, useTimeKeys } from './TestArena.jsx';
import TugOfWar from '../components/TugOfWar.jsx';
import LiveHeader from './LiveHeader.jsx';
import LiveQuestion from './LiveQuestion.jsx';
import QuickBall from './QuickBall.jsx';
import LeaderboardDialog from './LeaderboardDialog.jsx';
import KickDialog from './KickDialog.jsx';
import HandsDialog from './HandsDialog.jsx';
import LiveEnded from './LiveEnded.jsx';

const copy = contest.live;

function Countdown({ countdown, offset, paused, pausedLeft }) {
  const running = useRemaining(countdown?.startsAt, offset, paused);
  const left = paused ? pausedLeft : running;
  const n = Math.max(1, Math.ceil(left / 1000));
  return (
    <div className="fixed inset-0 z-30 grid place-items-center overflow-hidden bg-ink">
      <p className="absolute top-[14%] font-mono text-sm font-semibold tracking-[0.3em] text-white/70">{copy.getReady}</p>
      {/* A new key restarts the bounce for every number: it pops in, settles, then swells and fades out. */}
      <p key={n} className={`font-display text-[clamp(160px,38vw,420px)] font-extrabold leading-none text-white tabular-nums ${paused ? '' : 'count-bounce'}`}>{n}</p>
      {countdown?.number && <p className="absolute bottom-[14%] text-white/70">{copy.questionOf(countdown.number, countdown.total)}</p>}
    </div>
  );
}

export default function LiveArena() {
  const { name, created, setup, questionIds } = useContest();
  const { state, notice, clearNotice, actions } = useLiveContest(created?.id);
  const [board, setBoard] = useState(false);
  const [kick, setKick] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [starting, setStarting] = useState(false);
  const [handsOpen, setHandsOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);
  const [viewAt, setViewAt] = useState(0); // the question the organiser is looking at (test contests)
  const [popupId, setPopupId] = useState(null);
  const navigate = useNavigate();

  // Leave the screen without ending: the contest keeps running on the server and is listed under Open contests.
  const minimise = () => {
    invalidate('contests', 'history');
    navigate(ROUTES.home);
  };

  // A new raised hand rings once and pops up beside the round button for a few seconds.
  useEffect(() => {
    const alert = state.handAlert;
    if (!alert) return undefined;
    setPopupId(alert.hand.participantId);
    sfx.play('ping');
    const id = setTimeout(() => setPopupId((current) => (current === alert.hand.participantId ? null : current)), 8000);
    return () => clearTimeout(id);
  }, [state.handAlert]);

  // A battle needs players. When nobody is left (or, in versus, a whole team is gone) it ends by itself after
  // a short grace period, so a dropped connection does not end it by mistake. "Keep going" cancels this.
  const versus = (created?.type || setup.contestType) !== 'test';
  // +/- on the keyboard change the time of a self-paced test.
  useTimeKeys(!versus && state.phase === 'test' && !state.paused, actions.addTime, stepFor(state.test?.timing));
  // A contestant reported a question: a short notice for the organiser.
  const [reportToast, setReportToast] = useState('');
  useEffect(() => {
    const alert = state.reportAlert;
    if (!alert) return undefined;
    const report = alert.report;
    setReportToast(contest.live.test.reported(report.name, (report.questionIndex ?? 0) + 1));
    sfx.play('ping');
    const id = setTimeout(() => setReportToast(''), 6000);
    return () => clearTimeout(id);
  }, [state.reportAlert]);
  const running = ['intro', 'countdown', 'question', 'review', 'waiting', 'test'].includes(state.phase) && state.status !== 'connecting';
  const counts = [1, 2].map((t) => state.participants.filter((p) => p.team === t).length);
  const emptyTeam = !running ? 0 : versus ? (counts[0] === 0 ? 1 : counts[1] === 0 ? 2 : 0) : state.participants.length === 0 ? 3 : 0;
  const [dismissed, setDismissed] = useState(0);
  const [graceLeft, setGraceLeft] = useState(null);
  useEffect(() => {
    if (!emptyTeam || dismissed === emptyTeam || state.status !== 'ready') { setGraceLeft(null); return undefined; }
    const until = Date.now() + 6000;
    setGraceLeft(6);
    const id = setInterval(() => {
      const left = Math.ceil((until - Date.now()) / 1000);
      if (left <= 0) { clearInterval(id); setGraceLeft(null); actions.end(); } else setGraceLeft(left);
    }, 250);
    return () => clearInterval(id);
  }, [emptyTeam, dismissed, state.status]);
  useEffect(() => { if (!emptyTeam) setDismissed(0); }, [emptyTeam]);

  // Closing the tab by mistake is the usual way a contest gets lost from view; ask first while it is running.
  useEffect(() => {
    if (state.phase === 'lobby' || state.phase === 'ended') return undefined;
    const warn = (event) => { event.preventDefault(); event.returnValue = copy.leaveWarning; return copy.leaveWarning; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [state.phase]);

  const settings = { ...(created?.raw?.settings || {}), ...(state.settings || {}) };
  const teamNames = useMemo(() => {
    const given = [state.settings?.teamNames, created?.raw?.settings?.teamNames, setup.teamNames].find((list) => Array.isArray(list) && list.length) || [];
    return [given[0] || 'Team 1', given[1] || 'Team 2'];
  }, [state.settings, created, setup.teamNames]);

  const members = useMemo(() => ({
    blue: state.participants.filter((p) => p.team === 1).map((p) => p.name),
    red: state.participants.filter((p) => p.team === 2).map((p) => p.name),
  }), [state.participants]);

  const handProps = {
    hands: state.hands.filter((h) => h.state === 'raised').length,
    popup: state.hands.find((h) => h.participantId === popupId && h.state === 'raised') || null,
    onPopupView: () => { setPopupId(null); setHandsOpen(true); },
    onPopupClose: () => setPopupId(null),
    onHands: () => setHandsOpen(true),
  };
  const handsDialog = <HandsDialog open={handsOpen} onClose={() => setHandsOpen(false)} hands={state.hands} names={teamNames} onLower={actions.lowerHand} onLowerAll={actions.lowerAllHands} />;

  // After the answer is shown, how long until the next question (when it moves on by itself).
  const [, tick] = useState(0);
  useEffect(() => {
    if (state.phase !== 'review' || !state.nextAt) return undefined;
    const id = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [state.phase, state.nextAt]);

  if (!created?.id) {
    return (
      <div className="mx-auto w-full max-w-[640px] px-4 py-16">
        <Card className="flex flex-col gap-4">
          <h1 className="text-2xl">{contest.arena.title}</h1>
          <p className="text-muted">{contest.arena.text}</p>
          <div><Button to={ROUTES.dashboard} variant="ghost">{contest.arena.back}</Button></div>
        </Card>
      </div>
    );
  }
  if (state.status === 'error') return <div className="mx-auto max-w-[640px] px-4 py-16"><ErrorBlock message={state.error} /></div>;
  if (state.status === 'connecting') return <div className="mx-auto max-w-[640px] px-4 py-16"><Loading label={contest.scan.connecting} /></div>;

  // A contest listed as live that shows no phase yet is still running: stay on this screen so it can be paused or ended.
  const phase = state.phase === 'lobby' && created?.status === 'live' ? 'waiting' : state.phase;
  // The welcome page: both teams with their players. Starting from here begins the countdown on every screen.
  const startBattle = async (config) => {
    setStarting(true);
    const ok = await actions.start(config);
    if (!ok) setStarting(false);
  };
  const totalQuestions = state.total || created?.questionCount || created?.questions?.length || questionIds.length || 0;
  if (!versus && (phase === 'lobby' || state.phase === 'intro')) {
    return (
      <TestWelcome
        name={name || created.name || 'Contest'}
        total={totalQuestions}
        participants={state.participants}
        starting={starting}
        error={notice}
        live={state.phase === 'intro'}
        onStart={startBattle}
        perQuestionSeconds={created?.questions?.[0]?.timeLimitSeconds}
      />
    );
  }
  if (phase === 'lobby') {
    return (
      <IntroScene
        name={name || created.name || 'Contest'}
        total={state.total || created?.questionCount || created?.questions?.length || questionIds.length || 0}
        seconds={null}
        names={{ blue: teamNames[0], red: teamNames[1] }}
        members={members}
        centerStart
        starting={starting}
        error={notice}
        onStart={async () => {
          setStarting(true);
          const ok = await actions.start();
          if (!ok) setStarting(false);
        }}
      />
    );
  }
  if (phase === 'waiting') {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-4 bg-page px-4 text-center">
        <h1 className="text-2xl">{copy.waitingTitle}</h1>
        <p className="max-w-[420px] text-muted">{copy.waitingText}</p>
        <QuickBall {...handProps} paused={state.paused} canSkip canPause onMinimise={minimise} onBoard={() => setBoard(true)} onKick={() => setKick(true)} onSkip={actions.next} onPause={actions.pause} onEnd={() => setConfirmEnd(true)} />
        <LeaderboardDialog open={board} onClose={() => setBoard(false)} stats={state.stats} participants={state.participants} />
        <KickDialog open={kick} onClose={() => setKick(false)} participants={state.participants} onKick={actions.kick} />
        {handsDialog}
        <Dialog open={confirmEnd} onClose={() => setConfirmEnd(false)} title={copy.endNow.title} closeLabel={copy.kick.close}>
          <p className="text-muted">{copy.endNow.text}</p>
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <Button variant="ghost" onClick={() => setConfirmEnd(false)}>{copy.endNow.no}</Button>
            <Button sound="end" variant="danger" onClick={() => { setConfirmEnd(false); actions.end(); }}>{copy.endNow.yes}</Button>
          </div>
        </Dialog>
      </div>
    );
  }
  if (state.phase === 'intro') {
    return <IntroScene name={name || created.name || 'Contest'} total={state.total} seconds={null} names={{ blue: teamNames[0], red: teamNames[1] }} members={members} live />;
  }
  if (state.phase === 'ended') {
    return <LiveEnded ended={state.ended} names={teamNames} scores={state.scores} onSuperOver={actions.superOver} notice={notice} versus={versus} contestants={state.participants.length} contestId={created?.id} />;
  }

  const isTest = !versus && state.phase === 'test';
  const reveal = state.phase === 'review';
  const nextIn = state.nextAt ? Math.max(0, Math.ceil((state.nextAt - Date.now()) / 1000)) : null;
  const manual = settings.autoAdvance === false;

  return (
    <div className="flex h-dvh flex-col bg-page">
      <header className="relative shrink-0 border-b border-line bg-page px-4 py-3">
        <button type="button" onClick={minimise} title={copy.minimiseNote} aria-label={copy.minimise} className="absolute right-1.5 top-1.5 z-10 grid h-6 w-6 place-items-center rounded-xs text-muted hover:bg-alt hover:text-ink">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 17h14v3H5z" /></svg>
        </button>
        {isTest ? (
          <div className="flex justify-center">
            <TestClock test={state.test} offset={state.offset} paused={state.paused} pausedLeft={state.pausedLeft} onTime={actions.addTime} onPause={actions.pause} />
          </div>
        ) : (
          <LiveHeader names={teamNames} scores={state.scores} state={state} paused={state.paused} versus={versus} onTime={actions.addTime} onPause={actions.pause} />
        )}
        {reportToast && (
          <p role="status" className="mt-2 rounded-xs bg-warn-soft px-3 py-1.5 text-center text-sm font-semibold text-warn">{reportToast}</p>
        )}
        {graceLeft !== null && (
          <p role="alert" className="mt-2 flex items-center justify-between gap-3 rounded-xs bg-danger-soft px-3 py-1.5 text-sm font-semibold text-danger">
            <span>{emptyTeam === 3 ? copy.emptyAll : copy.emptyTeam(teamNames[emptyTeam - 1])} {copy.endingIn(graceLeft)}</span>
            <button type="button" onClick={() => setDismissed(emptyTeam)} className="underline">{copy.keepGoing}</button>
          </p>
        )}
        {(notice || state.status === 'offline' || state.paused) && (
          <p role="alert" className="mt-2 flex items-center justify-between gap-3 rounded-xs bg-warn-soft px-3 py-1.5 text-sm text-warn">
            <span>{state.status === 'offline' ? contest.scan.offline : state.paused ? copy.paused : notice}</span>
            {notice && <button type="button" onClick={clearNotice} className="font-semibold underline">OK</button>}
          </p>
        )}
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 lg:overflow-hidden">
        {isTest ? <TestQuestion test={state.test} reports={state.reports} at={viewAt} onAt={setViewAt} /> : <LiveQuestion state={state} reveal={reveal} onBubbleDone={actions.dropBubble} />}
        <div className="mx-auto flex w-full max-w-[980px] shrink-0 flex-col">
          {isTest || !versus ? (
            <div className="flex h-[26vh] min-h-[150px] flex-col">
              <TestCrowd participants={state.participants} progress={state.progress} total={state.total} />
            </div>
          ) : (
            <div className="max-h-[22vh] min-h-[110px] overflow-hidden">
              <TugOfWar scores={{ blue: state.scores[1], red: state.scores[2] }} total={state.total} blueName={teamNames[0]} redName={teamNames[1]} />
            </div>
          )}
          {reveal && (
            <div className="mt-3 flex flex-wrap items-center justify-center gap-4">
              {manual && <Button sound="tap" size="lg" onClick={actions.next}>{state.result?.isLast ? copy.finish : copy.next}</Button>}
              {!manual && nextIn !== null && <p className="text-sm text-muted">{contest.arena.nextIn(nextIn)}</p>}
            </div>
          )}
        </div>
      </main>

      {state.phase === 'countdown' && <Countdown countdown={state.countdown} offset={state.offset} paused={state.paused} pausedLeft={state.pausedLeft} />}

      <QuickBall
        {...handProps}
        paused={state.paused}
        canSkip={state.phase === 'question' || reveal}
        showBoard
        showSkip={versus}
        reports={isTest ? state.reports.length : 0}
        onReports={isTest ? () => setReportsOpen(true) : undefined}
        onBoard={() => setBoard(true)}
        onKick={() => setKick(true)}
        onSkip={actions.next}
        canPause={['countdown', 'question', 'review', 'test'].includes(state.phase)}
        onPause={actions.pause}
        onMinimise={minimise}
        onEnd={() => setConfirmEnd(true)}
      />
      <Dialog open={confirmEnd} onClose={() => setConfirmEnd(false)} title={copy.endNow.title} closeLabel={copy.kick.close}>
        <p className="text-muted">{copy.endNow.text}</p>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <Button variant="ghost" onClick={() => setConfirmEnd(false)}>{copy.endNow.no}</Button>
          <Button sound="end" variant="danger" onClick={() => { setConfirmEnd(false); actions.end(); }}>{copy.endNow.yes}</Button>
        </div>
      </Dialog>
      {isTest ? (
        <>
          <TestBoardDialog open={board} onClose={() => setBoard(false)} participants={state.participants} progress={state.progress} test={state.test} fetchAnswers={actions.answersOf} />
          <ReportsDialog open={reportsOpen} onClose={() => setReportsOpen(false)} reports={state.reports} questions={state.test.questions} onShow={(index) => { setViewAt(index); setReportsOpen(false); }} />
        </>
      ) : (
        <LeaderboardDialog open={board} onClose={() => setBoard(false)} stats={state.stats} participants={state.participants} />
      )}
      <KickDialog open={kick} onClose={() => setKick(false)} participants={state.participants} onKick={actions.kick} />
      {handsDialog}
    </div>
  );
}
