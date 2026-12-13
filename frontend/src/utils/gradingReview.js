import { gradeAnswer, suggestMarks } from './grading';

const blank = (v) => v === undefined || v === null || String(v).trim() === '';

/*
  Suggested grading for the written answers of one finished contest. The contest's real scores are not touched:
  this is a second opinion for the organiser.

  questions  history questions [{ position, questionId, questionText, questionType }]
  answers    history answer rows [{ id, participantId, name, team, position, answer, correct }]
  bank       Map questionId -> question from the question bank (needs correctAnswer)
  maxMarks   marks a fully right answer is worth
*/
export function reviewWritten({ questions = [], answers = [], bank = new Map(), maxMarks = 10, options = {} }) {
  const written = questions.filter((q) => q.questionType === 'subjective' || bank.get(q.questionId)?.questionType === 'subjective');
  const perPerson = new Map();
  const summary = { questions: written.length, answers: 0, serverRight: 0, gain: 0, lose: 0, partial: 0, review: 0 };

  const groups = written.map((q) => {
    const model = bank.get(q.questionId)?.correctAnswer;
    const known = !blank(model);
    const rows = answers
      .filter((a) => a.position === q.position)
      .map((a) => {
        const result = known ? gradeAnswer(a.answer, model, options) : null;
        const marks = result ? suggestMarks(result, maxMarks) : 0;
        const serverRight = a.correct === true;
        const written = !blank(a.answer);
        const change = !result || !written ? null : result.accepted && !serverRight ? 'gain' : !result.accepted && serverRight ? 'lose' : null;
        if (written) {
          summary.answers += 1;
          if (serverRight) summary.serverRight += 1;
          if (change === 'gain') summary.gain += 1;
          if (change === 'lose') summary.lose += 1;
          if (result?.verdict === 'partial') summary.partial += 1;
          if (result?.review) summary.review += 1;
        }
        const person = perPerson.get(a.participantId) || { id: a.participantId, name: a.name, team: a.team, marks: 0, max: 0 };
        if (known) { person.marks += marks; person.max += maxMarks; }
        perPerson.set(a.participantId, person);
        return { id: a.id, participantId: a.participantId, name: a.name, team: a.team, answer: written ? String(a.answer) : '', serverRight, result, marks, change };
      })
      .sort((x, y) => (y.result?.score ?? -1) - (x.result?.score ?? -1) || String(x.name).localeCompare(String(y.name)));
    return { position: q.position, text: q.questionText, model: known ? String(model) : null, known, rows, gain: rows.filter((r) => r.change === 'gain').length };
  });

  const totals = [...perPerson.values()].filter((p) => p.max > 0).sort((a, b) => b.marks - a.marks || String(a.name).localeCompare(String(b.name)));
  return { groups, summary, totals };
}
