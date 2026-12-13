import { useRef, useState } from 'react';
import Button from '../../../components/ui/Button.jsx';
import Chip from '../../../components/ui/Chip.jsx';
import Dialog from '../../../components/ui/Dialog.jsx';
import { saveQuestion } from '../../../services/questionBank';
import { downloadTemplate, parseQuestionSheet, readQuestionFile } from '../../../utils/questionImport';
import { contest } from '../../../content/contest.js';

const copy = contest.questions;
const text = copy.import;
const MAX_BYTES = 2 * 1024 * 1024;

// Pick an .xlsx file, check every row, then add the good ones. The first `remaining` are uploaded
// and the rest are kept on this device only.
export default function QuestionImportDialog({ open, onClose, remaining, onImported }) {
  const fileInput = useRef(null);
  const [step, setStep] = useState('choose'); // choose | preview | importing | done
  const [message, setMessage] = useState('');
  const [rows, setRows] = useState([]);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState({ uploaded: 0, local: 0, failed: [] });

  const ready = rows.filter((row) => row.body);
  const toAdd = ready;
  const problems = rows.length - ready.length;

  function reset() {
    setStep('choose');
    setMessage('');
    setRows([]);
    setProgress(0);
    if (fileInput.current) fileInput.current.value = '';
  }

  function close() {
    const changed = result.uploaded + result.local;
    reset();
    setResult({ uploaded: 0, local: 0, failed: [] });
    onClose();
    if (step === 'done' && changed) onImported();
  }

  async function onFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setMessage('');
    if (!/\.xlsx$/i.test(file.name)) return setMessage(text.notXlsx);
    if (file.size > MAX_BYTES) return setMessage(text.tooBig);

    setMessage(text.reading);
    try {
      const sheet = await readQuestionFile(file);
      const parsed = parseQuestionSheet(sheet);
      if (parsed.missing.length) return setMessage(text.missingColumns(parsed.missing));
      if (!parsed.rows.length) return setMessage(text.noRows);
      setRows(parsed.rows);
      setMessage('');
      setStep('preview');
    } catch {
      setMessage(text.unreadable);
    }
  }

  async function runImport() {
    setStep('importing');
    setProgress(0);
    const failed = [];
    let uploaded = 0;
    let local = 0;
    for (const [index, row] of toAdd.entries()) {
      const keepLocal = index >= remaining;
      try {
        await saveQuestion(row.body, { local: keepLocal });
        if (keepLocal) local += 1;
        else uploaded += 1;
      } catch (error) {
        failed.push({ row: row.row, message: error.message });
      }
      setProgress((value) => value + 1);
    }
    setResult({ uploaded, local, failed });
    setStep('done');
  }

  return (
    <Dialog open={open} onClose={close} title={text.title} closeLabel={copy.close} wide>
      {step === 'choose' && (
        <div className="flex flex-col gap-4">
          <p className="text-muted">{text.intro}</p>
          <p className="font-semibold">{text.room(remaining)}</p>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => fileInput.current?.click()}>
              {text.choose}
            </Button>
            <Button variant="outline" onClick={downloadTemplate}>
              {text.template}
            </Button>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={onFile}
            className="sr-only"
            aria-label={text.choose}
            tabIndex={-1}
          />
          {message && (
            <p role="alert" className="rounded-md bg-alt px-3 py-2 text-sm">
              {message}
            </p>
          )}
        </div>
      )}

      {step === 'preview' && (
        <div className="flex flex-col gap-4">
          <p className="font-semibold">{text.summary(ready.length, problems)}</p>
          {ready.length > remaining && remaining > 0 && <p className="text-sm text-warn">{text.overLimit(remaining)}</p>}

          <div className="max-h-[40vh] overflow-auto rounded-md border border-line">
            <table className="w-full min-w-[480px] border-collapse text-left text-sm">
              <thead className="sticky top-0 bg-alt">
                <tr>
                  <th className="label-caps px-3 py-2 text-muted">{text.row}</th>
                  <th className="label-caps px-3 py-2 text-muted">{copy.fields.text}</th>
                  <th className="label-caps px-3 py-2 text-muted">{text.status}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const deviceOnly = row.body && ready.indexOf(row) >= remaining;
                  return (
                    <tr key={row.row} className="border-t border-line align-top">
                      <td className="px-3 py-2 font-mono">{row.row}</td>
                      <td className="max-w-[18rem] break-words px-3 py-2">{row.title || '—'}</td>
                      <td className="px-3 py-2">
                        {row.errors.length > 0 ? (
                          <span className="text-danger">{row.errors.join(' ')}</span>
                        ) : deviceOnly ? (
                          <Chip tone="warn">{text.skippedLimit}</Chip>
                        ) : (
                          <Chip tone="success">{text.ok}</Chip>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button onClick={runImport} disabled={toAdd.length === 0}>
              {text.run(toAdd.length)}
            </Button>
            <Button variant="ghost" onClick={reset}>
              {text.back}
            </Button>
          </div>
        </div>
      )}

      {step === 'importing' && (
        <p role="status" className="py-6 text-center font-semibold">
          {text.progress(progress, toAdd.length)}
        </p>
      )}

      {step === 'done' && (
        <div className="flex flex-col gap-4">
          <p className="text-lg font-semibold">{text.doneTitle(result.uploaded, result.local)}</p>
          {result.failed.length > 0 && (
            <div role="alert" className="rounded-md bg-danger-soft px-4 py-3 text-sm text-danger">
              <p className="font-semibold">{text.failedTitle(result.failed.length)}</p>
              <ul className="m-0 mt-1 list-disc pl-5">
                {result.failed.map((item) => (
                  <li key={item.row}>
                    {text.row} {item.row}: {item.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <Button onClick={close}>{text.finish}</Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
