import { contest } from '../../../content/contest.js';

const copy = contest.arena;

// The question in the middle of the screen, and the right answer once it is revealed.
export default function QuestionPanel({ question, reveal }) {
  const isMcq = question.questionType !== 'subjective';
  const answerText = isMcq ? `${question.correctAnswer} · ${question.options?.[question.correctAnswer] ?? ''}` : question.correctAnswer;
  return (
    <div className="flex min-h-0 flex-col gap-2.5">
      <div className="flex flex-wrap gap-1.5">
        {[question.category, question.difficulty, isMcq ? 'MCQ' : 'Written'].filter(Boolean).map((chip) => (
          <span key={chip} className="rounded-xs bg-action-soft px-2.5 py-1 text-xs font-semibold text-action">{chip}</span>
        ))}
      </div>
      <div className="min-h-0 overflow-y-auto rounded-md border border-line border-t-[3px] border-t-action bg-surface px-5 py-4 font-display text-xl font-bold leading-snug xl:text-2xl">
        {question.questionText}
      </div>
      {reveal && (
        <div className="rounded-md border-[1.5px] border-success bg-success-soft px-4 py-2.5 text-base">
          <span className="mr-3 font-mono text-xs font-semibold tracking-[0.14em] text-success-ink">{copy.answerLabel.toUpperCase()}</span>
          <strong>{answerText}</strong>
        </div>
      )}
    </div>
  );
}
