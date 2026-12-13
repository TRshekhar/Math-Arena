import { useMemo, useState } from 'react';
import Button from '../../../components/ui/Button.jsx';
import Card from '../../../components/ui/Card.jsx';
import Chip from '../../../components/ui/Chip.jsx';
import Dialog from '../../../components/ui/Dialog.jsx';
import { Input, Select } from '../../../components/ui/Input.jsx';
import { Empty, ErrorBlock, Loading } from '../../../components/ui/StateBlock.jsx';
import QuestionForm from './QuestionForm.jsx';
import QuestionImportDialog from './QuestionImportDialog.jsx';
import { deleteQuestion, updateQuestion } from '../../../services/questions';
import { removeLocal, updateLocal } from '../../../services/localQuestions';
import { loadBank, moveToDevice, saveQuestion, uploadLocalQuestion } from '../../../services/questionBank';
import { useApi } from '../../../hooks/useApi';
import { useToast } from '../../../hooks/useToast';
import { useAuth } from '../../../context/AuthContext.jsx';
import { contest } from '../../../content/contest.js';

const copy = contest.questions;
const labelOf = (list, key) => list.find((item) => item.key === key)?.label || key;
const tone = { easy: 'success', medium: 'action', hard: 'warn' };
const noFilters = { search: '', type: '', difficulty: '', category: '', status: '' };

