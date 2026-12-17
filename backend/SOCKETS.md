# BrainBlitz – Socket.io & static pages

Live multi-device contests run over Socket.io 4 (same port as the REST API, default path `/socket.io`).
Single-screen contests (`deviceMode: "single"`) do **not** use sockets – they use REST (`/api/contests/:id/screen`, see API.md section 8). `admin:open` on a single-screen contest is refused with `409 WRONG_MODE`.

---

## 1. Connecting

| Who | How |
|---|---|
| Organizer | `io(url, { auth: { token: "<JWT access token>" } })` |
| Player | `io(url)` – no token. Identity comes later from the player token returned by `join:approved`. |

A wrong or expired organizer token is rejected at connect time with `TOKEN_EXPIRED` or `INVALID_TOKEN` (`connect_error`).

Client script is served by the server at `/socket.io/socket.io.js`.

### Acks and errors

Every client → server event may carry an ack callback. The reply is always one of:

```js
{ ok: true,  data: { ... } }
{ ok: false, error: { code, message, details } }
```

If you send an event **without** an ack, errors come back as the server event `app:error` with `{ event, code, message, details }`.

### Time sync

All times in payloads are epoch milliseconds, and most payloads include `serverNow`.
Clients should compute `offset = serverNow - Date.now()` (use `time:sync` to get a fresh `serverNow`) and render countdowns with `endsAt - (Date.now() + offset)`.

---

## 2. Contest lifecycle

```
lobby → countdown → question → review → (next question: countdown/question …) → ended
```

| Phase | Meaning |
|---|---|
| `lobby` | Players join, organizer approves them. |
| `countdown` | `COUNTDOWN_SECONDS` before each question (`question:countdown`). |
| `question` | Timer running, answers accepted until `endsAt` (+ `ANSWER_GRACE_MS`). |
| `review` | Correct answer + leaderboard shown for `RESULT_PAUSE_SECONDS`, then auto-advance (if `autoAdvance`) or wait for `admin:next`. |
| `ended` | Results link sent. The in-memory contest is destroyed after `CONTEST_CLEANUP_SECONDS`. |

### Pictures in questions

`question:show` (organizer and players) and every question in `test:state` carry two extra fields:
`image` (`{ imageId, url, alt, width, height }` or `null`) and `optionImages` (`{ A, B, C, D }`, each an image or `null`; `null` for subjective questions).
Use `width` and `height` to reserve space so the layout does not jump. Load the next question's picture in advance (for a self-paced test, all of them when `test:state` arrives),
because the timer does not wait for slow downloads. The images come from `IMAGE_PUBLIC_BASE_URL`, which the join page's content policy allows.

### Hand raise

Each player has at most one hand entry per contest (their latest). The entry is kept after the hand goes down, with its state changed, so the organizer can see who raised a hand and that they lowered it:

```js
hand = {
  id, participantId, name, team,       // who
  message,                             // what they wrote ('' if nothing)
  state: 'raised' | 'lowered',
  raisedAt, loweredAt,                 // epoch ms (loweredAt is null while raised)
  loweredBy                            // null | 'player' | 'admin' | 'removed' (kicked or left)
}
```

The admin snapshot carries `hands` (raised first, oldest first, then lowered) and `raisedCount`; each participant row has `handRaised: true|false`. Players can raise a hand in the lobby, during the contest and while paused; not after it ended.

Organizer screen example:

```js
const hands = new Map();                       // participantId -> hand
const paint = () => render([...hands.values()], raisedCount); // your UI

socket.emit('admin:open', { contestId }, (res) => {
  res.data.hands.forEach((h) => hands.set(h.participantId, h));
  raisedCount = res.data.raisedCount; paint();
});
socket.on('hand:raised',  (e) => { hands.set(e.hand.participantId, e.hand); raisedCount = e.raisedCount; paint(); /* beep / badge */ });
socket.on('hand:lowered', (e) => { hands.set(e.hand.participantId, e.hand); raisedCount = e.raisedCount; paint(); }); // show "Asha lowered the hand"
// buttons:
socket.emit('admin:lowerHand', { contestId, participantId });
socket.emit('admin:lowerAllHands', { contestId });
```

### Pause

