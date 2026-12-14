import { useState } from 'react';
import Card from '../../components/ui/Card.jsx';
import Button from '../../components/ui/Button.jsx';
import Chip from '../../components/ui/Chip.jsx';
import Dialog from '../../components/ui/Dialog.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Loading, ErrorBlock } from '../../components/ui/StateBlock.jsx';
import { useApi } from '../../hooks/useApi';
import { useToast } from '../../hooks/useToast';
import { listLevels, createLevel, updateLevel } from '../../services/admin';
import { invalidate } from '../../store/cache';
import { admin } from '../../content/admin.js';
import { num } from '../../utils/adminFormat';
import { LevelEditor, levelToForm, formToLevel, LIMIT_KEYS, SWITCH_KEYS } from './levelForms.jsx';

const copy = admin.levels;

function Summary({ level }) {
  return (
    <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
      {LIMIT_KEYS.map((k) => (
        <li key={k}><Chip tone="neutral">{admin.limits[k].label}: {level.limits[k] == null ? 'default' : num(level.limits[k])}</Chip></li>
      ))}
      {SWITCH_KEYS.filter((k) => (level.features[k] ?? k !== 'certificates')).map((k) => <li key={k}><Chip tone="success">{admin.features[k].label}</Chip></li>)}
    </ul>
  );
}

export default function LevelsPage() {
  const toast = useToast();
  const data = useApi(listLevels, [], { key: 'admin-levels', ttl: 30_000 });
  const [editing, setEditing] = useState(null); // { isNew, form, users }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const start = (level) => { setError(''); setEditing(level ? { isNew: false, form: levelToForm(level), users: level.users } : { isNew: true, form: levelToForm(), users: 0 }); };

  async function save() {
    setBusy(true);
    setError('');
    try {
      const body = formToLevel(editing.form);
      if (editing.isNew) await createLevel({ key: editing.form.key.trim(), ...body });
      else await updateLevel(editing.form.key, body);
      invalidate('admin-');
      toast(editing.isNew ? copy.created : copy.saved);
      setEditing(null);
      data.reload();
    } catch (e) {
      setError(e.message || admin.errors.save);
    } finally {
      setBusy(false);
    }
  }

  if (data.loading && !data.data) return <Loading />;
  if (data.error && !data.data) return <ErrorBlock message={data.error} onRetry={data.reload} />;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-[62ch] text-muted">{copy.intro}</p>
        <Button onClick={() => start(null)}>{copy.add}</Button>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {data.data.items.map((level) => (
          <Card key={level.key} className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-xl">{level.name} <span className="font-mono text-sm font-normal text-muted">{level.key}</span></h2>
                {level.description && <p className="text-sm text-muted">{level.description}</p>}
              </div>
              <Chip tone="action">{copy.users(level.users)}</Chip>
            </div>
            <Summary level={level} />
            <div><Button variant="outline" size="sm" onClick={() => start(level)}>{copy.edit}</Button></div>
          </Card>
        ))}
      </div>

      <Dialog open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.isNew ? copy.add : `${copy.edit}: ${editing?.form.name}`} wide>
        {editing && (
          <div className="flex flex-col gap-4">
            {editing.isNew && <Input id="lv-key" label={copy.key} hint={copy.keyHint} maxLength={40} value={editing.form.key} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, key: e.target.value.toLowerCase() } })} />}
            {!editing.isNew && editing.users > 0 && <p className="rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">{copy.warnEdit(editing.users)}</p>}
            <LevelEditor form={editing.form} onChange={(form) => setEditing({ ...editing, form })} />
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            <div className="flex justify-end"><Button onClick={save} disabled={busy} sound="success">{editing.isNew ? copy.create : copy.save}</Button></div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
