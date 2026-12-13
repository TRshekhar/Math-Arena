import { createQuestion, deleteQuestion, deleteQuestionForever, listAllQuestions } from './questions';
import { addLocal, listLocal, removeLocal } from './localQuestions';

// The fields the API accepts when creating a question.
const FIELDS = ['questionText', 'questionType', 'difficulty', 'category', 'options', 'correctAnswer', 'defaultTimeSeconds', 'idealTimeSeconds'];
export const toApiBody = (question) => Object.fromEntries(FIELDS.filter((key) => key in question).map((key) => [key, question[key]]));

// Both kinds of question, each marked with where it lives: 'server' (uploaded) or 'local' (this device only).
export async function loadBank() {
  const server = (await listAllQuestions()).map((question) => ({ ...question, origin: 'server' }));
  const local = listLocal().map((question) => ({ ...question, origin: 'local' }));
  return { server, local, all: [...local, ...server] };
}

// Saves a new question, to the account or to this device only.
export async function saveQuestion(body, { local }) {
  if (local) return { ...addLocal(body), origin: 'local' };
  return { ...(await createQuestion(body)), origin: 'server' };
}

// Uploads one device-only question and removes the local copy. Returns the uploaded question.
export async function uploadLocalQuestion(question) {
  const saved = await createQuestion(toApiBody(question));
  removeLocal(question.id);
  return saved;
}

// Takes an uploaded question off the server and keeps it on this device only. This frees one place
// in the upload limit. The device copy is made first, so a failure never loses the question.
export async function moveToDevice(question) {
  const copy = addLocal(toApiBody(question));
  try {
    await deleteQuestion(question.id);
    await deleteQuestionForever(question.id).catch(() => {}); // already in the bin is enough if this is refused
  } catch (error) {
    removeLocal(copy.id);
    throw error;
  }
  return { ...copy, origin: 'local' };
}