`admin:pause` works in `countdown`, `question` and `review`. While paused the server runs no timers and refuses answers (`PAUSED`). On `admin:resume` the question gets back exactly the time that was left (the paused time is not counted in answer speed). The admin snapshot has `paused: { at, phase, remainingMs }` and the player snapshot `paused: { remainingMs }`, so a reconnecting client can show the frozen timer.

A question closes early when every connected, eligible player has answered or is locked.
If the organizer is gone for `ADMIN_ABANDON_MINUTES`, the contest is ended automatically.

### Rooms (server side)

Per contest: one room for everyone, an **admin** room and a **players** room. Every server → client payload includes `contestId`.

### Join flow

1. Player opens `/join/<CODE>`, enters name + PIN → `player:join`.
2. Server stores a **pending request**; organizer receives `join:request`.
3. Organizer `admin:approve` / `admin:approveAll` / `admin:reject`.
4. Player receives `join:approved { contestId, token, state }` (or `join:rejected`).
5. Player stores `token` (the page keeps it in localStorage under `bb:token:<CODE>`) and uses `player:rejoin { token }` after a reload/reconnect.

Wrong PINs and unknown codes are rate limited per IP (`MAX_JOIN_ATTEMPTS` within `JOIN_ATTEMPT_WINDOW_SECONDS`).

---

## 3. Organizer → server events

All require a logged-in organizer. The contest must be open (`admin:open`) and owned by that organizer, except where noted.

| Event | Payload | Ack `data` |
|---|---|---|
| `admin:open` | `{ contestId }` | Admin snapshot: `code, joinPath, settings, participants, pending, question, countdown, result, leaderboard, teams, ended` |
| `admin:duplicate` | `{ contestId, title?, pin? }` | `{ contest, snapshot }` |
| `admin:myContests` | – | `{ contests }` |
| `admin:state` | `{ contestId }` | Admin snapshot |
| `admin:approve` | `{ contestId, requestId, team? (1\|2) }` | participant |
| `admin:approveAll` | `{ contestId }` | `{ approved: [ids], failed: [{ requestId, reason }] }` |
| `admin:reject` | `{ contestId, requestId, reason? }` | `{}` |
| `admin:setJoinOpen` | `{ contestId, open }` | `{ joinOpen }` |
| `admin:kick` | `{ contestId, participantId, reason? }` | `{}` |
| `admin:moveTeam` | `{ contestId, participantId, team }` | versus only |
| `admin:start` | `{ contestId, test? }` – `test: { timing: 'total' \| 'perQuestion' \| 'both', totalSeconds?, questionSeconds? }` starts a self-paced test (test contests only, see section 12) | `{ started: true }` |
| `admin:pause` | `{ contestId }` | `{ paused: true, phase, remainingMs }` – freezes timer/countdown/auto-advance; answers get `PAUSED` |
| `admin:resume` | `{ contestId }` | `{ paused: false, phase }` – continues with the remaining time |
| `admin:hands` | `{ contestId }` | `{ hands, raisedCount }` – current hand list (also inside the `admin:open` / `admin:state` snapshot) |
| `admin:lowerHand` | `{ contestId, participantId }` | `{ hand }` – organizer puts one hand down (`NOT_RAISED` if it is not up) |
| `admin:lowerAllHands` | `{ contestId }` | `{ lowered }` |
| `admin:next` | `{ contestId }` | Skips the running question, or advances from review |
| `admin:setTime` | `{ contestId, seconds }` **or** `{ contestId, deltaSeconds }` (exactly one) | updated timing |
| `admin:updateSettings` | `{ contestId, settings }` – keys: `teamSize, maxParticipants, teamNames, otherTeamCanAnswer, lockTeammates, autoAdvance` | `{ settings, capacity }` |
| `admin:getAnswers` | `{ contestId, questionIndex? }` | answers list |
| `admin:end` (alias `admin:close`) | `{ contestId }` | `{ resultsUrl }` – closes the contest instantly, also while paused, mid-question or in the lobby |

`admin:moveTeam`, `teamSize`, `teamNames`, `otherTeamCanAnswer` and `lockTeammates` only apply to **versus** contests.

## 4. Player → server events

