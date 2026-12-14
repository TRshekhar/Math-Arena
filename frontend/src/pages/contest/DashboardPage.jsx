import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Container from '../../components/ui/Container.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Chip from '../../components/ui/Chip.jsx';
import { Input } from '../../components/ui/Input.jsx';
import Switch from '../../components/ui/Switch.jsx';
import QuestionPicker from './components/QuestionPicker.jsx';
import { useContest } from '../../context/ContestContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../hooks/useToast';
import { useAccountPrefs } from '../../hooks/useAccountPrefs';
import { pickDefaults } from '../../utils/accountPrefs';
import { useApi } from '../../hooks/useApi';
import { createContest } from '../../services/contests';
import { saveGrading } from '../../utils/gradingSetting';
import { saveSnapshot } from '../../utils/screenLocal';
import { loadBank, uploadLocalQuestion } from '../../services/questionBank';
import { contest } from '../../content/contest.js';
import { ROUTES } from '../../config/routes';
import { usePageTitle } from '../../hooks/usePageTitle';
import { cn } from '../../utils/cn';

const copy = contest.dashboard;
const setupCopy = copy.setup;
const { min, max } = copy.nameLimits;
const whole = (value) => /^\d+$/.test(String(value).trim());
const inRange = (value, low, high) => whole(value) && Number(value) >= low && Number(value) <= high;

