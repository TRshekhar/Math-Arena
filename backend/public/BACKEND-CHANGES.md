# Backend changes for team QR codes

The new player page (`join.html`, `join.css`, `join.js`) and the organiser lobby work with your current server:
without the changes below, players are asked to approve and the organiser puts each into a team by hand.
These small changes make the team QR codes fully automatic.

1. `player:join` accepts an optional `team` (1 or 2, versus only). Keep it on the pending request.
2. `join:request` sent to the organiser includes `team` (same value, or null).
3. `admin:approve` uses the request's team when the organiser does not send one.
4. Team capacity: when the team already has `teamSize` players, `admin:approve` fails with code `FULL`
   (the organiser screen then rejects with reason `team_full` and the player sees "Team full").
   Better still, also refuse in `player:join` with `FULL` so nobody waits for nothing.
5. Optional: `admin:kick` accepts `reason: "banned"` and your server remembers the name for that contest,
   so a ban also holds when the organiser reloads. The organiser screen already keeps its own ban list.

Copy to `backend/public/`: `join.html`, `join.css`, `join.js`.

## Live arena (multi device) — what the screens expect

Tested against a stand-in server that follows SOCKETS.md plus the points below. Items marked NEW are not in SOCKETS.md yet.

1. `contest:started` (to everyone): `{ totalQuestions, participants: [{ id, name, team }], serverNow }`. NEW: `participants`, so the Blue vs Red intro can list members on every device. Without it the intro shows team names only.
2. `question:result` and `contest:ended.results`: `teams: [{ team, score }]`. Both screens read team totals from here.
3. Player `question:result.leaderboard` rows: `{ rank, name, team, score, correct, wrong }`. NEW: `team`, `correct`, `wrong` (player leaderboard colours by team).
4. `answer:locked` to teammates: add `by: { name }` and `answer`. NEW. Shows "Alice picked B" and marks the option. Never send the option to the other team.
5. MCQ rules: first answer from a team locks that team; a correct first answer locks everybody. Subjective: a wrong answer locks only that player; a correct one locks everyone and the answer is revealed in `question:result`.
6. Majority rule: a team that has floor(n/2)+1 correct answers wins and the contest ends early (both `end` and `/screen/end`).
7. NEW organiser event: `admin:superOver` (3 unanswered questions, only when the result is a draw).
8. Ban is remembered on the organiser's screen only; persist it server-side if you want it to survive a reload.

## Names and teams (latest)

- Names may contain letters, digits and single spaces between words (2 to 24 characters). Relax the server pattern to `/^(?=.{2,24}$)[A-Za-z0-9]+(?: [A-Za-z0-9]+)*$/`.
- Two players may share a name: remove the NAME_TAKEN check (participants are told apart by id, not name). The leaderboard and answers must therefore identify players by id.
- `player:join` carries `team` (1 or 2) from the QR link. The server must keep it on the join request and on the participant; `admin:approve` without a team then uses it. The organiser can still change it with `admin:moveTeam`.
- Starting a versus contest requires at least one player in each team (the screen enforces it; enforce it in `admin:start` too).
- Ban is by name on the organiser's screen, so banning a name also blocks anyone else who uses it.

## Pause, direct join, change PIN (backend steps)

Adapt the names to your own socket handler files; the shape is what matters.

### 1. Pause / resume and end
Nothing to add: `admin:pause`, `admin:resume` and `admin:end` are in your SOCKETS.md and the screens use them as documented.

### 2. Direct join from the team QR
In `player:join`: when the payload has `team` (1 or 2), the PIN is right, the name is valid, joining is open and the team has room, approve at once (the same code `admin:approve` runs) instead of creating a pending request. Reply `{ status: 'approved' }`, send `join:approved` to the player and `participant:joined` to the organiser. If the team is full reply `TEAM_FULL`. Keep the pending flow only for joins without a team.

### 3. Change the PIN while players join
The organiser screen emits `admin:updateSettings { contestId, settings: { pin } }`. Add `pin` to the accepted settings keys (4 to 32 characters), store it the way the PIN is stored at creation (hash it if you hash it there), and reply with the updated settings. The old PIN stops working for new joins; players already in keep their token.

### 4. Leaderboard rows for players
`question:result.leaderboard` rows should be `{ rank, name, team, score, correct, wrong }`. The player page falls back gracefully when `team`, `correct` or `wrong` are missing, but it can only colour a name by team if `team` is sent.

## Auto-end when players are gone

The organiser screen ends a started battle by itself (6 second grace, with a "Keep going" button) when no players are left, or in versus when one team has none, by calling `admin:end`. Do the same on the server so it also works when the organiser screen is closed: when a started contest has zero participants (or a versus team with zero), end it with reason `no_players`. The organiser's `participants:list` / `participant:left` events must keep the roster accurate for this.

## Raise hand

Nothing to add: the screens use the events in your updated SOCKETS.md (`hand:raise`, `hand:lower`, `hand:state`, `hand:raised`, `hand:lowered`, `admin:lowerHand`, `admin:lowerAllHands`, `admin:hands`).

## Timer after re-opening

`admin:setTime`'s ack should carry the new timing (`{ index, endsAt, limitSeconds, serverNow }`); the organiser screen uses it, and also the `question:time` broadcast. The admin snapshot's `question` should include `index` and `endsAt`.

## Self-paced test contests

Nothing to add: your updated SOCKETS.md (section 12) already has everything the test screens use: `admin:start { test }`, `test:state`, `test:focus`, `test:finish`, `test:locked`, `test:time`, `question:report` / `question:reported`, `participant:progress`, the `test` part of both snapshots, and `totalRemainingMs` on pause.