| Event | Payload | Ack `data` |
|---|---|---|
| `player:join` | `{ code, name, pin, deviceId? }` – `deviceId`: random id kept in the browser (8–64 of `A-Za-z0-9_-`), saved with the participant to count unique and returning contestants | `{ requestId, status: "pending", contest: publicInfo }` |
| `player:rejoin` | `{ token }` | `{ contestId, state }`, or `{ ended: true, resultsUrl }` if the contest has finished |
| `answer:submit` | `{ questionIndex, answer }` | `{ accepted: true, questionIndex }` |
| `hand:raise` | `{ message? }` (max `HAND_MESSAGE_MAX` chars, extra spaces trimmed) | `{ hand }` – raising again while up only updates the message |
| `hand:lower` | – | `{ hand }` – `hand.state` is now `lowered` (no error if it was already down) |
| `test:focus` | `{ questionIndex }` (self-paced test) | `{ questionIndex, locked, remainingMs, totalEndsAt, serverNow }` |
| `test:finish` | – (self-paced test) | `{ finished: true, attempted, total }` |
| `question:report` | `{ questionIndex, reason, message? }` (self-paced test) | `{ report }` |
| `player:state` | – | player snapshot |
| `player:leave` | – | `{}` |
| `time:sync` | – | `{ serverNow }` |

Error codes

- `player:join`: `ALREADY_JOINED, NOT_FOUND, WRONG_PIN, JOIN_CLOSED, ENDED, NAME_TAKEN, ALREADY_PENDING, BUSY, FULL, VALIDATION`
- `answer:submit`: `KICKED, PAUSED, NO_QUESTION, STALE, TIME_UP, ALREADY_ANSWERED, LOCKED`
- self-paced: `NOT_SELF_PACED, FINISHED, LOCKED, TIME_UP, PAUSED, ALREADY_REPORTED`; `admin:next` in a test: `BAD_STATE`
- `hand:raise`: `KICKED, ENDED, TOO_FAST (429), VALIDATION`; `admin:lowerHand`: `NOT_RAISED`
- `admin:pause`: `BAD_STATE` (not running), `ALREADY_PAUSED`; `admin:resume`: `NOT_PAUSED`; `admin:next` / `admin:setTime` while paused: `PAUSED`

Answer format: for MCQ, the option letter; for text questions, a string up to `ANSWER_MAX_LENGTH` characters. Numeric answers are judged numerically within `SUBJECTIVE_NUMERIC_TOLERANCE`.

---

## 5. Server → organizer events

| Event | Payload |
|---|---|
| `join:request` | `{ requestId, name, at, pendingCount }` |
| `join:request:withdrawn` | `{ requestId, pendingCount }` |
| `participant:joined` | `{ participant, count, pendingCount }` |
| `participant:state` | `{ participant }` |
| `participant:kicked` / `participant:left` | `{ participantId, name, count }` |
| `participants:list` | `{ participants }` (sent when a question is shown) |
| `teams:updated` | `{ teams }` (versus) |
| `contest:started` | `{ startedAt, totalQuestions }` |
| `hand:raised` | `{ hand, raisedCount, updated, serverNow }` – `updated: true` when the player only changed the message |
| `hand:lowered` | `{ hand, raisedCount, serverNow }` – `hand.loweredBy` is `player`, `admin` or `removed` |
| `test:state` | self-paced test only, see section 12 |
| `test:time` | `{ timing, totalEndsAt, totalSeconds, questionSeconds, serverNow }` |
| `participant:progress` | `{ participantId, attempted, total, current, finished }` |
| `question:reported` | `{ report }` |
| `contest:paused` | `{ at, phase, remainingMs, serverNow }` (also sent to players) |
| `contest:resumed` | `{ phase, pausedMs, serverNow, endsAt? \| startsAt? }` (also sent to players); a running question also gets a fresh `question:time`, a countdown a fresh `question:countdown` |
| `question:countdown` | `{ index, number, total, seconds, startsAt, serverNow }` |
| `question:show` | question payload **including `correctAnswer`** |
| `question:time` | `{ index, endsAt, limitSeconds, serverNow }` |
| `answer:live` | `{ questionIndex, participantId, name, team, answer, correct, timeMs, points }` |
| `question:result` | admin result: leaderboard, per-player answers, teams |
| `settings:updated` | `{ settings, capacity }` |
| `join:state` | `{ joinOpen }` |
| `contest:ended` | `{ reason, resultsUrl, results }` |

## 6. Server → player events

