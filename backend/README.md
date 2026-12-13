# BrainBlitz backend

Node.js 22 (CommonJS) · Express 4 · Socket.io 4 · PostgreSQL.
REST handles accounts, questions, profile, contests and history. Socket.io runs live contests in two modes: **versus** (organizer + Team A + Team B) and **test** (no teams).

## Setup

```bash
npm install
cp .env.example .env        # fill in DATABASE_URL, JWT secrets, etc.
createdb brainblitz         # or any database named in DATABASE_URL
npm run migrate             # applies ../database/schema.sql, then ../database/migrations/*.sql
npm start                   # or: npm run dev
```

Every setting lives in `.env` (validated at boot by `src/config/env.js`; the server exits with a clear message if something is missing or invalid). `GET /health` checks the database.

## Running a contest

1. `POST /api/auth/signup` / `login` → access token.
2. Add questions: `POST /api/questions`.
3. Create the contest: `POST /api/contests` (title, type `versus|test`, question ids, PIN, settings). The response holds the join code.
4. Organizer connects to Socket.io with `auth: { token }` and emits `admin:open { contestId }`.
5. Share `https://host/join/<CODE>` and the PIN. Players enter name + PIN and wait.
6. Organizer approves (`admin:approve`, `admin:approveAll`) → `admin:start` → `admin:next` (or auto-advance).
7. `admin:end` (or the last question) sends every player a signed link to `/results/<token>`.

## REST routes

| Area | Routes |
|---|---|
| Auth | `POST /api/auth/signup`, `login`, `refresh`, `forgot-password`, `reset-password`, `google` |
| Profile (JWT) | `GET/PATCH /api/profile` |
| Questions (JWT) | `GET/POST /api/questions`, `GET/PATCH/DELETE /api/questions/:id`, `GET /api/questions/deleted?type=subjective\|objective`, `POST /api/questions/:id/restore`, `DELETE /api/questions/:id/permanent` |
| Contests (JWT) | `GET/POST /api/contests`, `GET/PATCH /api/contests/:id`, `POST /api/contests/:id/duplicate` |
| History (JWT) | `GET /api/history`, `GET /api/history/:id`, `GET /api/history/:id/answers` |
| Public | `GET /api/public/contests/:code` (join-form info), `GET /api/results/:token` |
| Pages | `/join/:code`, `/results/:token`, assets under `/static` |

## Socket events

Organizer → server (all acked with `{ok, data}` or `{ok:false, error:{code,message}}`):
`admin:open`, `admin:duplicate`, `admin:myContests`, `admin:state`, `admin:approve`, `admin:approveAll`, `admin:reject`, `admin:setJoinOpen`, `admin:kick`, `admin:moveTeam`, `admin:start`, `admin:next`, `admin:setTime {seconds | deltaSeconds}`, `admin:updateSettings`, `admin:getAnswers`, `admin:end`.

Server → organizer:
`join:request`, `join:request:withdrawn`, `participant:joined|state|kicked|left`, `participants:list`, `teams:updated`, `contest:started`, `question:countdown|show|time|result`, `answer:live`, `settings:updated`, `join:state`, `contest:ended`.

Player → server: `player:join {code,name,pin}`, `player:rejoin`, `player:state`, `player:leave`, `answer:submit {questionIndex, answer}`, `time:sync`.

Server → player: `join:approved {token,state}`, `join:rejected`, `kicked`, `replaced`, `team:changed`, `question:countdown|show|time|result`, `answer:locked {questionIndex, reason}`, `contest:ended {reason, resultsUrl, results}`.

Phases: lobby → countdown → question → review → ended. All times are epoch ms plus `serverNow`, so clients correct for clock offset.

## Design notes

- Live contest state is held in memory in a single process. Run one instance (or use sticky sessions plus a single owner per contest). Results and history are persisted to PostgreSQL.
- Organizer limits: parallel contests per admin and total live contests (`MAX_PARALLEL_CONTESTS_PER_ADMIN`, `MAX_LIVE_CONTESTS`); participants max 50 (per team in versus).
- Join PIN attempts are rate limited per IP.
- `history_answers` is partitioned by month; `src/jobs/maintenance.js` creates partitions, purges old soft-deleted questions and recalculates ideal times.
- Pages are served under Helmet's CSP (no inline scripts). `upgrade-insecure-requests` is disabled so plain-http LAN use works; re-enable it behind HTTPS.
