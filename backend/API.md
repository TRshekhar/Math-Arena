# BrainBlitz REST API

Base URL: `http://localhost:5000`

**Every response has the same envelope**

```json
{ "success": true,  "data": { } }
{ "success": false, "error": { "code": "VALIDATION", "message": "...", "details": [ ] } }
```

**Protected routes** (marked 🔒) need the header `Authorization: Bearer <accessToken>`.
Send JSON with `Content-Type: application/json`.

**Common errors:** 400 `VALIDATION` (bad body or query), 401 `UNAUTHORIZED` / `TOKEN_EXPIRED` / `INVALID_TOKEN`, 404 `NOT_FOUND`, 409 `CONFLICT`, 429 rate limited.

---

## Health

| Method | Path | Auth |
|---|---|---|
| GET | `/health` | no |

Response (no envelope): `{ "status": "ok", "uptime": 95 }` (uptime in seconds), or 503 `{ "status": "database_unreachable" }`.

---

## 1. Auth — `/api/auth`

### POST `/api/auth/signup`
Request:
```json
{ "name": "Om Prakash", "email": "om@example.com", "password": "min length from PASSWORD_MIN_LENGTH, max 72",
  "utm_source": "instagram" }   // optional: where the user came from (also `utmSource`); same field on POST /api/auth/google
```
Response 201 `data`: [Session](#session-object)

### POST `/api/auth/login`
Request: `{ "email": "om@example.com", "password": "..." }`
Response 200 `data`: [Session](#session-object)

### POST `/api/auth/refresh`
Request: `{ "refreshToken": "..." }`
Response 200 `data`: [Session](#session-object) (new tokens)

### POST `/api/auth/forgot-password`
Request: `{ "email": "om@example.com" }`
Response 200 `data`: `{ "message": "If that email is registered, a reset link has been sent." }`

### POST `/api/auth/reset-password`
Request: `{ "token": "<token from the email link>", "password": "new password" }`
Response 200 `data`: `{ "message": "Password updated. Please log in again." }`

### POST `/api/auth/google`
Request: `{ "idToken": "<Google ID token from the frontend>" }`
Response 200 `data`: [Session](#session-object)

### POST `/api/auth/logout-all` 🔒
Request: no body.
Response 200 `data`: `{ "message": "All sessions have been signed out." }`

#### Session object
```json
{
  "user": {
    "id": 1, "name": "Om Prakash", "email": "om@example.com", "avatarUrl": null,
    "authProvider": "local", "hasPassword": true,
    "role": "user",   // "user" | "super_admin"
    "questionQuota": 100, "questionCount": 0, "createdAt": "2026-11-06T04:10:00.000Z"
  },
  "accessToken": "eyJ...",
  "refreshToken": "eyJ..."
}
```

---

## 2. Profile — `/api/profile` 🔒

### GET `/api/profile`
Response 200 `data`: User object (as above) plus
```json
{ "stats": { "contestsHosted": 4, "contestsOpen": 1 } }
```

### PATCH `/api/profile`
Request (all fields optional, unknown fields rejected):
```json
{ "name": "New Name", "avatarUrl": "https://example.com/me.png", "email": "new@example.com", "currentPassword": "required when changing email" }
```
`avatarUrl` can be `null` to remove it. Google accounts cannot change email (409 `EMAIL_LOCKED`).
Response 200 `data`: User object.

### POST `/api/profile/password`
Request: `{ "currentPassword": "old (omit for Google accounts with no password)", "newPassword": "..." }`
Response 200 `data`: [Session](#session-object) (fresh tokens; older refresh tokens stop working)

---

## 3. Questions — `/api/questions` 🔒

### POST `/api/questions`
MCQ request:
```json
{
  "questionText": "What is 2 + 2?",
  "questionType": "mcq",
  "difficulty": "easy",
  "category": "Maths",
  "options": { "A": "3", "B": "4", "C": "5", "D": "22" },
  "correctAnswer": "B",
  "defaultTimeSeconds": 20
}
```
Subjective request: same, with `"questionType": "subjective"`, no `options`, and `correctAnswer` as the expected text (for example `"5"`).

| Field | Rules |
|---|---|
| questionText | required, 3 to 2000 characters |
| questionType | `mcq` or `subjective` (`objective` is treated as `mcq`), default `mcq` |
| difficulty | `easy`, `medium`, `hard`, default `easy` |
| category | optional, up to 60 characters |
| options | MCQ only, needs A, B, C and D |
| correctAnswer | required; MCQ: `A` to `D`; subjective: text up to ANSWER_MAX_LENGTH |
| defaultTimeSeconds | optional integer between QUESTION_TIME_MIN_SECONDS and QUESTION_TIME_MAX_SECONDS, default 25 |
| idealTimeSeconds | optional integer, estimated by the database if omitted |

Response 201 `data`: [Question object](#question-object)

**Re-uploading a deleted question:** if the user deleted this exact question earlier (same type, text, options and correct answer, ignoring upper/lower case and extra spaces), the old row is restored instead of storing a duplicate. It keeps its original `id`, takes the new category, difficulty and time from the request, uses one quota slot, and the response has `"restoredFromDeleted": true`. A different question always gets a new `id`. With a full quota the call is refused (403 `QUOTA`) either way.

### GET `/api/questions`
Query (all optional): `page` (default 1), `limit` (1 to 100, default 20), `type` (`mcq|subjective|objective`), `difficulty`, `category`, `q` (text search), `sort` (`newest|oldest`).
Response 200 `data`:
```json
{ "items": [ Question ], "page": 1, "limit": 20, "total": 42, "pages": 3 }
```

### GET `/api/questions/deleted`
Same query and response as the list, but only soft-deleted questions of the logged-in user (filter by `type=subjective|objective`).

### GET `/api/questions/:id`
Response 200 `data`: Question object.

### PATCH `/api/questions/:id`
Request: any subset of the create fields (unknown fields rejected). The merged question is validated again.
Response 200 `data`: Question object. 409 `DELETED` if the question is deleted.

### DELETE `/api/questions/:id`
Soft delete: the question disappears from the inventory and frees one quota slot, but the row is kept (question ids are never reused, so a new question always gets a new id). Past contests keep their own copy. Response 200 `data`: `{ "message": "Question deleted" }`

### POST `/api/questions/:id/restore`
Request: no body. Response 200 `data`: the restored Question object. 409 `QUOTA` when the question quota is full.

### DELETE `/api/questions/:id/permanent`
Only for already soft-deleted questions. Response 200 `data`: `{ "message": "Question permanently deleted" }`

#### Question object
```json
{
  "id": 16, "questionText": "What is 2 + 2?", "questionType": "mcq", "difficulty": "easy", "category": "Maths",
  "options": { "A": "3", "B": "4", "C": "5", "D": "22" },
  "correctAnswer": "B",
  "defaultTimeSeconds": 20, "idealTimeSeconds": 12, "idealTimeSource": "estimated",
  "createdAt": "2026-11-06T06:00:00.000Z", "deletedAt": null
}
```
`options` is `null` for subjective questions.

---

### 3a. Question images 🔒

Questions can carry a picture, and each MCQ option can carry one too. Question text and option text stay required;
the picture is an addition. Alt text is optional.

Two steps: upload the picture, then send its `imageId` with the question.

| Method and path | Purpose |
|---|---|
| `POST /api/questions/images` | Upload one picture. `multipart/form-data`, field `image`. Returns `201 { imageId, url, alt: null, width, height }`. |
| `GET /api/questions/images/usage` | `{ count, usedBytes, quotaBytes, maxFileBytes, maxDimension }` for the logged-in user. |
| `DELETE /api/questions/images/:imageId` | Frees space. `409 IN_USE` if a question or a contest still uses it. |

Rules (all set in `.env`): JPEG, PNG or WebP only, up to `QUESTION_IMAGE_MAX_BYTES` (2 MB) per file, `IMAGE_QUOTA_BYTES_PER_USER`
(100 MB) per user, `IMAGE_UPLOAD_RATE_LIMIT_PER_MINUTE` uploads per minute. The server decodes the file, turns it upright,
shrinks it to `QUESTION_IMAGE_MAX_DIMENSION` px, removes camera/GPS data and stores it as WebP. Uploading the same picture again returns the
same `imageId` and uses no extra space. Errors: `400 BAD_IMAGE`, `413 IMAGE_TOO_LARGE`, `415 UNSUPPORTED_IMAGE`,
`403 IMAGE_QUOTA` (with `details.usedBytes`, `details.quotaBytes`), `429 RATE_LIMITED`.

Attach pictures with `POST` / `PATCH /api/questions`:

```json
{
  "questionText": "Which flag is shown here?",
  "questionType": "mcq",
  "options": { "A": "Red", "B": "Green", "C": "Blue", "D": "Grey" },
  "correctAnswer": "B",
  "image": { "imageId": 12, "alt": "A big red square" },
  "optionImages": { "A": { "imageId": 12 }, "B": { "imageId": 13, "alt": "green" } }
}
```

- Leave `image` or an option out = unchanged. `null` = remove. `optionImages: null` removes all four. A `PATCH` with only `optionImages: { "B": null }` changes just B.
- Only your own images can be attached (`400 BAD_IMAGE` otherwise). `alt` is at most `IMAGE_ALT_MAX_LENGTH` (200) characters.
- Subjective questions have no option pictures; switching a question to subjective drops them.
- Every question in replies (`GET /api/questions`, `/:id`, contest details, `GET /api/history/:id`) has
  `image: { imageId, url, alt, width, height } | null` and `optionImages: { A, B, C, D } | null` (each an image or `null`).
  So a client can send back what it received.
- Restoring a deleted question by re-uploading it keeps its old pictures unless you send new ones.
- A contest keeps its own copy of the pictures when it is created, like it does for the text. A contest that is still `scheduled` follows later edits;
  once it is opened, started or finished it never changes. A picture used by a contest is never deleted.
- Unused uploads (not attached to any question or contest) are deleted after `IMAGE_ORPHAN_GRACE_HOURS` (24) by the maintenance job.
- `url` is absolute when `IMAGE_PUBLIC_BASE_URL` is set (always the case with R2). With the local driver and no base URL it is relative (`/media/...`), so a separate frontend must prefix its API address.

## 4. Contests — `/api/contests` 🔒

Contests are rows in the `history` table. A contest is "open" while it is scheduled or live.

### POST `/api/contests`
Request:
```json
{
  "title": "Class 10 Maths Quiz",
  "contestType": "versus",
  "deviceMode": "multi",
  "pin": "1234",
  "questionIds": [16, 17, 18],
  "settings": {
    "teamSize": 5,
    "teamNames": ["Team A", "Team B"],
    "otherTeamCanAnswer": true,
    "lockTeammates": true,
    "autoAdvance": true
  }
}
```

| Field | Rules |
|---|---|
| title | 2 to 100 characters |
| contestType | `versus` or `test` |
| deviceMode | `multi` (default): played live over Socket.io on many devices, counts toward the daily quota. `single`: played on one screen through the `/screen` routes, **unlimited and not counted**. Fixed when the contest is created. |
| pin | multi-device only (required); length between PIN_MIN_LENGTH and PIN_MAX_LENGTH. Ignored for single-screen contests |
| questionIds | multi-device only (required); 1 to MAX_QUESTIONS_PER_CONTEST unique ids of your active questions. Ignored for single-screen contests. The contest keeps its own copy of each question (see below) |
| settings | optional; every key optional |

Settings keys: `teamSize` (versus, players per team, max 25), `maxParticipants` (test, 2 to 50), `teamNames` (exactly two names, 1 to 30 characters), `otherTeamCanAnswer` (boolean), `lockTeammates` (boolean), `autoAdvance` (boolean).

Response 201 `data`: [Contest object](#contest-object) with `questions`.
Limit reached: 429 `DAILY_CONTEST_LIMIT` (CONTESTS_PER_DAY multi-device contests per day; single-screen contests are never limited).

### GET `/api/contests`
Query: `status` (`scheduled|live|finished|cancelled`, default: scheduled and live), `page`, `limit` (1 to 100).
Response 200 `data`: `{ "items": [ Contest ], "page": 1, "limit": 20, "total": 3, "pages": 1 }`

### GET `/api/contests/:id`
Response 200 `data`: Contest object with `questions`, plus `"isOpen": true|false` (true while it is running in memory).

### PATCH `/api/contests/:id`
Request: any of `title`, `pin`, `questionIds`, `settings` (unknown fields rejected).
Response 200 `data`: Contest object. 409 `CONTEST_OPEN` if the contest is open; change it live with the socket event `admin:updateSettings`.

### DELETE `/api/contests/:id`
Cancels the contest. Response 200 `data`: `{ "message": "Contest cancelled" }`. 409 `CONTEST_OPEN` if it is open.

### POST `/api/contests/:id/duplicate`
Request (both optional): `{ "title": "New title", "pin": "5678" }`
Response 201 `data`: Contest object with a new join code (counts toward the daily limit).

**Questions in a contest are copied.** When a contest is created it stores its own copy of every question (text, options, correct answer, times). While the contest is still `scheduled` and not opened, the copy follows edits made to the question in the inventory. Once the contest is opened, started or finished, the copy is frozen, so history always shows the question as it was asked, even if the question is edited or deleted later.

#### Contest object
```json
{
  "id": 5, "title": "Class 10 Maths Quiz", "contestType": "versus", "status": "scheduled", "deviceMode": "multi",
  "numParticipants": 10,
  "settings": { "autoAdvance": true, "teamSize": 5, "teamNames": ["Team A", "Team B"], "otherTeamCanAnswer": true, "lockTeammates": true },
  "joinCode": "ZX9Y8W", "joinPath": "/join/ZX9Y8W",
  "startedAt": "2026-11-29T00:30:00.000Z", "endedAt": null, "winner": null, "createdAt": "2026-11-29T00:30:00.000Z",
  "questions": [ { "position": 1, "questionId": 16, "questionText": "What is 2 + 2?", "questionType": "mcq", "difficulty": "easy", "timeLimitSeconds": 20 } ]
}
```
Test contests have `maxParticipants` in `settings` instead of the team keys.

---

## 5. Contest history — `/api/history` 🔒

### GET `/api/history`
Query: `status` (`live|finished|cancelled`, default: everything except scheduled), `page`, `limit`.
Response 200 `data`:
```json
{
  "items": [
    { "id": 5, "title": "Class 10 Maths Quiz", "contestType": "versus", "status": "finished",
      "capacity": 10, "participants": 8, "questions": 3, "winner": "Team A",
      "startedAt": "...", "endedAt": "..." }
  ],
  "page": 1, "limit": 20, "total": 1, "pages": 1
}
```

### GET `/api/history/:id`
Response 200 `data`:
```json
{
  "contest": { "id": 5, "title": "...", "contestType": "versus", "status": "finished", "capacity": 10, "settings": { }, "startedAt": "...", "endedAt": "...", "winner": "Team A" },
  "results": [ "same structure as the Results response below" ],
  "questions": [
    { "position": 1, "questionId": 16, "questionText": "...", "questionType": "mcq",
      "defaultTimeSeconds": 20, "extendedSeconds": 0, "extensionCount": 0, "timeLimitSeconds": 20,
      "answered": 8, "correct": 6, "avgCorrectMs": 3200 }
  ]
}
```
(`results` is the full Results object described in section 7.)

### GET `/api/history/:id/answers`
Query: `participantId` (optional, one player only).
Response 200 `data`: array
```json
[
  { "participantId": 101, "name": "Om", "team": 1, "questionPosition": 1, "questionId": 16,
    "answer": "B", "correct": true, "responseTimeMs": 2100, "speedTag": "fast",
    "displayedAt": "...", "answeredAt": "..." }
]
```

---

## 6. Public — no login

### GET `/api/public/contests/:code`
Used by the join page. Only works while the contest is open in memory.
Response 200 `data` (versus):
```json
{ "status": "lobby", "joinOpen": true, "title": "Class 10 Maths Quiz", "type": "versus", "totalQuestions": 3, "teamNames": ["Team A", "Team B"], "teamSize": 5 }
```
Test contests return the same without `teamNames` and `teamSize`.
404 `NOT_FOUND` if the code is unknown or the organizer has not opened the contest yet.

---

## 7. Results — `/api/results/:token`

### GET `/api/results/:token`
`token` is the signed link given to players when a contest ends (`/results/<token>` page). Invalid or expired: 401 `INVALID_RESULTS_LINK`.
Response 200 `data`:
```json
{
  "contest": { "id": 5, "title": "...", "type": "versus", "status": "finished", "startedAt": "...", "endedAt": "...", "totalQuestions": 3, "askedQuestions": 3 },
  "winner": { "type": "team", "team": 1, "name": "Team A", "score": 370, "players": 2 },
  "loser":  { "type": "team", "team": 2, "name": "Team B", "score": 270, "players": 2 },
  "teams": [ { "team": 1, "name": "Team A", "score": 370, "players": 2 }, { "team": 2, "name": "Team B", "score": 270, "players": 2 } ],
  "standings": [
    { "rank": 1, "participantId": 101, "name": "Om", "team": 1, "score": 250, "correct": 2, "answered": 3, "accuracy": 67, "avgMs": 1950 }
  ],
  "awards": [
    { "key": "brilliant", "title": "Brilliant", "emoji": "🧠", "participantId": 103, "name": "Ravi", "team": 1, "detail": "2 correct answers" }
  ]
}
```
`winner.type` is `team`, `player` or `draw`. In test contests `teams` is `null` and winner/loser are players. `accuracy` is a percentage.

---

## 8. Single-screen contests — `/api/contests/:id/screen` 🔒

For a contest played on **one device** (the organizer's screen). The frontend picks the questions from the user's inventory (`GET /api/questions`), shows them, runs the timer and keeps the score itself. The server stores only:

**title, created time, start time, end time, team names and the winner.**

No questions, players or answers are stored for these contests, and they do not count toward the daily contest quota.

Flow: create the contest with `POST /api/contests` and `"deviceMode": "single"` (no PIN or questions needed; they are ignored if sent), then:

`scheduled` → **start** → `live` → **end** → `finished` (or **cancel** → `cancelled`)

They appear in `/api/history` like any contest. `GET /api/history/:id` returns the summary with `results: null` and `questions: []`.

#### Single-screen contest object
```json
{
  "id": 7, "title": "Class Quiz", "contestType": "versus", "deviceMode": "single", "status": "finished",
  "teamNames": ["Lions", "Tigers"],
  "createdAt": "2026-12-01T00:10:00.000Z", "startedAt": "2026-12-01T00:15:00.000Z", "endedAt": "2026-12-01T00:40:00.000Z",
  "winner": "Tigers"
}
```
`teamNames` is `null` for test contests. `startedAt` is `null` until the contest is started.

### GET `/api/contests/:id/screen`
Response 200 `data`: the object above.

### POST `/api/contests/:id/screen/start`
Only for a `scheduled` contest created with `"deviceMode": "single"`. Request (optional):
```json
{ "teamNames": ["Lions", "Tigers"] }
```
`teamNames`: two different names, 1 to 30 characters each, versus contests only.
Response 200 `data`: the object above with status `live`.
Errors: 409 `BAD_STATE` (not scheduled), 409 `WRONG_MODE` (the contest was created with `deviceMode: "multi"`).

### POST `/api/contests/:id/screen/end`
`live` → `finished`. Request:
```json
{ "winner": "Tigers", "teamNames": ["Lions", "Tigers"] }
```
- `winner`: 1 to 100 characters, or `null`. For a **versus** contest it must be one of the two team names or `"draw"`. For a **test** contest it is the winning player's name (free text).
- `teamNames`: optional, saves the final team names.

Response 200 `data`: the object above with status `finished`. 400 if the winner does not match the team names.

### POST `/api/contests/:id/screen/cancel`
`live` → `cancelled`. Request: no body. Response 200 `data`: the object above.

**Housekeeping:** a live single-screen contest survives a server restart. One that is never ended is cancelled automatically after `SINGLE_SCREEN_STALE_HOURS` (default 12) by the maintenance job.

---

## 9. Website tracking — `POST /api/track` (public)

Lets the website record the top of the sign-up funnel. No login, rate limited (`TRACK_RATE_LIMIT_PER_MINUTE` per IP), batched (`TRACK_MAX_BATCH` events per call).

```json
{ "events": [
  { "event": "visit",          "visitorId": "k3j2h4g5f6d7", "source": "instagram" },
  { "event": "signup_started", "visitorId": "k3j2h4g5f6d7", "source": "instagram" }
] }
```
A single event object (no `events` array) is also accepted. Reply `202 { "success": true, "data": { "accepted": 2 } }`.

- `event`: only `visit` or `signup_started` can be sent from the browser.
- `visitorId`: random id the website keeps in the browser (8–64 letters, digits, `_` or `-`). No personal data.
- `source`: the `utm_source`, lowercase letters, digits, `_`, `.`, `-` (max 40). Missing or invalid becomes `direct`.
- `signup_done` and `first_contest_created` are recorded by the server itself, so nobody can fake a conversion.
- Sign-up source: send `utm_source` (or `utmSource`) in the body of `POST /api/auth/signup` and `POST /api/auth/google`. It is stored in `users.signup_source`.

---

## 10. Super admin — `/api/admin` 🔒 (role `super_admin`)

Needs `Authorization: Bearer <token>` of a user whose `users.role` is `super_admin` (otherwise `403 FORBIDDEN`).
All reports take `?from=YYYY-MM-DD&to=YYYY-MM-DD` (both days included, days bucketed in **Asia/Kolkata**, `REPORT_TIMEZONE`). Default is the last 30 days, the longest range is 366 days. Reports are cached for 60 seconds (`X-Cache: HIT|MISS`), run with a 5-second statement timeout, and at most 2 report queries run at the same time.

| Route | Shows |
|---|---|
| `GET /api/admin/growth` | `daily[]` new users, active organisers, contests created · `activeNow` (total users, DAU, WAU, MAU from `last_active_at`) · `retention.cohorts[]` weekly signup cohorts with `weeks[0..8]` `{ active, rate }` · `activation` (first contest within 7 days) |
| `GET /api/admin/funnel?source=` | `steps`: `visits`, `signupStarted`, `signedUp`, `firstContest` plus the step-to-step rates. `source` is optional |
| `GET /api/admin/sources` | the same steps per source (`direct`, `instagram` …), most visits first |
| `GET /api/admin/contestants` | `daily[]` players, unique and returning devices, answer rate · `totals` · `join` (requests, failed by code, approved, `successRate`) · `completion` (finished / left / kicked, `rate`) · `answers` (answer rate, speed-tag mix) |
| `GET /api/admin/health` | `requests` and `daily[]` (requests, error rate, median, p95, slow > 1 s) · `slowestRoutes` · `sockets` (connections, join failures, disconnect reasons) · `system[]` (memory, event-loop delay, peak sockets) · `now` (uptime, database ping, memory, open contests, sockets; always fresh) |
| `GET /api/admin/errors?kind=server\|client\|all&limit=25` | most frequent errors: `source`, `status`, `code`, `route`, `message` (numbers masked as `#`), `count`, `firstSeen`, `lastSeen`. Default `kind=server` (5xx and unexpected socket errors) |
| `GET /api/admin/live` | contests open right now with players, connected players, pending requests, phase, host; never cached |

Notes
- Active organiser = a user who created a contest that day.
- Funnel visits and sign-up starts are counted per visitor id, sign-ups and first contests per user, so the steps are period totals, not one tracked group of people.
- Request, socket and system metrics are kept `METRICS_RETENTION_DAYS` (30); events and errors `EVENTS_RETENTION_DAYS` (90). Older rows are deleted by the maintenance job.
- Median and p95 are estimated from duration buckets (≤50, 100, 250, 500, 1000, 2500 ms, over).

---

## Live contests use Socket.io, not REST
See `README.md` for the socket events (`admin:*`, `player:*`, `answer:submit` and the events the server sends).