| Event | Payload |
|---|---|
| `join:approved` | `{ contestId, token, state }` |
| `join:rejected` | `{ reason }` |
| `kicked` | `{ contestId, reason }` |
| `replaced` | `{ contestId }` – the same player connected from another tab/device |
| `team:changed` | `{ team, teamName }` (versus, after `admin:moveTeam`) |
| `contest:started` | same as organizer |
| `test:state` | `{ timing, totalSeconds, questionSeconds, startedAt, totalEndsAt, totalRemainingMs, serverNow, totalQuestions, questions: [{ index, number, total, id, type, text, options, category, difficulty }] }` (the organizer's copy also has `correctAnswer` on each question) |
| `test:locked` | `{ questionIndex }` – this question's time ran out for you |
| `test:time` | same as organizer |
| `hand:state` | `{ hand }` – the player's own hand changed (organizer lowered it, or another tab of the same player). Not sent to other players. |
| `contest:paused` / `contest:resumed` | same as organizer – freeze the timer on `contest:paused`, restart it from `endsAt` on `contest:resumed` |
| `question:countdown` | same as organizer |
| `question:show` | `{ index, number, total, id, type, text, options \| null, category, difficulty, startedAt, endsAt, limitSeconds, serverNow }` (no correct answer) |
| `question:time` | `{ index, endsAt, limitSeconds, serverNow }` |
| `answer:locked` | `{ questionIndex, reason }` – reason `team_answered` or `other_team_answered` (versus) |
| `question:result` | `{ index, total, isLast, correct: { answer, text }, yourAnswer, wasCorrect, pointsGained, score, rank, leaderboard (top LEADERBOARD_SIZE), nextIn, teams? }` |
| `contest:ended` | `{ reason, resultsUrl, results }` |

### Player snapshot (`player:state`, `join:approved.state`, `player:rejoin.state`)

```js
{
  contest: { title, type, totalQuestions, /* versus: */ teamNames, teamSize },
  me: { id, name, team, avatar: { emoji, color }, score },
  status, phase,
  hand,     // my latest hand { state: 'raised' | 'lowered', message, ... } or null
  paused,   // null, or { remainingMs } while the organizer has paused the contest
  countdown?, question?, myAnswer?, locked?, result?, resultsUrl?
}
```

---

## 7. Scoring

- Written (text) answers are judged by `src/utils/grading.js`: alternatives in the model answer separated by ` | `, ` ; ` or ` / `, case/accents/punctuation ignored, numbers and number words (`seven` = `7`) within `SUBJECTIVE_NUMERIC_TOLERANCE`, word order ignored, and small spelling mistakes accepted unless `SUBJECTIVE_FUZZY=false` (never for answers with digits).
- Correct answer: `POINTS_PER_CORRECT` + speed bonus of up to `SPEED_BONUS_MAX` (linear: faster = more).
- Wrong answer: `-WRONG_ANSWER_PENALTY` (default 0).
- Ties on the leaderboard are broken by total time on correct answers (faster wins).

---

## 8. Static pages and files

All files live in `backend/public/` and are served by `src/app.js` (Helmet CSP: no inline scripts).

| URL | Serves | File on disk |
|---|---|---|
| `GET /join/:code` | Player page (join form → waiting → lobby → countdown → question → result → ended) | `backend/public/join.html` |
| `GET /results/:token` | Final results page (signed link sent in `contest:ended`) | `backend/public/results.html` |
| `GET /static/style.css` | Shared styles | `backend/public/style.css` |
| `GET /static/join.js` | Socket client of the player page | `backend/public/join.js` |
| `GET /static/results.js` | Results page script | `backend/public/results.js` |
| `GET /socket.io/socket.io.js` | Socket.io client library (served by Socket.io itself) | – |

`/static/*` is cached for 1 hour in production.

### `join.html` sections

`view-join`, `view-wait`, `view-lobby`, `view-countdown`, `view-question`, `view-result`, `view-ended`, `view-blocked`.
The join code is read from the URL (`/join/ABC123` → `ABC123`).

### Refresh button

A floating **Refresh** button (bottom left, visible once the player is in the contest) re-syncs the page: it asks `time:sync` for a new clock offset, then `player:rejoin` with the saved token and redraws from the fresh snapshot. If the socket is down or the server does not answer within 10 seconds, the page is reloaded.

### `join.js` socket usage

- Connects with `socket = io()` (no token).
- Emits: `player:join`, `player:rejoin`, `answer:submit`.
- Listens: `connect`, `disconnect`, `join:approved`, `join:rejected`, `kicked`, `replaced`, `team:changed`, `question:countdown`, `question:show`, `question:time`, `answer:locked`, `question:result`, `contest:ended`.
- Keeps the reconnect token in `localStorage` as `bb:token:<CODE>`; it is cleared on kick, leave or end.

### REST endpoints used by the pages

| Endpoint | Used by | Purpose |
|---|---|---|
| `GET /api/public/contests/:code` | `join.js` | Public join-form info (title, type, whether joining is open) |
| `GET /api/results/:token` | `results.js` | Final results for the signed token |

The organizer UI is **not** part of this repo's `public/` folder; it is your own frontend, which connects with `io(url, { auth: { token } })` and uses the events above.

---

## 9. Environment variables that affect sockets

| Variable | Default | Effect |
|---|---|---|
| `COUNTDOWN_SECONDS` | 3 | Countdown before each question |
| `RESULT_PAUSE_SECONDS` | 4 | Review phase length before auto-advance |
| `ANSWER_GRACE_MS` | 400 | Extra time accepted after `endsAt` (network latency) |
| `ANSWER_MAX_LENGTH` | 100 | Max characters of an answer |
| `QUESTION_TIME_MIN_SECONDS` / `QUESTION_TIME_MAX_SECONDS` | 5 / 600 | Allowed range for `admin:setTime` / question time |
| `MAX_PARTICIPANTS` | 50 | Players per contest (per team in versus) |
| `MAX_PENDING_REQUESTS` | 100 | Waiting join requests per contest |
| `PARTICIPANT_NAME_MIN` / `PARTICIPANT_NAME_MAX` | 2 / 24 | Player name length |
| `MAX_JOIN_ATTEMPTS` | 8 | Wrong PIN / unknown code attempts per IP … |
| `JOIN_ATTEMPT_WINDOW_SECONDS` | 300 | … within this window |
| `ADMIN_ABANDON_MINUTES` | 15 | Auto-end when the organizer is gone |
| `TEST_TOTAL_MIN_SECONDS` / `TEST_TOTAL_MAX_SECONDS` | 30 / 14400 | Allowed `totalSeconds` of a self-paced test |
| `REPORT_MESSAGE_MAX` | 300 | Longest `question:report` message |
| `SUBJECTIVE_FUZZY` | true | Accept small spelling mistakes in written answers |
| `HAND_MESSAGE_MAX` | 140 | Longest hand-raise message |
| `HAND_COOLDOWN_MS` | 2000 | Minimum gap between two `hand:raise` calls of one player |
| `PAUSE_MAX_MINUTES` | 30 | A paused contest ends by itself (reason `pause_timeout`) after this long |
| `CONTEST_CLEANUP_SECONDS` | 120 | Keep ended contest in memory this long |
| `MAX_PARALLEL_CONTESTS_PER_ADMIN` | 5 | Open contests per organizer |
| `MAX_LIVE_CONTESTS` | 200 | Open contests on the whole server |
| `POINTS_PER_CORRECT` / `SPEED_BONUS_MAX` / `WRONG_ANSWER_PENALTY` | 100 / 50 / 0 | Scoring |
| `LEADERBOARD_SIZE` | 5 | Rows shown to players |
| `PLAYER_TOKEN_EXPIRES_IN` | 12h | Lifetime of the player reconnect token |
| `SOCKET_PING_INTERVAL_MS` / `SOCKET_PING_TIMEOUT_MS` | 25000 / 20000 | Heartbeat |
| `SOCKET_MAX_PAYLOAD_BYTES` | 100000 | Max message size |
| `JOIN_CODE_LENGTH` | 6 | Length of contest join code |

## 12. Self-paced test contests

Start a **test** contest with `admin:start { contestId, test: { timing, totalSeconds?, questionSeconds? } }`:

| `timing` | needs | clock |
|---|---|---|
| `total` | `totalSeconds` (`TEST_TOTAL_MIN/MAX_SECONDS`) | one end time for everybody (`totalEndsAt`) |
| `perQuestion` | `questionSeconds` (`QUESTION_TIME_MIN/MAX_SECONDS`) | every contestant has that budget per question, counted only while the question is open (`test:focus`) |
| `both` | both | both clocks |

Flow: `contest:started` → `test:state` (everyone; all questions at once; phase `test`). There are no `question:*` events. The contestant opens questions freely:

1. `test:focus { questionIndex }` whenever a question is opened (it also closes the previous one). Without a per-question timer it just records `current`.
2. `answer:submit { questionIndex, answer }` for **any unlocked question at any time**; the answer can be changed until the question locks. Ack: `{ accepted, questionIndex, changed, attempted, total }`.
3. When a question's budget runs out the server sends `test:locked { questionIndex }` to that player (later submits get `LOCKED`). A contestant whose questions are all locked is finished automatically.
4. `test:finish` submits early.
5. `question:report { questionIndex, reason, message? }` (reason: short text up to 40 chars; one report per player per question; message up to `REPORT_MESSAGE_MAX`) → organizer gets `question:reported { report }` with `report = { id, questionIndex, questionId, participantId, name, team, reason, message, at }`.

Organizer:
- `participant:progress` after every saved answer, focus change and finish. Each participant row in snapshots also has `attempted, total, current, finished`.
- `admin:setTime { deltaSeconds }` (or `seconds`): moves `totalEndsAt` (timing `total`/`both`), or changes `questionSeconds` (timing `perQuestion`; locked questions stay locked). The ack and the `test:time` event (to everyone) carry the new timing. If the new end time is already past, the test ends (`time_up`).
- `admin:pause` freezes the total clock and every contestant's question budget. `contest:paused` carries `totalRemainingMs`; `contest:resumed` carries the new `totalEndsAt`. During a pause `test:focus`, `answer:submit` and `test:finish` return `PAUSED`.
- `admin:next` is refused (`BAD_STATE`). `admin:getAnswers { questionIndex }` works as before.
- Snapshots (`admin:open`, `admin:state`): `test` (clock + questions with `correctAnswer`) and `reports`.

Player snapshot (`player:rejoin`, `player:state`, `join:approved`), when `phase` is `'test'`:

```js
test: {
  timing, totalSeconds, questionSeconds, startedAt, totalEndsAt, totalRemainingMs, totalQuestions,
  questions: [...],                      // as in test:state, no correct answers
  answers: { "0": "A", "2": "text" },    // saved answer per question index
  locked: [1],                           // locked question indexes
  remaining: { totalMs, questions: [ms|null per question] },   // null = no per-question timer
  current,                               // last focused question index or null
  finished
}
```

Ending: `totalEndsAt` passes → reason `time_up`; every connected contestant finished → `all_finished`; organizer `admin:end` → `ended_by_organizer`. The **final saved answer** of each question is scored (`POINTS_PER_CORRECT` for correct, `-WRONG_ANSWER_PENALTY` for wrong, no speed bonus) and stored in `history_answers` when the test ends (one row per contestant and question; unanswered = empty row). Time per question in history is the time the question was open for that contestant.

Notes: question time is counted from the client's `test:focus`, so it relies on the page reporting it; the time keeps counting while a contestant is disconnected. Reports are held in memory (visible in the organizer snapshot until the contest is removed), not stored in the database.

## 10. Notes

- Live contest state is in memory in a single process: run one instance (or sticky sessions with a single owner per contest). Results and history are saved to PostgreSQL.
- Only `deviceMode: "multi"` contests can be opened over sockets, and only those count toward the daily contest quota.

## 11. Minimal client examples

Organizer:

```js
const socket = io(URL, { auth: { token: accessToken } });
socket.emit('admin:open', { contestId }, (res) => { if (res.ok) render(res.data); });
socket.on('join:request', (r) => socket.emit('admin:approve', { contestId, requestId: r.requestId }, console.log));
socket.emit('admin:start', { contestId }, console.log);
```

Player:

```js
const socket = io();
socket.emit('player:join', { code: 'ABC123', name: 'Asha', pin: '1234' }, console.log);
socket.on('join:approved', ({ token }) => localStorage.setItem('bb:token:ABC123', token));
socket.on('question:show', (q) => socket.emit('answer:submit', { questionIndex: q.index, answer: 'B' }, console.log));
```
