import { useEffect, useMemo, useState } from 'react';
import { useContest } from '../../context/ContestContext.jsx';
import { loadBank } from '../../services/questionBank';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Dialog from '../../components/ui/Dialog.jsx';
import { ErrorBlock, Loading } from '../../components/ui/StateBlock.jsx';
import { contest } from '../../content/contest.js';
import { ROUTES } from '../../config/routes';
import { usePageTitle } from '../../hooks/usePageTitle';
import { useArena } from '../../arena/useArena';
import { clinchedTeam, isFinished, winTarget } from '../../arena/engine';
import { loadResume } from '../../arena/resume';
import { useScreenSession } from '../../arena/useScreenSession';
import IntroScene from './components/IntroScene.jsx';
import ResultsScene from './components/ResultsScene.jsx';
import Scoreboard from './components/Scoreboard.jsx';
import LiveArena from './live/LiveArena.jsx';
import TugOfWar from './components/TugOfWar.jsx';
import QuestionPanel from './components/QuestionPanel.jsx';
import TeamPad from './components/TeamPad.jsx';

const copy = contest.arena;

function Notice({ title, text }) {
  return (
    <div className="mx-auto w-full max-w-[640px] px-4 py-16">
      <Card className="flex flex-col gap-4">
        <div className="eyebrow">{copy.eyebrow}</div>
        <h1 className="text-2xl">{title}</h1>
        <p className="text-muted">{text}</p>
        <div><Button to={ROUTES.dashboard} variant="ghost">{copy.back}</Button></div>
      </Card>
    </div>
  );
}

export default function ArenaPage() {
  usePageTitle('Arena');
  const { mode, name, questionIds, setup, seconds, created } = useContest();
  const [loaded, setLoaded] = useState(null); // { questions, carryOn }
  const [error, setError] = useState('');

  const playable = mode === 'single' && questionIds.length > 0;

  useEffect(() => {
    if (!playable) return undefined;
    let alive = true;
    Promise.all([loadBank(), created?.status === 'live' ? loadResume(created.id) : null])
      .then(([{ all }, carryOn]) => {
        if (!alive) return;
        const byId = new Map(all.map((q) => [String(q.id), q]));
        setLoaded({ questions: questionIds.map((id) => byId.get(String(id))).filter(Boolean), carryOn });
      })
      .catch((e) => alive && setError(e.message || copy.loadError));
    return () => { alive = false; };
  }, [playable, questionIds, created?.id, created?.status]);

  if (mode === 'multi') return <LiveArena />;
  if (!playable) return <Notice title={copy.title} text={copy.text} />;
  if (error) return <div className="mx-auto max-w-[640px] px-4 py-16"><ErrorBlock message={error} /></div>;
  if (!loaded) return <div className="mx-auto max-w-[640px] px-4 py-16"><Loading label={copy.loading} /></div>;
  if (loaded.questions.length === 0) return <Notice title={copy.title} text={copy.text} />;

  return (
    <Play
      name={name || 'Contest'}
      saved={created}
      questions={loaded.questions}
      setup={setup}
      defaultSeconds={seconds}
      carryOn={loaded.carryOn}
    />
  );
}

