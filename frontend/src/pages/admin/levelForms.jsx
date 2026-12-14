import { Input, Select } from '../../components/ui/Input.jsx';
import Switch from '../../components/ui/Switch.jsx';
import { admin } from '../../content/admin.js';

/*
  Forms for the limits and features of an access level (LevelEditor) and for one user's personal changes on top of a level
  (OverrideEditor). Both turn the form state into the body the API expects.
*/
export const LIMIT_KEYS = ['dailyContests', 'maxParticipants', 'maxQuestionsPerContest', 'questionQuota'];
export const SWITCH_KEYS = ['resultsExport', 'writtenReview', 'insights', 'certificates'];
const TYPES = ['test', 'versus'];
const MODES = ['single', 'multi'];

const textOf = (value) => (value == null ? '' : String(value));
const numberOrNull = (text) => (String(text).trim() === '' ? null : Number(text));

/* ---------- a level ---------- */
export function levelToForm(level = {}) {
  const f = level.features || {};
  return {
    key: level.key || '',
    name: level.name || '',
    description: level.description || '',
    limits: Object.fromEntries(LIMIT_KEYS.map((k) => [k, textOf(level.limits?.[k])])),
    contestTypes: f.contestTypes || TYPES,
    deviceModes: f.deviceModes || MODES,
    switches: Object.fromEntries(SWITCH_KEYS.map((k) => [k, f[k] !== undefined ? Boolean(f[k]) : k !== 'certificates'])),
  };
}

export function formToLevel(form) {
  return {
    name: form.name.trim(),
    description: form.description.trim(),
    limits: Object.fromEntries(LIMIT_KEYS.map((k) => [k, numberOrNull(form.limits[k])])),
    features: { contestTypes: form.contestTypes, deviceModes: form.deviceModes, ...form.switches },
  };
}

function Checks({ legend, options, labels, value, onChange }) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2 border-0 p-0">
      <legend className="mb-1 p-0 text-sm font-semibold">{legend}</legend>
      {options.map((option) => (
        <label key={option} className="inline-flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={value.includes(option)}
            onChange={(e) => {
              const next = e.target.checked ? [...value, option] : value.filter((v) => v !== option);
              if (next.length) onChange(options.filter((o) => next.includes(o))); // at least one stays on
            }}
          />
          {labels[option]}
        </label>
      ))}
    </fieldset>
  );
}

export function LevelEditor({ form, onChange, defaults = {}, idPrefix = 'lv' }) {
  const c = admin.levels;
  const set = (patch) => onChange({ ...form, ...patch });
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Input id={`${idPrefix}-name`} label={c.name} maxLength={60} value={form.name} onChange={(e) => set({ name: e.target.value })} />
        <Input id={`${idPrefix}-desc`} label={c.description} maxLength={300} value={form.description} onChange={(e) => set({ description: e.target.value })} />
      </div>
      <div>
        <h3 className="text-base">{c.limits}</h3>
        <p className="mb-2 text-sm text-muted">{c.limitsHint}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {LIMIT_KEYS.map((k) => (
            <Input
              key={k}
              id={`${idPrefix}-${k}`}
              label={admin.limits[k].label}
              hint={admin.limits[k].hint || undefined}
              inputMode="numeric"
              placeholder={defaults[k] != null ? c.default(defaults[k]) : c.serverDefault}
              value={form.limits[k]}
              onChange={(e) => set({ limits: { ...form.limits, [k]: e.target.value.replace(/[^\d]/g, '') } })}
            />
          ))}
        </div>
      </div>
      <div>
        <h3 className="mb-2 text-base">{c.features}</h3>
        <div className="flex flex-col gap-3">
          <Checks legend={admin.features.contestTypes.label} options={TYPES} labels={admin.features.contestTypes.options} value={form.contestTypes} onChange={(v) => set({ contestTypes: v })} />
          <Checks legend={admin.features.deviceModes.label} options={MODES} labels={admin.features.deviceModes.options} value={form.deviceModes} onChange={(v) => set({ deviceModes: v })} />
          <div className="divide-y divide-line">
            {SWITCH_KEYS.map((k) => (
              <Switch key={k} id={`${idPrefix}-${k}`} label={admin.features[k].label} checked={form.switches[k]} onChange={(v) => set({ switches: { ...form.switches, [k]: v } })} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- one user's personal changes ---------- */
const pickList = (list, all) => (!list ? 'default' : all.every((x) => list.includes(x)) ? 'both' : list[0]);
const listOf = (choice, all) => (choice === 'default' ? undefined : choice === 'both' ? all : [choice]);

export function overridesToForm(overrides = {}) {
  const f = overrides.features || {};
  return {
    limits: Object.fromEntries(LIMIT_KEYS.map((k) => [k, textOf(overrides.limits?.[k])])),
    contestTypes: pickList(f.contestTypes, TYPES),
    deviceModes: pickList(f.deviceModes, MODES),
    switches: Object.fromEntries(SWITCH_KEYS.map((k) => [k, f[k] === undefined ? 'default' : f[k] ? 'on' : 'off'])),
  };
}

export function formToOverrides(form) {
  const limits = {};
  LIMIT_KEYS.forEach((k) => { const v = numberOrNull(form.limits[k]); if (v !== null) limits[k] = v; });
  const features = {};
  const types = listOf(form.contestTypes, TYPES);
  const modes = listOf(form.deviceModes, MODES);
  if (types) features.contestTypes = types;
  if (modes) features.deviceModes = modes;
  SWITCH_KEYS.forEach((k) => { if (form.switches[k] !== 'default') features[k] = form.switches[k] === 'on'; });
  const out = {};
  if (Object.keys(limits).length) out.limits = limits;
  if (Object.keys(features).length) out.features = features;
  return out;
}

export function OverrideEditor({ form, onChange, levelValues = {} }) {
  const d = admin.userDialog;
  const set = (patch) => onChange({ ...form, ...patch });
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {LIMIT_KEYS.map((k) => (
          <Input
            key={k}
            id={`ov-${k}`}
            label={admin.limits[k].label}
            inputMode="numeric"
            placeholder={levelValues[k] != null ? admin.levels.default(levelValues[k]) : d.useDefault}
            value={form.limits[k]}
            onChange={(e) => set({ limits: { ...form.limits, [k]: e.target.value.replace(/[^\d]/g, '') } })}
          />
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Select id="ov-types" label={admin.features.contestTypes.label} value={form.contestTypes} onChange={(e) => set({ contestTypes: e.target.value })}>
          <option value="default">{d.useDefault}</option>
          <option value="test">{admin.features.contestTypes.options.test} only</option>
          <option value="versus">{admin.features.contestTypes.options.versus} only</option>
          <option value="both">Both</option>
        </Select>
        <Select id="ov-modes" label={admin.features.deviceModes.label} value={form.deviceModes} onChange={(e) => set({ deviceModes: e.target.value })}>
          <option value="default">{d.useDefault}</option>
          <option value="single">{admin.features.deviceModes.options.single} only</option>
          <option value="multi">{admin.features.deviceModes.options.multi} only</option>
          <option value="both">Both</option>
        </Select>
        {SWITCH_KEYS.map((k) => (
          <Select key={k} id={`ov-${k}`} label={admin.features[k].label} value={form.switches[k]} onChange={(e) => set({ switches: { ...form.switches, [k]: e.target.value } })}>
            <option value="default">{d.useDefault}</option>
            <option value="on">{d.on}</option>
            <option value="off">{d.off}</option>
          </Select>
        ))}
      </div>
    </div>
  );
}
