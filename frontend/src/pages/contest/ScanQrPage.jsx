import { sfx } from '../../lib/sound';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Container from '../../components/ui/Container.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Chip from '../../components/ui/Chip.jsx';
import Switch from '../../components/ui/Switch.jsx';
import { ErrorBlock, Loading } from '../../components/ui/StateBlock.jsx';
import QrCode from './components/QrCode.jsx';
import { useContest } from '../../context/ContestContext.jsx';
import { useLobby } from '../../arena/lobby/useLobby';
import { useToast } from '../../hooks/useToast';
import { contest } from '../../content/contest.js';
import { useJoinBase } from '../../hooks/useJoinBase';
import { ROUTES } from '../../config/routes';
import { usePageTitle } from '../../hooks/usePageTitle';
import { initialsOf } from '../../utils/validators';

const copy = contest.scan;

function Member({ person, tone, onRemove, onBan, moveLabel, onMove }) {
  return (
    <li className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0">
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-sm font-mono text-xs font-semibold text-white ${tone === 'red' ? 'bg-rival' : 'bg-action'}`}>
        {initialsOf(person.name)}
      </span>
      <span className="min-w-0 flex-1 truncate font-semibold">{person.name}</span>
      {onMove && <Button sound="tap" size="sm" variant="ghost" onClick={() => onMove(person)}>{moveLabel}</Button>}
      <Button size="sm" variant="outline" onClick={() => onRemove(person)}>{copy.remove}</Button>
      <Button size="sm" variant="danger" title={copy.banHint} onClick={() => onBan(person)}>{copy.ban}</Button>
    </li>
  );
}

// One group: a QR code (its join link carries the team) and the people who joined through it.
function GroupCard({ label, link, tone, people, max, full, onRemove, onBan, onCopy, waiting = 0, onAllowAll, moveLabel, onMove }) {
  const band = tone === 'red' ? 'bg-rival' : 'bg-action';
  return (
    <Card padded={false} className="overflow-hidden">
      <div className={`${band} flex items-center justify-between gap-3 px-5 py-3 text-white`}>
        <h2 className="truncate font-display text-lg font-extrabold uppercase tracking-[0.05em]">{label}</h2>
        <span className="flex items-center gap-2">
          {full && <span className="rounded-xs bg-white px-2 py-0.5 font-mono text-xs font-semibold text-danger">{copy.full}</span>}
          {waiting > 0 && <button type="button" onClick={() => { sfx.play("success"); onAllowAll(); }} className="rounded-xs bg-white px-2.5 py-1 text-xs font-semibold text-ink hover:bg-alt">{copy.allowAll(waiting)}</button>}
          <span className="font-mono text-sm font-semibold">{copy.count(people.length, max)}</span>
        </span>
      </div>
      <div className="flex flex-col items-center gap-3 border-b border-line p-5">
        <QrCode value={link} label={copy.scanTeam(label)} />
        <p className="break-all text-center font-mono text-xs text-muted">{link}</p>
        <Button size="sm" variant="ghost" onClick={() => onCopy(link)}>{copy.copy}</Button>
      </div>
      <ul className="m-0 list-none px-5 py-2" aria-live="polite">
        {people.length === 0 && <li className="py-4 text-sm text-muted">{copy.empty}</li>}
        {people.map((person) => <Member key={person.id} person={person} tone={tone} onRemove={onRemove} onBan={onBan} moveLabel={moveLabel} onMove={onMove} />)}
      </ul>
    </Card>
  );
}

export default function ScanQrPage() {
  usePageTitle('Scan to join');
  const toast = useToast();
  const { created, setup, setSetup, name } = useContest();
  const [pinDraft, setPinDraft] = useState('');
  const settings = created?.raw?.settings || {};
  const isVersus = (created?.type || setup.contestType) !== 'test';
  const teamNames = (Array.isArray(settings.teamNames) ? settings.teamNames : setup.teamNames) || [];
  const limit = Number((isVersus ? settings.teamSize ?? setup.teamSize : settings.maxParticipants ?? setup.maxParticipants) || 0) || 1;

  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);
  const lobby = useLobby({ contestId: created?.id, teamSize: limit, isVersus });

  const code = lobby.code || created?.joinCode || '';
  const joinAddress = useJoinBase();
  const [addressDraft, setAddressDraft] = useState('');
  const base = `${joinAddress.base}/join/${code}`;
  const names = useMemo(() => [teamNames[0] || copy.team(1), teamNames[1] || copy.team(2)], [teamNames]);

  // Re-opening a contest that is already running belongs on the live screen, not the QR page.
  useEffect(() => {
    if (lobby.started) navigate(ROUTES.arena, { replace: true });
  }, [lobby.started, navigate]);

  const ready = isVersus ? [1, 2].every((t) => lobby.participants.some((p) => p.team === t)) : lobby.participants.length > 0;
  const savePin = async () => {
    const next = pinDraft.trim();
    if (next.length < 4) { toast(copy.pinShort); return; }
    try {
      await lobby.changePin(next);
      setSetup((current) => ({ ...current, pin: next }));
      setPinDraft('');
      toast(copy.pinChanged);
    } catch (error) {
      toast(error.code === 'TIMEOUT' || error.code === 'VALIDATION' ? copy.pinUnsupported : error.message);
    }
  };
  const start = async () => {
    // The battle itself begins on the welcome page of the Arena, with its own Start button.
    setStarting(true);
    navigate(ROUTES.arena);
  };

  if (!created?.id) {
    return (
      <>
        <PageHeader eyebrow={copy.eyebrow} title={copy.noContest} subtitle={copy.noContestText} />
        <Container><Button to={ROUTES.dashboard} variant="ghost">{copy.back}</Button></Container>
      </>
    );
  }

  const copyLink = async (link) => {
    try {
      await navigator.clipboard.writeText(link);
      toast(copy.copied);
    } catch {
      toast(link);
    }
  };

  const teamPeople = (team) => lobby.participants.filter((p) => p.team === team);

  return (
    <>
      <PageHeader eyebrow={copy.eyebrow} title={name || created.name || copy.title} subtitle={isVersus ? copy.subtitleVersus : copy.subtitleTest}>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {code && <Chip tone="action">{copy.joinCode} {code}</Chip>}
          {setup.pin && <Chip tone="neutral">{copy.pin} {setup.pin}</Chip>}
          {lobby.status === 'offline' && <Chip tone="warn">{copy.offline}</Chip>}
        </div>
      </PageHeader>

      <Container className="flex flex-col gap-5 pb-12">
        {lobby.status === 'connecting' && <Loading label={copy.connecting} />}
        {lobby.status === 'error' && <ErrorBlock message={lobby.error} />}

        {(lobby.status === 'ready' || lobby.status === 'offline') && (
          <>
            <Card className="flex flex-col gap-2">
              <label htmlFor="join-pin" className="text-sm font-semibold">{copy.pinChange}</label>
              <div className="flex flex-wrap gap-2">
                <input
                  id="join-pin"
                  type="text"
                  autoComplete="off"
                  maxLength={32}
                  placeholder={setup.pin ? `${copy.pin}: ${setup.pin}` : copy.pin}
                  value={pinDraft}
                  onChange={(event) => setPinDraft(event.target.value)}
                  className="h-11 min-w-0 flex-1 rounded-sm border border-line bg-surface px-3 font-mono text-sm"
                />
                <Button sound="success" size="sm" variant="outline" disabled={!pinDraft.trim()} onClick={savePin}>{copy.pinSave}</Button>
              </div>
              <p className="text-sm text-muted">{copy.pinChangeHint}</p>
            </Card>

            {(joinAddress.onlyLocal || joinAddress.custom) && (
            <Card className="flex flex-col gap-2">
              <label htmlFor="join-address" className="text-sm font-semibold">{copy.addressLabel}</label>
              <div className="flex flex-wrap gap-2">
                <input
                  id="join-address"
                  type="url"
                  inputMode="url"
                  placeholder={joinAddress.base}
                  value={addressDraft}
                  onChange={(event) => setAddressDraft(event.target.value)}
                  className="h-11 min-w-0 flex-1 rounded-sm border border-line bg-surface px-3 font-mono text-sm"
                />
                <Button sound="success" size="sm" variant="outline" onClick={() => { joinAddress.save(addressDraft); toast(copy.addressSaved); }}>{copy.addressSave}</Button>
                {joinAddress.custom && <Button size="sm" variant="ghost" onClick={() => { setAddressDraft(''); joinAddress.save(''); }}>{copy.addressReset}</Button>}
              </div>
              <p className={`text-sm ${joinAddress.onlyLocal ? 'text-warn' : 'text-muted'}`}>{joinAddress.onlyLocal ? copy.addressLocal : copy.addressHint(joinAddress.base)}</p>
            </Card>
            )}

            <Card className="grid gap-x-8 sm:grid-cols-2">
              <Switch id="sw-auto" label={copy.autoApprove} hint={copy.autoApproveHint} checked={lobby.autoApprove} onChange={lobby.setAutoApprove} />
              <Switch id="sw-open" label={copy.joinOpen} hint={copy.joinOpenHint} checked={lobby.joinOpen} onChange={lobby.setJoinOpen} />
            </Card>

            {lobby.notice && (
              <p role="alert" className="flex items-center justify-between gap-3 rounded-md bg-warn-soft px-4 py-3 text-sm text-warn">
                <span>{lobby.notice}</span>
                <button type="button" onClick={lobby.clearNotice} className="font-semibold underline">OK</button>
              </p>
            )}

            {lobby.pending.length > 0 && (
              <Card className="flex flex-col gap-1">
                <h2 className="text-lg">{copy.pendingTitle} <Chip tone="warn">{lobby.pending.length}</Chip></h2>
                <ul className="m-0 list-none p-0">
                  {lobby.pending.map((request) => (
                    <li key={request.requestId} className="flex flex-wrap items-center gap-2 border-b border-line py-2.5 last:border-b-0">
                      <span className="min-w-0 flex-1 truncate font-semibold">
                        {request.name}
                        {request.team && <span className="ml-2 text-sm font-normal text-muted">{names[request.team - 1]}</span>}
                      </span>
                      {isVersus && !request.team ? (
                        [1, 2].map((team) => (
                          <Button key={team} size="sm" variant="outline" disabled={lobby.isFull(team)} onClick={() => lobby.approve(request.requestId, team)}>
                            {copy.toTeam(team)}
                          </Button>
                        ))
                      ) : (
                        <Button size="sm" variant="success" disabled={isVersus ? lobby.isFull(request.team) : lobby.isFull(0)} onClick={() => lobby.approve(request.requestId, request.team || undefined)}>
                          {copy.approve}
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => lobby.reject(request.requestId)}>{copy.rejectButton}</Button>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            {isVersus ? (
              <div className="grid items-start gap-5 md:grid-cols-2">
                {[1, 2].map((team) => (
                  <GroupCard
                    key={team}
                    label={names[team - 1]}
                    link={`${base}?team=${team}`}
                    tone={team === 1 ? 'blue' : 'red'}
                    people={teamPeople(team)}
                    max={limit}
                    full={lobby.isFull(team)}
                    onRemove={lobby.kick}
                    onBan={lobby.ban}
                    onCopy={copyLink}
                    waiting={lobby.pending.filter((r) => r.team === team).length}
                    onAllowAll={() => lobby.approveTeam(team)}
                    moveLabel={copy.moveTo(names[2 - team])}
                    onMove={(person) => lobby.move(person, team === 1 ? 2 : 1)}
                  />
                ))}
              </div>
            ) : (
              <div className="mx-auto w-full max-w-[520px]">
                <GroupCard label={copy.everyone} link={base} tone="blue" people={lobby.participants} max={limit} full={lobby.isFull(0)} onRemove={lobby.kick} onBan={lobby.ban} onCopy={copyLink} />
              </div>
            )}

            {lobby.banned.length > 0 && (
              <Card className="flex flex-col gap-2">
                <h2 className="text-lg">{copy.banned}</h2>
                <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                  {lobby.banned.map((banned) => (
                    <li key={banned} className="flex items-center gap-2 rounded-sm bg-alt px-3 py-1.5">
                      <span className="font-mono text-sm">{banned}</span>
                      <button type="button" onClick={() => lobby.unban(banned)} className="text-sm font-semibold text-action underline-offset-2 hover:underline">{copy.unban}</button>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button sound="start" variant="success" size="lg" disabled={!ready || starting || lobby.status !== 'ready'} onClick={start}>{starting ? '…' : copy.startContest}</Button>
              <Button to={ROUTES.dashboard} variant="ghost">{copy.back}</Button>
              {!ready && <p className="text-sm text-muted">{isVersus ? copy.needBothTeams : copy.needPlayer}</p>}
            </div>
          </>
        )}
      </Container>
    </>
  );
}
