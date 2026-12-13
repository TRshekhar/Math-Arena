import { useState } from 'react';
import Button from '../../../components/ui/Button.jsx';
import { Checkbox, Input, Select, Textarea } from '../../../components/ui/Input.jsx';
import { contest } from '../../../content/contest.js';

const copy = contest.questions;
const { time, limits } = copy;

// Fields for the form, from an existing question (edit) or empty (add).
function startValues(question) {
  const options = question?.options || {};
  return {
    questionText: question?.questionText || '',
    questionType: question?.questionType || copy.types[0].key,
    difficulty: question?.difficulty || copy.difficulties[0].key,
    category: question?.category || '',
    options: Object.fromEntries(copy.optionKeys.map((key) => [key, options[key] || ''])),
    correctAnswer: question?.correctAnswer || '',
    defaultTimeSeconds: String(question?.defaultTimeSeconds ?? time.default),
    idealTimeSeconds: question?.idealTimeSeconds ? String(question.idealTimeSeconds) : '',
  };
}

const isWhole = (value) => /^\d+$/.test(String(value).trim());

// onSubmit(body, { local }) may throw; the message is shown in the form.
// canUpload is false when the account's question limit is full: the question is then kept on this device only.
export default function QuestionForm({ question, onSubmit, onCancel, canUpload = true }) {
  const editing = Boolean(question);
  const [values, setValues] = useState(() => startValues(question));
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const [deviceOnly, setDeviceOnly] = useState(!canUpload);
  const isMcq = values.questionType === 'mcq';

  const set = (key) => (event) => {
    setValues((current) => ({ ...current, [key]: event.target.value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };
  const setOption = (key) => (event) => {
    setValues((current) => ({ ...current, options: { ...current.options, [key]: event.target.value } }));
    setErrors((current) => ({ ...current, [`option${key}`]: undefined }));
  };
  const changeType = (event) => {
    // The correct answer means something different for each type, so start it again.
    setValues((current) => ({ ...current, questionType: event.target.value, correctAnswer: '' }));
    setErrors({});
  };

  function validate() {
    const next = {};
    if (values.questionText.trim().length < limits.textMin) next.questionText = copy.errors.text(limits.textMin);
    if (isMcq) {
      copy.optionKeys.forEach((key) => {
        if (!values.options[key].trim()) next[`option${key}`] = copy.errors.option;
      });
      if (!values.correctAnswer) next.correctAnswer = copy.errors.correctMcq;
    } else if (!values.correctAnswer.trim()) {
      next.correctAnswer = copy.errors.correctText;
    }
    const seconds = Number(values.defaultTimeSeconds);
    if (!isWhole(values.defaultTimeSeconds) || seconds < time.min || seconds > time.max) {
      next.defaultTimeSeconds = copy.errors.time(time.min, time.max);
    }
    if (values.idealTimeSeconds.trim() && (!isWhole(values.idealTimeSeconds) || Number(values.idealTimeSeconds) < 1)) {
      next.idealTimeSeconds = copy.errors.ideal;
    }
    return next;
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setServerError('');
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length) {
      requestAnimationFrame(() => event.target.querySelector('[aria-invalid="true"]')?.focus());
      return;
    }

    const body = {
      questionText: values.questionText.trim(),
      questionType: values.questionType,
      difficulty: values.difficulty,
      category: values.category.trim() || null,
      options: isMcq
        ? Object.fromEntries(copy.optionKeys.map((key) => [key, values.options[key].trim()]))
        : null,
      correctAnswer: values.correctAnswer.trim(),
      defaultTimeSeconds: Number(values.defaultTimeSeconds),
      idealTimeSeconds: values.idealTimeSeconds.trim() ? Number(values.idealTimeSeconds) : null,
    };

    setBusy(true);
    try {
      await onSubmit(body, { local: !canUpload || deviceOnly });
    } catch (error) {
      setServerError(error.message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Textarea
        id="q-text"
        label={copy.fields.text}
        rows={3}
        maxLength={limits.textMax}
        value={values.questionText}
        onChange={set('questionText')}
        error={errors.questionText}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Select id="q-type" label={copy.fields.type} value={values.questionType} onChange={changeType}>
          {copy.types.map((item) => (
            <option key={item.key} value={item.key}>
              {item.label}
            </option>
          ))}
        </Select>
        <Select id="q-difficulty" label={copy.fields.difficulty} value={values.difficulty} onChange={set('difficulty')}>
          {copy.difficulties.map((item) => (
            <option key={item.key} value={item.key}>
              {item.label}
            </option>
          ))}
        </Select>
        <Input
          id="q-category"
          label={copy.fields.category}
          maxLength={limits.categoryMax}
          value={values.category}
          onChange={set('category')}
        />
      </div>

      {isMcq ? (
        <>
          <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
            <legend className="mb-1 text-sm font-semibold">{copy.fields.options}</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {copy.optionKeys.map((key) => (
                <Input
                  key={key}
                  id={`q-option-${key}`}
                  label={copy.fields.option(key)}
                  maxLength={limits.optionMax}
                  value={values.options[key]}
                  onChange={setOption(key)}
                  error={errors[`option${key}`]}
                />
              ))}
            </div>
          </fieldset>
          <Select
            id="q-correct"
            label={copy.fields.correctMcq}
            value={values.correctAnswer}
            onChange={set('correctAnswer')}
            error={errors.correctAnswer}
          >
            <option value="">—</option>
            {copy.optionKeys.map((key) => (
              <option key={key} value={key}>
                {copy.fields.option(key)}
              </option>
            ))}
          </Select>
        </>
      ) : (
        <Input
          id="q-correct"
          label={copy.fields.correctText}
          value={values.correctAnswer}
          onChange={set('correctAnswer')}
          error={errors.correctAnswer}
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          id="q-time"
          label={copy.fields.time}
          inputMode="numeric"
          value={values.defaultTimeSeconds}
          onChange={set('defaultTimeSeconds')}
          error={errors.defaultTimeSeconds}
        />
        <Input
          id="q-ideal"
          label={copy.fields.ideal}
          hint={copy.fields.idealHint}
          inputMode="numeric"
          value={values.idealTimeSeconds}
          onChange={set('idealTimeSeconds')}
          error={errors.idealTimeSeconds}
        />
      </div>

      {!editing && (
        <div className="flex flex-col gap-1">
          <Checkbox id="q-device-only" checked={!canUpload || deviceOnly} disabled={!canUpload} onChange={(event) => setDeviceOnly(event.target.checked)}>
            {copy.deviceOnly}
          </Checkbox>
          <p className="text-sm text-muted">{canUpload ? copy.deviceHint : copy.deviceOnlyFull}</p>
        </div>
      )}

      {serverError && (
        <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
          {serverError}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={busy}>
          {editing ? copy.update : copy.save}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {copy.cancel}
        </Button>
      </div>
    </form>
  );
}
