# Backend build request: Phase 3, next steps (from the mobile app, 2026-12-05)

You are working in the Zuri backend (`Backend_zuri_ed`: Go user/gateway/sync services, Python academic service, Supabase migrations). The mobile app (`Zuri_mobile`) now keeps chats, planner, feed, research, progress, onboarding status and the student's academic profile on the server (mobile PRs #44 and the profile-sync PR). Three things are still phone-only because the server has nowhere to put them. Build the APIs below.

Check what's already deployed before you start (migrations 031–035 are live per the mobile PR #44). Follow the conventions the existing Phase 3 areas already use, so the phone's sync engine works with no special cases.

## Conventions (same as the existing Phase 3 areas)

- **Catch-up:** `GET …?updated_since=<ISO>&limit=&cursor=` → `{ items | <plural>, next_cursor, server_time }`. Soft-deleted rows come back with `deleted_at`, so other devices remove them.
- **Idempotent writes:** every create takes the phone's own id as `client_id`. A retried POST returns the existing row (`status: "skipped"`), never a duplicate. Bulk upload: `POST …/bulk { <plural>: [...] }` → `{ created, skipped, items: [{ client_id, id, status }] }`, up to 200 per batch.
- **Conflicts:** `PATCH` takes `base_updated_at`. If the row changed since then, answer `409` with `detail.current` = the server's row. If it was deleted, answer `409` with code `deleted`.
- **Live events:** after every write, publish `<area>.changed` to the user's devices through the sync service with `data: { area, op: "upsert"|"delete"|"reset", ids, device_id, at }`. Take `device_id` from the `X-Device-ID` request header, which the phone sends on every write, so the writer ignores its own event. Event type must match `^[a-z]+\.changed$`.
- **Errors:** JSON `{ error: { code, message, detail? } }`; 401/403/404/409/422 as usual.
- **Tests:** add handler and service tests next to the existing ones, including idempotency, `updated_since`, 409 and the event publish. Update `docs/integration/MOBILE_API_GUIDE.md`.
- **Release:** one migration per part, numbered after the latest one deployed. Ship each part as its own PR.

---

## Part 1: student profile fields (small, do first)

The phone saves name, school, department and academic level with `PUT /users/me`, and level and semester with `PUT /academic/profile`. Three fields have no server home yet (mobile BACKEND_REQUESTS #13):

| Phone field | Add to | Type / rules |
|---|---|---|
| `matricNumber` | `users` (user service) as `matric_number` | varchar(64), trimmed, uppercased; optional |
| `faculty` | `users` as `faculty` | varchar(255); optional |
| `verification` | read-only `matric_status` | `unverified` \| `pending` \| `verified`; becomes `pending` whenever `matric_number` changes; only a school admin (or the institution records integration) sets `verified` |

- `PUT /users/me` accepts `matric_number` and `faculty`. `GET /users/me` and the PUT response return them, plus `matric_status`.
- Mirror the matric number onto the student's default membership `identifier` when that is empty (the phone already reads `identifier`).
- After any `PUT /users/me` or `PUT /academic/profile`, publish `profile.changed` (same event shape as above, `op: "upsert"`). The phone announces this itself today; once the server does it, the phone will stop.
- Add `updated_at` to the `GET /users/me` response so the phone can tell which copy is newer.

## Part 2: per-device sync status (small)

The web app should be able to say "Your phone still has changes on the way" and "Last synced from Ada's Pixel 3 minutes ago".

- `PUT /sync/devices/me` (header `X-Device-ID`) with body `{ device_type: "mobile"|"web"|"tablet", device_name?, app_version?, pending: number, last_synced_at: ISO }`. Upsert into the existing `zuri_sync.device_state` table (add columns if needed: `device_name`, `app_version`, `pending_count`, `last_synced_at`, `updated_at`). The phone calls it after every sync run and whenever its pending count changes (it debounces this to at most once every 10 s).
- `GET /sync/devices` → `{ devices: [{ device_id, device_type, device_name, app_version, pending, last_synced_at, last_seen_at, is_current }] }` for the signed-in user, newest first.
- `DELETE /sync/devices/:device_id` forgets a device (for example, a lost phone). It doesn't sign it out; sessions already do that.
- Publish `devices.changed` when a device's `pending` goes from more than 0 to 0, or the other way.

## Part 3: lecturer APIs (large)

The lecturer app (`src/context/lecturer-context.tsx`) keeps everything on the phone. Move it to the academic service. Only users with an **active** `lecturer` membership at the course's institution may write. Students see only **published** items for courses they're enrolled in.

**3a. Lecturer profile.** Use `GET/PUT /academic/lecturer/profile` with fields `{ title, full_name, staff_id, department, verification: "unverified"|"pending"|"verified", onboarded_at }`. Changing `staff_id` sets `pending`; a school admin confirms it with `POST /academic/admin/lecturers/:user_id/verify`. Event: `lecturer.changed`.

**3b. Courses taught + weekly slots.**
- `GET /academic/lecturer/courses?updated_since=`
- `POST /academic/lecturer/courses` with `{ client_id, course_id? | code, title, level, cohort_size? }`. Link to the catalogue course when `course_id` or a matching code exists; otherwise create a private course owned by the lecturer.
- `PATCH` / `DELETE /academic/lecturer/courses/:id`
- Slots: `POST/PATCH/DELETE /academic/lecturer/courses/:id/slots[/:slot_id]` with `{ client_id, day: "Mon".."Sun", start_time: "HH:MM", end_time, venue }`
- `cohort_size` defaults to the live enrolled count when not set.
- Event: `teaching.changed`.

**3c. Announcements.**
- Use `…/courses/:id/announcements` with list, create, PATCH and DELETE, and the body `{ client_id, title, body, important }`.
- Creating one notifies enrolled students: a push of type `announcement` with `{ course_id, announcement_id }`. Set `important: true` to bypass quiet hours.
- Students: `GET /academic/courses/:id/announcements`.
- Event: `announcements.changed` to the lecturer's devices and to every enrolled student.

**3d. Quizzes.**
- Use `…/courses/:id/quizzes` with list, create, PATCH, DELETE and `POST …/:quiz_id/publish`, and the body `{ client_id, title, source, questions: [{ id, prompt, options: string[], answer_index, explanation? }], status: "draft"|"published" }`.
- Published quizzes appear to enrolled students. Their attempts go to the existing practice and progress endpoints with `source_kind: "lecturer_quiz"`, so they feed `lecturer-signals`.
- Event: `quizzes.changed`.

**3e. Revision packs.** Use `…/courses/:id/revision-packs` with `{ client_id, title, sections: [{ heading, points: string[] }], published }`, and the same rules as quizzes. Event: `revisionpacks.changed`.

**3f. Assessments.**
- Use `…/courses/:id/assessments` with `{ client_id, kind: "assignment"|"test"|"exam"|"project", title, due_at, venue?, weight?, instructions? }`.
- When published, each enrolled student gets the item in their planner (the existing planner area) as a read-only entry with `source: "lecturer"` and `source_id`. Edits and deletes flow to those entries, and the planner publishes `planner.changed`.
- Event: `assessments.changed`.

**3g. Role check on the existing route.** `GET /academic/courses/:idOrCode/lecturer-signals` has no role check (mobile BACKEND_REQUESTS #23). Restrict it to the course's lecturers and school admins.

## Done means

- Migrations applied on staging. All new routes are behind the gateway with auth, and `X-Device-ID` is passed through to the services.
- Tests pass, and the API guide is updated with request/response examples for every route.
- A short note for the mobile app: deployed URLs, any feature flag gating each part, and anything that differs from this request.