Two things to know:
- The screens send `test` with `admin:start` only when the contest type is `test`. Pick the timer on the test welcome page (whole test, per question or both). Minutes are limited to 1 to 240, so `totalSeconds` stays within `TEST_TOTAL_MIN/MAX_SECONDS`.
- "See later" is kept in the contestant's browser (session storage); the server does not need it.

### Screenshots
A web page cannot block a screenshot made by the operating system (only a native app can, for example Android's secure-window flag). The player page does what a page can: a faint watermark with the player's name on every test screen (so a leaked picture can be traced), a cover while the tab or window loses focus, a cover and an emptied clipboard when PrintScreen or a snipping shortcut is pressed, and no copying, selecting, dragging, context menu or printing of the test. Phone screenshot buttons cannot be detected from a page.

## Contestant result page for tests (`test-results.html`)

New files for `backend/public`: `test-results.html`, `test-results.css`, `test-results.js` (served as `/static/test-results.*`). For a **test** contest the join page now links to `/static/test-results.html#r=<results token>&p=<player token>` ("See my result"). The page has no winner or loser. It shows the contestant's own numbers, strong and weak topics, difficulty and speed, advice, every question they got wrong with the correct answer, and the standings with their own row marked. Other contest types are unchanged: the page sends them on to `/results/:token`.

It uses `GET /api/results/:token` as it is. The personal analysis needs **one new endpoint**, because nothing sent to a player contains the correct answers:

```
GET /api/results/:token/me
Authorization: Bearer <player token>      (the reconnect token from join:approved)
200 data: {
  participant: { id, name },
  questions: [ {
    position, questionId, text, type, options,          // options: { A: "...", B: "..." } or null
    category, difficulty, timeLimitSeconds,
    correctAnswer,                                      // letter for MCQ, text for subjective
    answer, correct, timeMs,                            // the contestant's saved answer ('' if unanswered), time open
    groupCorrectPct                                     // optional: % of contestants who got it right
  } ]                                                   // one row per question, in order, unanswered included
}
Errors: 401 INVALID_RESULTS_LINK, 401 INVALID_TOKEN (player token), 403 if the player is not in this contest,
        409 if the contest is not finished.
```

Rules: check the results token (same check as `GET /api/results/:token`), check the player token and that its contest is the one in the results token, only send this contestant's own answers, only for a finished test. Read the rows from `history_answers` (one row per contestant and question, written when the test ends) and the question details from the questions table. The column and table names in your code may differ from what the contract above suggests; the shape of the reply is what matters. `category` falls back to `General` on the page when it is empty.

Optional: in `GET /results/:token`, when the contest type is `test`, redirect to `/static/test-results.html#r=<token>`. Contestants who open the link from somewhere other than the join page then see the new page too (without the personal part, since they have no player token on that device).

## Open items on the backend (latest check against your files)

- **Contestant result page for tests:** `GET /api/results/:token/me` (reply shape in the test-results section above). Until it exists, the contestant's personal analysis does not show.
- **Player names:** your `join.js` (and the server, if it matches) only allows letters and digits and refuses a name already in use (`NAME_TAKEN`). The `join.js` in this zip allows single spaces between words and duplicates. The server's name pattern and `NAME_TAKEN` check need loosening to match: letters, digits and single spaces, 2 to 24 characters, duplicates allowed.
- **Direct join from the QR:** in `player:join`, when `team` is sent, the PIN is right and the team has room, approve at once.
- **Changing the PIN:** accept `pin` in `admin:updateSettings`.
- **Server-side auto-end:** end a started battle when every player, or a whole team, has left.
- **Player page:** the `join.html`, `join.css` and `join.js` you attached are the older versus-only page with the Refresh button. This zip's copies add the self-paced test screens and keep the Refresh button (floating in versus, inside Quick tools in a test). Overwrite yours with these.

## New: per-question time for tests that use both timers

In the organiser's test screen, a test with timing `both` now has a second control: `PER QUESTION  −5 s  30 s  +5 s`. It sends:

`admin:setTime { contestId, deltaSeconds, target: 'question' }`

- **What the server should do:** change `questionSeconds` by `deltaSeconds` (clamped to `QUESTION_TIME_MIN_SECONDS` to `QUESTION_TIME_MAX_SECONDS`), leave `totalEndsAt` alone, emit `test:time` to everyone and return the same timing object. Questions already locked stay locked. Without `target`, the call keeps moving the whole-test clock as now.
- **SOCKETS.md change:** `admin:setTime` takes `target?: 'total' | 'question'` next to `seconds` or `deltaSeconds`. Today it says "exactly one" of those two and your validator will refuse the extra key.
- **Until then:** the buttons show "Your server cannot change the per-question time yet." If the server instead ignores `target` and moves the whole-test clock, the screen sends the opposite change to put it back and shows the same message.
- **Player page:** nothing to do. `join.js` already reads `questionSeconds` from `test:time` and moves the time left on the open question by the difference.

## New: Smart answer matching switch

See `GRADING.md` in `backend-grading.zip`: `settings.smartGrading` (boolean) and `strict` in the grader.


## Player page: device id (join.js)

`join.js` now sends `deviceId` with `player:join`: a random 16-character id kept in the player's browser
(`localStorage` key `bb_device_id`, letters and digits only, no personal data). Your server already accepts it
(SOCKETS.md, `player:join`) and saves it on `history_participants.device_id`, which the Contestants report uses to count
different and returning players. If browser storage is blocked, no id is sent and the player simply is not counted as a device.
Add a line to your Privacy page saying a random id is kept in the player's browser to count different players.
