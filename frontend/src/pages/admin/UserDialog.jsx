import { useEffect, useState } from 'react';
import Dialog from '../../components/ui/Dialog.jsx';
import Button from '../../components/ui/Button.jsx';
import Chip from '../../components/ui/Chip.jsx';
import { Input, Select, Textarea } from '../../components/ui/Input.jsx';
import { Loading } from '../../components/ui/StateBlock.jsx';
import { useApi } from '../../hooks/useApi';
import { useToast } from '../../hooks/useToast';
import { getAdminUser, listLevels, setUserLevel } from '../../services/admin';
import { invalidate } from '../../store/cache';
import { admin } from '../../content/admin.js';
import { num, dateText, dateTimeText } from '../../utils/adminFormat';
import { OverrideEditor, overridesToForm, formToOverrides, LIMIT_KEYS, SWITCH_KEYS } from './levelForms.jsx';

const copy = admin.userDialog;

// An end date picked as a day means the end of that day in India.
const endOfDay = (date) => (date ? new Date(`${date}T23:59:59+05:30`).toISOString() : null);
const dayOf = (iso) => (iso ? new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : '');
const tomorrow = () => new Date(Date.now() + 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

function Effective({ ent }) {
  const f = admin.features;
  return (
    <dl className="m-0 grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
      {LIMIT_KEYS.map((k) => (
        <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{admin.limits[k].label}</dt><dd className="m-0 font-mono">{num(ent.limits[k])}</dd></div>
      ))}
      <div className="flex justify-between gap-3"><dt className="text-muted">{f.contestTypes.label}</dt><dd className="m-0 font-mono">{ent.features.contestTypes.map((t) => f.contestTypes.options[t]).join(', ')}</dd></div>
      <div className="flex justify-between gap-3"><dt className="text-muted">{f.deviceModes.label}</dt><dd className="m-0 font-mono">{ent.features.deviceModes.map((t) => f.deviceModes.options[t]).join(', ')}</dd></div>
      {SWITCH_KEYS.map((k) => (
        <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{f[k].label}</dt><dd className="m-0 font-mono">{ent.features[k] ? copy.on : copy.off}</dd></div>
      ))}
    </dl>
  );
}

export default function UserDialog({ userId, onClose, onSaved }) {
  const toast = useToast();
  const open = userId != null;
  const user = useApi(() => (open ? getAdminUser(userId) : Promise.resolve(null)), [userId]);
  const levels = useApi(listLevels, [], { key: 'admin-levels' });
  const [levelKey, setLevelKey] = useState('free');
  const [expires, setExpires] = useState('');
  const [form, setForm] = useState(() => overridesToForm());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const u = user.data;
    if (!u) return;
    setLevelKey(u.levelKey);
    setExpires(dayOf(u.levelExpiresAt));
    setForm(overridesToForm(u.overrides));
    setNote('');
    setError('');
  }, [user.data]);

  const items = levels.data?.items || [];
  const picked = items.find((l) => l.key === levelKey);

  async function save() {
    setBusy(true);
    setError('');
    try {
      await setUserLevel(userId, { levelKey, expiresAt: endOfDay(expires), overrides: formToOverrides(form), note: note.trim() || undefined });
      invalidate('admin-');
      toast(copy.saved);
      onSaved?.();
      onClose();
    } catch (e) {
      setError(e.message || admin.errors.save);
    } finally {
      setBusy(false);
    }
  }

  const u = user.data;
  return (
    <Dialog open={open} onClose={onClose} title={u ? copy.title(u.name) : '…'} wide>
      {user.loading && !u && <Loading />}
      {user.error && <p role="alert" className="text-danger">{user.error}</p>}
      {u && (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted">{u.email}</span>
            {u.role === 'super_admin' && <Chip tone="action">{admin.users.superAdmin}</Chip>}
            <Chip tone="neutral">{admin.users.cols[5]} {dateText(u.createdAt)}</Chip>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            {[[copy.stats.contests, u.contests], [copy.stats.players, u.participants], [copy.stats.questions, `${u.questionCount}${u.questionQuota != null ? ` / ${u.questionQuota}` : ''}`]].map(([label, value]) => (
              <div key={label} className="rounded-md bg-alt p-3"><p className="font-display text-xl font-extrabold tabular-nums">{typeof value === 'number' ? num(value) : value}</p><p className="text-xs text-muted">{label}</p></div>
            ))}
          </div>

          <section className="flex flex-col gap-2">
            <h3 className="text-base">{copy.effective}</h3>
            {u.entitlements.expired && <p className="rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">{copy.expired}</p>}
            <Effective ent={u.entitlements} />
          </section>

          <section className="flex flex-col gap-3 border-t border-line pt-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Select id="ud-level" label={copy.level} value={levelKey} onChange={(e) => setLevelKey(e.target.value)}>
                {items.map((l) => <option key={l.key} value={l.key}>{l.name}</option>)}
              </Select>
              <Input id="ud-expires" label={copy.expires} type="date" min={tomorrow()} value={expires} onChange={(e) => setExpires(e.target.value)} hint={copy.expiresHint} />
            </div>
            <div>
              <h3 className="text-base">{copy.overrides}</h3>
              <p className="mb-3 text-sm text-muted">{copy.overridesHint}</p>
              <OverrideEditor form={form} onChange={setForm} levelValues={picked ? { ...picked.limits } : {}} />
            </div>
            <Textarea id="ud-note" label={copy.note} rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            <div className="flex justify-end"><Button onClick={save} disabled={busy || !items.length} sound="success">{copy.save}</Button></div>
          </section>

          <section className="flex flex-col gap-2 border-t border-line pt-4">
            <h3 className="text-base">{copy.history}</h3>
            {u.history.length === 0 ? <p className="text-sm text-muted">{copy.noHistory}</p> : (
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm">
                {u.history.map((h) => (
                  <li key={h.id} className="flex flex-wrap gap-x-3">
                    <span className="font-mono text-muted">{dateTimeText(h.at)}</span>
                    <span>{admin.audit.actions[h.action] || h.action}: {h.details?.before?.levelKey} → {h.details?.after?.levelKey}</span>
                    <span className="text-muted">{h.admin}{h.details?.note ? ` · ${h.details.note}` : ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </Dialog>
  );
}
