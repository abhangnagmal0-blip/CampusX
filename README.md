# CampusX: student ERP

Status: **Stage 1 (database), Stage 2 (authentication backend), and Stage 3 (frontend shell) are built.**

Stack: PostgreSQL, Node.js (Express, TypeScript), Python (FastAPI), Vite + React + TypeScript + Tailwind.
This repository contains the database (`database/`), authentication backend (`backend/`), and Stage 3 frontend (`frontend/`).

## Run it on Windows + VS Code

Prerequisites: Docker Desktop (running), Node.js 18 or newer.

```powershell
copy .env.example .env
docker compose up -d                 # starts PostgreSQL and Mailpit
cd database
npm install
npm run setup                        # applies all migrations, then the seed data
npm run test:db                      # proves the database rules reject bad data
```

Expected result: 13 migrations applied and 17 `PASS` lines from the test.
Mailpit (fake inbox for OTP emails, used from stage 2) opens at http://localhost:8025.
To inspect the data: `docker exec -it campusx-postgres psql -U campusx -d campusx`.
To wipe and rebuild in development: `npm run reset` then `npm run setup`.

## Folder layout

```
database/migrations/   numbered SQL files, applied in order, each in a transaction
database/seeds/        roles, 75% rule, BCA, 6 semesters, sample divisions
database/scripts/      run.mjs: migrate / seed / test / reset
database/tests/        smoke_test.sql: checks the database rules
```
Never edit an applied migration; add a new numbered file (the runner refuses edited files).

## Migration map

| File | Contents |
| --- | --- |
| 001 | users, roles, memberships, college settings |
| 002 | departments, programs, academic years, semesters, divisions, minor tracks, subjects |
| 003 | student/faculty profiles, HOD assignments, enrollments, course offerings, minor selection |
| 004 | attendance sessions and records, attendance % view |
| 005 | files, assignments/activities, submissions, assessments (marks columns), marks |
| 006 | study material, notices, events board view |
| 007 | in-app notifications, email outbox |
| 008 | OTP codes, refresh sessions |
| 009 | audit log, correction approvals, import batches |
| 010 | student profile achievements with verification status |
| 011 | performance indexes, locked_at column, non-negative checks, max_marks reduction guard, initial RLS |
| 012 | `security_invoker = true` views (`v_attendance_summary`, `v_events`) |
| 013 | security & integrity hardening: pinned search_path, safe UUID helper, composite outbox FK, OTP redaction flag, locked-record & offering-membership guards, append-only audit_logs, security_invoker views, RLS on remaining 5 tenant tables |

## How your requirements map to the schema

- **75% minimum attendance:** stored in `institution_settings`; `v_attendance_summary` gives the percentage per student per subject.
- **Teacher-entered CIE, practical and assignment marks:** each `assessments` row is a column of the Excel-style grid with its own `max_marks`; `marks` rows are the cells. The database rejects marks above the maximum.
- **Assignments/activities per class and division:** `assignments.course_offering_id` points to a subject taught to one division.
- **One minor for all 6 semesters:** the student picks one `minor_tracks` row (`UNIQUE` per student). Each semester's paper of that track is a `subjects` row of type MINOR. Minor classes mix divisions, so they use `course_offerings` of type ROSTER plus `course_offering_students`.
- **Events board:** `v_events` computes UPCOMING / ONGOING / COMPLETED from the clock.
- **Individual deadline reminders:** one `notifications` row per student, with a `dedupe_key` so none is sent twice, and `email_outbox` for retried emails.
- **Corrections:** locked attendance and marks change only through `correction_requests` (teacher asks, HOD approves).

## Assumptions to confirm (also marked in the SQL)

1. Only `PRESENT` counts as attended; `LEAVE` does not.
2. Seed data is a placeholder: college "Demo College", divisions A and B, term dates. Replace before a pilot.
3. Marks lock on the teacher's or HOD's action; the exact rule is built in stage 6.
4. The internal total formula is NOT in the schema yet, because it has not been specified.
5. PostgreSQL row-level security (RLS) policies cover all 35 tenant-related tables (011 + 013) and `v_attendance_summary` / `v_events` use `security_invoker = true`. To enforce RLS strictly at runtime (non-owner role), run `database/scripts/setup_app_role.sql` manually and set `DATABASE_APP_URL` in `.env`.

## Stage 2: backend authentication
See `backend/README.md`. Short version (after the Stage 1 steps above):
```powershell
cd backend
npm install
npm run seed:demo
npm run dev
```
If your `.env` was created in Stage 1, copy the new "Backend API" lines from `.env.example` into it.

## Stage 3: frontend shell
See `frontend/README.md`. Short version:
```powershell
cd frontend
npm install
npm run dev
```
Opens at http://localhost:5173 (proxies `/api/*` to `http://localhost:4000`, and also includes an Instant UI Design Preview mode when the backend is offline).