function Play({ name, saved, questions, setup, defaultSeconds, carryOn }) {
  const names = useMemo(() => ({ blue: setup.teamNames[0] || 'Team 1', red: setup.teamNames[1] || 'Team 2' }), [setup.teamNames]);
  const { state, question, totalSeconds, countdown, actions } = useArena(questions, {
    defaultSeconds,
    autoAdvance: setup.autoAdvance,
    otherCanAnswer: setup.otherTeamCanAnswer,
    smartGrading: setup.smartGrading !== false,
    resume: carryOn?.resume,
  });
  const [menu, setMenu] = useState(false);
  const [ended, setEnded] = useState(false);
  const session = useScreenSession({ contest: saved, names, resumeIds: carryOn?.ids, state, actions, ended });

  if (state.phase === 'intro') {
    return (
      <IntroScene
        name={name}
        total={state.total}
        seconds={totalSeconds}
        names={names}
        onStart={session.begin}
        starting={session.starting}
        error={session.startError}
      />
    );
  }
  if (state.phase === 'done' || ended) {
    return <ResultsScene name={name} names={names} state={state} saveStatus={session.saveStatus} onRetry={session.retry} />;
  }

  const open = state.phase === 'question';
  const last = isFinished(state);
  const clinched = clinchedTeam(state.stats, state.total);
  const timeUp = state.phase === 'reveal' && !state.winner && state.secondsLeft === 0;

  return (
    <div className="flex h-dvh flex-col bg-page">
      <header className="shrink-0 border-b border-line bg-page px-3 py-2">
        <Scoreboard
          state={state}
          names={names}
          secondsLabel={open ? copy.seconds : timeUp ? copy.over : copy.answered}
          canAdjust={open}
          onTime={actions.addTime}
          onMenu={() => setMenu(true)}
        />
        {session.unsaved > 0 && (
          <p role="alert" className="mt-2 flex items-center justify-between gap-3 rounded-xs bg-warn-soft px-3 py-1.5 text-sm text-warn">
            <span>{copy.unsaved(session.unsaved)}</span>
            <button type="button" onClick={session.flush} className="font-semibold underline">{copy.retry}</button>
          </p>
        )}
      </header>

      {/* One screen on a tablet or laptop; on a narrow screen this area scrolls under the sticky bar. */}
      <main className="min-h-0 flex-1 overflow-y-auto lg:overflow-hidden">
        <div className="grid h-full gap-3 p-3 max-lg:h-auto lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)_minmax(0,1fr)]">
          <TeamPad key={`blue-${state.index}`} team="blue" name={names.blue} question={question} answer={state.answers.blue} open={open} reveal={!open} onAnswer={actions.answer} />

          <div className="flex min-h-0 flex-col gap-3 max-lg:order-first">
            <QuestionPanel question={question} reveal={!open} />
            <TugOfWar scores={state.scores} total={state.total} blueName={names.blue} redName={names.red} />
            <div className="mt-auto flex flex-col gap-2">
              {open ? (
                <div className="flex items-center justify-between gap-3 text-sm text-muted">
                  <span>{state.tried.length ? copy.wrongTried(state.tried.map((t) => names[t]).join(', ')) : copy.bothAnswer}</span>
                  <button type="button" onClick={actions.skip} className="shrink-0 font-semibold text-action underline-offset-2 hover:underline">{copy.skip}</button>
                </div>
              ) : (
                <>
                  <p className="text-center font-display text-lg font-extrabold uppercase tracking-[0.04em]">
                    {state.winner ? `${names[state.winner]} · ${copy.points(state.pop.points)}` : copy.nobody}
                  </p>
                  {clinched && <p className="text-center text-sm font-semibold text-success-ink">{copy.clinched(names[clinched], winTarget(state.total))}</p>}
                  <Button size="lg" onClick={actions.next}>{last ? copy.finish : copy.next}</Button>
                  {setup.autoAdvance && <p className="text-center text-sm text-muted">{copy.nextIn(countdown)}</p>}
                </>
              )}
            </div>
          </div>

          <TeamPad key={`red-${state.index}`} team="red" name={names.red} question={question} answer={state.answers.red} open={open} reveal={!open} onAnswer={actions.answer} />
        </div>
      </main>

      <Dialog open={menu} onClose={() => setMenu(false)} title={copy.menu.confirm} closeLabel={copy.menu.close}>
        <div className="flex flex-wrap gap-3">
          <Button sound="end" variant="danger" onClick={() => { setMenu(false); setEnded(true); }}>{copy.menu.yes}</Button>
          <Button variant="ghost" onClick={() => setMenu(false)}>{copy.menu.no}</Button>
        </div>
      </Dialog>
    </div>
  );
}