export default function DashboardPage() {
  usePageTitle('Dashboard');
  const { user } = useAuth();
  const toast = useToast();
  const [prefs, updatePrefs] = useAccountPrefs();
  const navigate = useNavigate();
  const { mode, setMode, seconds, name, setName, questionIds, setQuestionIds, setup, setSetup, setCreated } = useContest();
  const isMulti = mode === 'multi';
  // On a single device only Versus is offered, and there is nobody to join, so no PIN is asked for.
  const contestType = isMulti ? setup.contestType : 'versus';
  const isTest = contestType === 'test';

  const bank = useApi(loadBank, [], { key: 'questions' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState('');
  const [progress, setProgress] = useState('');

  const all = bank.data?.all || [];
  const known = new Set(all.map((question) => question.id));
  // Questions deleted since they were chosen drop out of the list.
  const chosenIds = bank.data ? questionIds.filter((id) => known.has(id)) : questionIds;

  const change = (key) => (value) => {
    setSetup((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };
  const changeText = (key) => (event) => change(key)(event.target.value);
  const changeTeam = (index) => (event) => {
    const names = [...setup.teamNames];
    names[index] = event.target.value;
    change('teamNames')(names);
  };

  function validate() {
    const next = {};
    const title = name.trim();
    if (title.length < min || title.length > max) next.name = copy.errors.name(min, max);
    const pin = setup.pin.trim();
    if (isMulti && (pin.length < setupCopy.pinLimits.min || pin.length > setupCopy.pinLimits.max)) next.pin = copy.errors.pin(setupCopy.pinLimits.min, setupCopy.pinLimits.max);
    if (isTest) {
      const { min: low, max: high } = setupCopy.playerLimits;
      if (!inRange(setup.maxParticipants, low, high)) next.maxParticipants = copy.errors.players(low, high);
    } else {
      const { min: low, max: high } = setupCopy.teamLimits;
      if (isMulti && !inRange(setup.teamSize, low, high)) next.teamSize = copy.errors.players(low, high);
      if (setup.teamNames.some((team) => !team.trim() || team.trim().length > setupCopy.teamNameMax)) next.teamNames = copy.errors.teamName;
    }
    if (chosenIds.length === 0) next.questions = true;
    return next;
  }

  // `after` is 'next' (go on to the QR page or Arena) or 'later' (just save).
  async function submit(after) {
    if (busy) return;
    setServerError('');
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length) {
      requestAnimationFrame(() => document.querySelector('[aria-invalid="true"]')?.focus());
      return;
    }

    // A many-device contest keeps its questions on the server, so questions kept on this device are uploaded first.
    // A single-screen contest keeps none: the app plays them from the bank, so nothing is uploaded.
    const pending = !isMulti ? [] : chosenIds.map((id) => all.find((question) => question.id === id)).filter((question) => question.origin === 'local');
    const room = Math.max(0, (user?.questionQuota ?? contest.questions.maxTotal) - (bank.data?.server.length || 0));
    if (pending.length > room) {
      setServerError(copy.errors.quota(pending.length, room));
      return;
    }

    setBusy(after);
    try {
      const idMap = new Map();
      for (const [index, question] of pending.entries()) {
        setProgress(setupCopy.uploading(index + 1, pending.length));
        const saved = await uploadLocalQuestion(question);
        idMap.set(question.id, saved.id);
      }
      setProgress('');
      const serverIds = chosenIds.map((id) => idMap.get(id) ?? id);
      setQuestionIds(serverIds);

      const saved = await createContest({ title: name, contestType, deviceMode: isMulti ? 'multi' : 'single', pin: setup.pin, questionIds: serverIds, settings: setup });
      setCreated(saved);
      if (!isMulti) saveSnapshot(saved?.id, { name: name.trim(), questionIds: serverIds, setup, seconds });
      saveGrading(saved?.id, setup.smartGrading !== false);
      if (prefs.remember) updatePrefs({ lastMode: mode, ...(isMulti ? { defaults: pickDefaults(setup) } : {}) });
      if (after === 'later') {
        toast(`${copy.saved(saved?.name || name.trim())}${saved?.gradingNotSaved ? ` ${setupCopy.smartGradingNotSaved}` : ''}`);
        navigate(ROUTES.home);
      } else {
        if (saved?.gradingNotSaved) toast(setupCopy.smartGradingNotSaved);
        navigate(isMulti ? ROUTES.scan : ROUTES.arena);
      }
    } catch (error) {
      setServerError(pending.length ? copy.errors.upload(error.message) : error.message);
      setProgress('');
      setBusy('');
      bank.reload();
    }
  }

  return (
    <>
      <Container className="pt-6">
        <Link to={ROUTES.start} className="inline-flex items-center gap-1.5 font-semibold text-action no-underline hover:underline">
          <span aria-hidden="true">←</span> {copy.back}
        </Link>
      </Container>

      <PageHeader eyebrow={copy.eyebrow} title={copy.title}>
        <Chip tone="success">{isMulti ? 'Multi device' : 'Single device'}</Chip>
      </PageHeader>

      <Container className="flex flex-col gap-5">
        <div className="grid items-start gap-4 md:grid-cols-2">
          <Card className="flex flex-col gap-4">
            <h2 className="text-lg">{setupCopy.title}</h2>
            <Input
              id="contest-name"
              label={copy.name}
              placeholder={copy.namePlaceholder}
              maxLength={max}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setErrors((current) => ({ ...current, name: undefined }));
              }}
              hint={copy.nameHint}
              error={errors.name}
            />

            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold">{setupCopy.type}</span>
              <div role="group" aria-label={setupCopy.type} className="grid grid-cols-2 gap-2">
                {setupCopy.types.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    disabled={!isMulti && item.key !== 'versus'}
                    aria-pressed={contestType === item.key}
                    onClick={() => change('contestType')(item.key)}
                    className={cn(
                      'cursor-pointer rounded-md border-[1.5px] px-3 py-2.5 text-left disabled:cursor-not-allowed disabled:opacity-40',
                      contestType === item.key ? 'border-action bg-action-soft' : 'border-line bg-surface hover:bg-alt',
                    )}
                  >
                    <span className="block font-semibold">{item.label}</span>
                    <span className="block text-xs text-muted">{item.hint}</span>
                  </button>
                ))}
              </div>
            </div>

            {isMulti && (
            <Input
              id="contest-pin"
              label={setupCopy.pin}
              value={setup.pin}
              maxLength={setupCopy.pinLimits.max}
              autoComplete="off"
              onChange={changeText('pin')}
              hint={setupCopy.pinHint}
              error={errors.pin}
            />
            )}
            {!isMulti && <p className="text-sm text-muted">{setupCopy.singleNote}</p>}
          </Card>

          <Card className="flex flex-col gap-2">
            <h2 className="text-lg">{isTest ? 'Players' : 'Teams'}</h2>

            {isTest ? (
              <Input
                id="contest-max"
                label={setupCopy.maxParticipants}
                inputMode="numeric"
                value={setup.maxParticipants}
                onChange={changeText('maxParticipants')}
                error={errors.maxParticipants}
              />
            ) : (
              <>
                {isMulti && (
                  <Input id="contest-team-size" label={setupCopy.teamSize} inputMode="numeric" value={setup.teamSize} onChange={changeText('teamSize')} error={errors.teamSize} />
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  {[0, 1].map((index) => (
                    <Input
                      key={index}
                      id={`contest-team-${index}`}
                      label={setupCopy.teamNameLabel(index + 1)}
                      maxLength={setupCopy.teamNameMax}
                      value={setup.teamNames[index]}
                      onChange={changeTeam(index)}
                      error={index === 0 ? errors.teamNames : undefined}
                    />
                  ))}
                </div>
                <Switch id="sw-other" label={setupCopy.otherTeamCanAnswer} hint={setupCopy.otherTeamHint} checked={setup.otherTeamCanAnswer} onChange={change('otherTeamCanAnswer')} />
                {isMulti && (
                  <Switch id="sw-lock" label={setupCopy.lockTeammates} hint={setupCopy.lockHint} checked={setup.lockTeammates} onChange={change('lockTeammates')} />
                )}
              </>
            )}
            <Switch id="sw-auto" label={setupCopy.autoAdvance} hint={setupCopy.autoHint} checked={setup.autoAdvance} onChange={change('autoAdvance')} />
            <Switch id="sw-smart" label={setupCopy.smartGrading} hint={setupCopy.smartGradingHint} checked={setup.smartGrading !== false} onChange={change('smartGrading')} />

            <p className="text-sm text-muted">{copy.organiser}</p>
            {!isMulti && (
              <p className="text-sm text-muted">
                {copy.switchLead}{' '}
                <button type="button" onClick={() => setMode('multi')} className="cursor-pointer font-semibold text-action underline">
                  {copy.switchLink}
                </button>
              </p>
            )}
          </Card>
        </div>

        <QuestionPicker
          questions={all}
          loading={bank.loading}
          error={bank.error}
          onRetry={bank.reload}
          value={chosenIds}
          onChange={(next) => {
            setQuestionIds(next);
            setErrors((current) => ({ ...current, questions: undefined }));
          }}
          invalid={Boolean(errors.questions)}
        />

        {serverError && (
          <p role="alert" className="rounded-md bg-danger-soft px-4 py-3 text-sm text-danger">
            {serverError}
          </p>
        )}
        {progress && (
          <p role="status" className="text-sm text-muted">
            {progress}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button sound="success" onClick={() => submit('next')} disabled={Boolean(busy)}>
            {busy === 'next' ? copy.saving : isMulti ? copy.createQr : copy.createArena}
          </Button>
          <Button sound="success" variant="outline" onClick={() => submit('later')} disabled={Boolean(busy)}>
            {busy === 'later' ? copy.saving : copy.save}
          </Button>
          <Button to={ROUTES.start} variant="ghost">
            {copy.changeMode}
          </Button>
        </div>
        <p className="-mt-2 text-sm text-muted">{copy.saveNote}</p>
      </Container>
    </>
  );
}
