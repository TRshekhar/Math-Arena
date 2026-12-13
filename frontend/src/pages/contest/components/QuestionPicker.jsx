import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../../../components/ui/Button.jsx';
import Card from '../../../components/ui/Card.jsx';
import Chip from '../../../components/ui/Chip.jsx';
import { Input } from '../../../components/ui/Input.jsx';
import { Empty, ErrorBlock, Loading } from '../../../components/ui/StateBlock.jsx';
import { contest } from '../../../content/contest.js';
import { ROUTES } from '../../../config/routes';

const copy = contest.dashboard.picker;
const types = contest.questions.types;
const typeLabel = (key) => types.find((item) => item.key === key)?.label || key;

// Choose questions from the person's bank and set their order.
// `value` is the list of chosen question ids in order; `onChange` receives the new list.
export default function QuestionPicker({ questions, loading, error, onRetry, value, onChange, invalid }) {
  const [search, setSearch] = useState('');
  const byId = useMemo(() => new Map(questions.map((question) => [question.id, question])), [questions]);
  const chosen = value.filter((id) => byId.has(id)).map((id) => byId.get(id));
  const word = search.trim().toLowerCase();
  const shown = questions.filter((question) => !word || String(question.questionText).toLowerCase().includes(word));
  const seconds = chosen.reduce((sum, question) => sum + (Number(question.defaultTimeSeconds) || 0), 0);

  const add = (id) => !value.includes(id) && onChange([...value, id]);
  const remove = (id) => onChange(value.filter((item) => item !== id));
  const move = (id, step) => {
    const from = value.indexOf(id);
    const to = from + step;
    if (from < 0 || to < 0 || to >= value.length) return;
    const next = [...value];
    [next[from], next[to]] = [next[to], next[from]];
    onChange(next);
  };

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg">{copy.title}</h2>
        <p className="text-sm text-muted">{copy.intro}</p>
      </div>

      {loading && <Loading />}
      {error && <ErrorBlock message={`${copy.loadError} ${error}`} onRetry={onRetry} />}

      {!loading && !error && questions.length === 0 && (
        <Empty
          action={
            <Button to={`${ROUTES.start}#questions`} variant="outline">
              {copy.manage}
            </Button>
          }
        >
          {copy.emptyBank}
        </Empty>
      )}

      {!loading && !error && questions.length > 0 && (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <section aria-label={copy.available} className="flex min-w-0 flex-col gap-3">
            <div className="flex items-end gap-2">
              <Input
                id="pick-search"
                className="flex-1"
                label={copy.available}
                placeholder={copy.search}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <Button variant="outline" onClick={() => onChange([...value, ...shown.map((q) => q.id).filter((id) => !value.includes(id))])}>
                {copy.addAll}
              </Button>
            </div>
            <ul className="m-0 flex max-h-96 list-none flex-col overflow-auto rounded-md border border-line p-0">
              {shown.length === 0 && <li className="px-4 py-3 text-sm text-muted">{copy.noMatch}</li>}
              {shown.map((question) => {
                const isChosen = value.includes(question.id);
                return (
                  <li key={question.id} className="flex items-start justify-between gap-3 border-b border-line px-4 py-3 last:border-b-0">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold">{question.questionText}</p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        <Chip tone={question.origin === 'local' ? 'warn' : 'success'}>{question.origin === 'local' ? copy.notUploaded : copy.uploaded}</Chip>
                        <Chip tone="neutral">{typeLabel(question.questionType)}</Chip>
                        {question.difficulty && <Chip tone="neutral">{question.difficulty}</Chip>}
                        {question.defaultTimeSeconds && <Chip tone="neutral">{question.defaultTimeSeconds}s</Chip>}
                      </div>
                    </div>
                    {isChosen ? (
                      <Chip tone="success">{copy.added}</Chip>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => add(question.id)}>
                        {copy.add}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
            <Link to={`${ROUTES.start}#questions`} className="self-start text-sm font-semibold text-action">
              {copy.manage}
            </Link>
          </section>

          <section aria-label={copy.order} className="flex min-w-0 flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{copy.order}</h3>
              <div className="flex items-center gap-2">
                <Chip tone={chosen.length ? 'action' : 'neutral'}>{copy.count(chosen.length)}</Chip>
                {chosen.length > 0 && (
                  <Button size="sm" variant="ghost" onClick={() => onChange([])}>
                    {copy.clear}
                  </Button>
                )}
              </div>
            </div>

            {chosen.length === 0 ? (
              <p
                role={invalid ? 'alert' : undefined}
                className={invalid ? 'rounded-md bg-danger-soft px-4 py-3 text-sm text-danger' : 'rounded-md border border-dashed border-line px-4 py-6 text-sm text-muted'}
              >
                {invalid ? contest.dashboard.errors.questions : copy.emptyOrder}
              </p>
            ) : (
              <>
                <ol className="m-0 flex max-h-96 list-none flex-col overflow-auto rounded-md border border-line p-0">
                  {chosen.map((question, index) => (
                    <li key={question.id} className="flex items-center gap-3 border-b border-line px-3 py-2.5 last:border-b-0">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-sm bg-action font-mono text-xs font-semibold text-white">
                        {index + 1}
                      </span>
                      <p className="min-w-0 flex-1 break-words text-sm font-semibold">
                        {question.questionText}
                        {question.origin === 'local' && <span className="ml-2 align-middle"><Chip tone="warn">{copy.notUploaded}</Chip></span>}
                      </p>
                      <div className="flex shrink-0 items-center gap-1">
                        <IconButton label={copy.up} disabled={index === 0} onClick={() => move(question.id, -1)}>
                          ↑
                        </IconButton>
                        <IconButton label={copy.down} disabled={index === chosen.length - 1} onClick={() => move(question.id, 1)}>
                          ↓
                        </IconButton>
                        <IconButton label={copy.remove} onClick={() => remove(question.id)}>
                          ×
                        </IconButton>
                      </div>
                    </li>
                  ))}
                </ol>
                {seconds > 0 && <p className="text-sm text-muted">{copy.total(seconds)}</p>}
                {chosen.some((question) => question.origin === 'local') && <p className="text-sm text-muted">{copy.autoUpload}</p>}
              </>
            )}
          </section>
        </div>
      )}
    </Card>
  );
}

function IconButton({ label, children, ...rest }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="grid h-8 w-8 cursor-pointer place-items-center rounded-md border border-line bg-surface text-base leading-none hover:bg-alt disabled:cursor-not-allowed disabled:opacity-40"
      {...rest}
    >
      {children}
    </button>
  );
}