// The question bank: add, edit, delete, filter, import, and upload device-only questions.
export default function QuestionsSection() {
  const toast = useToast();
  const { user } = useAuth();
  const { data, loading, error, reload } = useApi(loadBank, [], { key: 'questions' });
  const all = data?.all || [];
  const serverCount = data?.server.length || 0;
  const localItems = (data?.local || []);

  // form: null (closed), 'new', or the question being edited
  const [form, setForm] = useState(null);
  const [importing, setImporting] = useState(false);
  const [confirming, setConfirming] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState(noFilters);

  const limit = user?.questionQuota ?? copy.maxTotal;
  const remaining = Math.max(0, limit - serverCount);

  const categories = useMemo(() => [...new Set(all.map((question) => question.category).filter(Boolean))].sort(), [all]);
  const activeCount = Object.values(filters).filter(Boolean).length;
  const shown = all.filter((question) => {
    const word = filters.search.trim().toLowerCase();
    return (
      (!word || String(question.questionText).toLowerCase().includes(word)) &&
      (!filters.type || question.questionType === filters.type) &&
      (!filters.difficulty || question.difficulty === filters.difficulty) &&
      (!filters.category || question.category === filters.category) &&
      (!filters.status || question.origin === filters.status)
    );
  });
  const setFilter = (key) => (event) => setFilters((current) => ({ ...current, [key]: event.target.value }));

  async function save(body, { local }) {
    if (form === 'new') {
      await saveQuestion(body, { local });
      toast(local ? copy.savedLocal : copy.saved);
    } else if (form.origin === 'local') {
      updateLocal(form.id, body);
      toast(copy.updated);
    } else {
      await updateQuestion(form.id, body);
      toast(copy.updated);
    }
    setForm(null);
    reload();
  }

  async function remove(question) {
    try {
      if (question.origin === 'local') removeLocal(question.id);
      else await deleteQuestion(question.id);
      toast(copy.removed);
      setConfirming(null);
      reload();
    } catch (failure) {
      toast(failure.message);
    }
  }

  async function upload(question) {
    try {
      await uploadLocalQuestion(question);
      toast(copy.uploadedOne);
    } catch (failure) {
      toast(failure.message);
    }
    reload();
  }

  async function keepOnDevice(question) {
    try {
      await moveToDevice(question);
      toast(copy.keptOnDevice);
    } catch (failure) {
      toast(failure.message || copy.keepError);
    }
    reload();
  }

  async function uploadAll() {
    setUploading(true);
    const batch = localItems.slice(0, remaining);
    let done = 0;
    for (const question of batch) {
      try {
        await uploadLocalQuestion(question);
        done += 1;
      } catch (failure) {
        toast(failure.message);
        break;
      }
    }
    toast(copy.uploadedMany(done, localItems.length - done));
    setUploading(false);
    reload();
  }

  return (
    <section id="questions" aria-labelledby="questions-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="questions-title" className="text-2xl">
          {copy.title}
        </h2>
        <p className="text-muted">{copy.intro}</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => setForm('new')}>{copy.add}</Button>
        <Button variant="outline" onClick={() => setImporting(true)}>
          {copy.import.button}
        </Button>
        <Button
          variant={filtersOpen || activeCount ? 'primary' : 'outline'}
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen((open) => !open)}
        >
          {copy.filter.button}
          {activeCount > 0 && ` (${activeCount})`}
        </Button>
        {localItems.length > 0 && (
          <Button variant="outline" onClick={uploadAll} disabled={uploading || remaining < 1} title={remaining < 1 ? copy.uploadFull : undefined}>
            {copy.uploadAll}
          </Button>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          <Chip tone="neutral">{copy.quota(serverCount, limit)}</Chip>
          {localItems.length > 0 && <Chip tone="warn">{copy.localCount(localItems.length)}</Chip>}
        </div>
      </div>

      {remaining < 1 && !loading && !error && <p className="text-sm text-warn">{copy.limitReached(limit)}</p>}

      {filtersOpen && (
        <Card className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Input id="f-search" label={copy.filter.search} placeholder={copy.filter.searchPlaceholder} value={filters.search} onChange={setFilter('search')} />
          <Select id="f-status" label={copy.filter.status} value={filters.status} onChange={setFilter('status')}>
            <option value="">{copy.filter.all}</option>
            <option value="server">{copy.uploaded}</option>
            <option value="local">{copy.notUploaded}</option>
          </Select>
          <Select id="f-type" label={copy.filter.type} value={filters.type} onChange={setFilter('type')}>
            <option value="">{copy.filter.all}</option>
            {copy.types.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </Select>
          <Select id="f-difficulty" label={copy.filter.difficulty} value={filters.difficulty} onChange={setFilter('difficulty')}>
            <option value="">{copy.filter.all}</option>
            {copy.difficulties.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </Select>
          <Select id="f-category" label={copy.filter.category} value={filters.category} onChange={setFilter('category')}>
            <option value="">{copy.filter.all}</option>
            {categories.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </Select>
          <div className="flex items-center justify-between gap-3 sm:col-span-2 lg:col-span-5">
            <p className="text-sm text-muted">{copy.filter.showing(shown.length, all.length)}</p>
            {activeCount > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setFilters(noFilters)}>
                {copy.filter.clear}
              </Button>
            )}
          </div>
        </Card>
      )}

      <Dialog open={Boolean(form)} onClose={() => setForm(null)} title={form === 'new' ? copy.add : copy.edit} closeLabel={copy.close}>
        {form && (
          <QuestionForm
            key={form === 'new' ? 'new' : form.id}
            question={form === 'new' ? null : form}
            canUpload={remaining > 0}
            onSubmit={save}
            onCancel={() => setForm(null)}
          />
        )}
      </Dialog>

      <QuestionImportDialog open={importing} onClose={() => setImporting(false)} remaining={remaining} onImported={reload} />

      {loading && <Loading />}
      {error && <ErrorBlock message={`${copy.loadError} ${error}`} onRetry={reload} />}
      {!loading && !error && all.length === 0 && <Empty>{copy.empty}</Empty>}
      {!loading && !error && all.length > 0 && shown.length === 0 && <Empty>{copy.filter.none}</Empty>}

      {!loading && !error && shown.length > 0 && (
        <Card padded={false}>
          <ul className="m-0 list-none p-0">
            {shown.map((question) => (
              <li key={question.id} className="flex flex-col gap-3 border-b border-line px-5 py-4 last:border-b-0 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 flex-col gap-2">
                  <p className="break-words font-semibold">{question.questionText}</p>
                  <div className="flex flex-wrap gap-2">
                    {question.origin === 'local' ? <Chip tone="warn">{copy.notUploaded}</Chip> : <Chip tone="success">{copy.uploaded}</Chip>}
                    <Chip tone="neutral">{labelOf(copy.types, question.questionType)}</Chip>
                    {question.difficulty && <Chip tone={tone[question.difficulty] || 'neutral'}>{labelOf(copy.difficulties, question.difficulty)}</Chip>}
                    {question.category && <Chip tone="neutral">{question.category}</Chip>}
                    {question.defaultTimeSeconds && <Chip tone="neutral">{question.defaultTimeSeconds}s</Chip>}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {confirming === question.id ? (
                    <>
                      <span className="text-sm text-muted">{copy.confirmRemove}</span>
                      <Button size="sm" variant="danger" onClick={() => remove(question)}>
                        {copy.yes}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>
                        {copy.no}
                      </Button>
                    </>
                  ) : (
                    <>
                      {question.origin === 'local' && (
                        <Button size="sm" variant="outline" disabled={remaining < 1} title={remaining < 1 ? copy.uploadFull : undefined} onClick={() => upload(question)}>
                          {copy.upload}
                        </Button>
                      )}
                      {question.origin === 'server' && (
                        <Button size="sm" variant="outline" title={copy.keepHint} onClick={() => keepOnDevice(question)}>
                          {copy.keepOnDevice_button}
                        </Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => setForm(question)}>
                        {copy.edit}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirming(question.id)}>
                        {copy.remove}
                      </Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}
