# CoreOS Roumdoul — Business OS

A modular monolith business operating system for Cambodian businesses.
One Laravel backend and one database serve every client: web, mobile, and future integrations.
Keep it secure, modular and simple. Add complexity only when a real requirement needs it.

```text
backend/    Laravel 12 API (/api/*) + Filament platform admin (/admin)
frontend/   Next.js web app for customer companies (read frontend/CLAUDE.md and frontend/AGENTS.md first)
admin/      Next.js app for our platform team only (read admin/CLAUDE.md first)
mobile/     Expo app (read mobile/README.md and mobile/AGENTS.md first)
```

**Mobile status:** `mobile/` is prepared but not in production yet. UI work is web-only
unless asked. Still keep API changes backward compatible for when it ships.

---

## 1. Architecture rules

- **Modular monolith, not microservices.** One API, one database, one business logic layer,
  one auth system. Never build a separate backend or duplicate business logic for a client.
- **One API for all clients.** Web and mobile call the same endpoints with a Sanctum Bearer
  token. Business calculations live in the backend only; clients only present them.
- **Thin controllers.** Controllers validate (Form Requests) and call a service.
  Business rules live in `app/Services/<Module>/`. Models hold data and relationships.
- **Modules don't write each other's tables.** Call the owning module's service, or dispatch
  an event for a real business event (e.g. a completed sale lowers stock through Inventory).
  Use after-commit listeners when the event comes from inside a transaction.
  Avoid circular service dependencies.

### Module layout

```text
backend/app/Http/Controllers/Api/<Module>/
backend/app/Services/<Module>/
backend/app/Services/AuditLogger.php, NotificationService.php   (genuinely shared)
backend/routes/api/<module>.php
backend/tests/Feature/Api/<Module>/
```

Modules with routes today: Account, Organization, Schedules, Access, Attendance, Requests,
Payroll, Telegram. Supporting service folders: Company, Employees, Push, Ai.
Future: POS, Sales, Inventory, Ordering.

Older tests sit flat in `tests/Feature/Api/`. Put new tests in the module folder; don't move
old ones without a reason.

---

## 2. Routes and API versions

- One route file per module in `backend/routes/api/`, `require`d from `routes/api.php` inside
  the signed-in, active-company group. A new module = a new file + one `require`.
- `RouteProtectionTest` fails if any API route is left open without sign-in. Keep it passing.
- `routes/api/platform.php` is the exception: `/api/platform/*` for `admin/` only, loaded
  outside the company groups with its own sign-in (`auth:platform_api`).
- Every route is served at `/api/...` (web, older clients) and `/api/v1/...` (mobile,
  route names `v1.*`). Both must run the same business logic.
- Don't rename or remove endpoints. Add, don't break. A breaking change goes into a new
  version, never into v1.
- Before changing an endpoint, check its consumers in `frontend/` and `mobile/`.

---

## 3. Frontend

- Components: `components/dashboard/<module>/` (attendance, schedules, employees, organization,
  access, payroll, requests, excel, charts) + `layout/` + `shared/`. Utilities: `lib/api/`,
  `lib/excel/`, `lib/pdf/`, `lib/export/`. Never add files flat in `components/dashboard/` or
  `lib/` when a module folder fits.
- API client in `frontend/src/lib/api/`: `client.ts` (token, headers, retry, errors) + one file
  per module with its types and a `<module>Api` object, merged in `index.ts`. Import from
  `@/lib/api`. Never bypass it with a direct `fetch`.
- **i18n:** every UI string has both English and Khmer text in `frontend/src/lib/i18n/en/` and
  `km/` (same file layout). Use the approved words and style in
  `frontend/src/lib/i18n/GLOSSARY.md`. Western digits for times, dates and money.
- **No emoji** in UI text or i18n strings. Use lucide icons or plain text.
- **No Prettier.** The project has no Prettier config; running it rewraps whole files.
- Look: keep the existing colourful style. Repeated elements use soft tints; solid gradients
  only for single accents. Propose design changes before redesigning a screen.

---

## 4. Mobile and admin

`admin/` and `frontend/` never import from each other (lint rule `boundaries/separate`),
share no sign-in code, storage or cached data, and `frontend/` never calls `/api/platform/*`.
Its own rules are in `admin/CLAUDE.md`.

- `mobile/src/lib/api/` mirrors the frontend API (one file per module, merged into `api`),
  always on `/api/v1`.
- Token in Expo SecureStore, never AsyncStorage. Never log tokens.
- Screens in `mobile/src/app/(app)/`; `_layout.tsx` guards sign-in with `Stack.Protected`.
- UI: NativeWind + React Native Reusables (`src/components/ui/`) + lucide via `<Icon as={...}>`.
  No hand-written `StyleSheet` for new screens. Add packages with `npx expo install`.

---

## 5. Multi-tenancy (critical)

<critical>
Company data must never leak between tenants.
</critical>

- Every business table has `company_id` (and `branch_id` where it applies).
- Every query is scoped to the signed-in user's active company. Never query across companies
  except in explicit, authorized platform admin code (Filament and `app/Services/Platform/`),
  kept separate from company code. Platform controllers never go in company folders.
- Never trust a `company_id`, `branch_id` or record ID from the client. Resolve the record
  inside the company before reading, updating, deleting, exporting or downloading it:

  ```php
  $employee = Employee::query()
      ->where('company_id', $companyId)
      ->findOrFail($employeeId);
  ```

- Same rules for relationships, reports, imports, exports and file downloads.
- Enforce branch access where it applies.
- Queued or deferred jobs carry their own company and branch IDs. Never rely on whichever
  company is active in a later request.

---

## 6. Permissions

- Modules are gated by `module:<key>` and `company_permission:<perm>` middleware.
  Enforce on the backend; a hidden menu item is not security.
- New permission: follow the existing naming, update permission sync, test allowed and
  denied access, and check existing roles aren't changed by accident.

---

## 7. Business logic and data integrity

- Use transactions when several related writes must succeed together. Think about
  concurrent requests, use unique constraints, and block duplicate processing.
- **Money** (payroll, sales, payments): decimal columns, no floating-point maths, consistent
  rounding. Never silently change an existing calculation. Keep history; don't delete
  financial records.
- **Company owns policy:** legal rules (e.g. Cambodian labour law) are a default plus a company
  setting and a warning. No hard floors when the company turns a rule off.
- **Stock is a ledger** of movements (in, out, transfer, adjust), never one overwritten number.
  Corrections are new adjustment movements with a reason, not edits to old movements.

---

## 8. Errors and debugging

- Every request gets an ID (`AssignRequestId` middleware): `X-Request-Id` header, on every log
  line, and in every API error body. When debugging, ask for the request ID and search the logs.
- Logged errors include `user_id` and `company_id` automatically (`bootstrap/app.php`).
- API errors always look like `{ "message", "code", "request_id" }`; 422 adds `"errors": {}`
  with `code: "validation_error"`. Use a meaningful business `code` (`plan_limit_reached`,
  `trial_expired`) and never replace one with a generic code.
- Catch exceptions only to recover, clean up, translate or log. Never swallow them silently.
  No stack traces in production responses.

---

## 9. File storage

- Uploads use `Storage::disk(config('filesystems.uploads'))` (set to `s3` in every
  environment). Don't hardcode a disk name and don't change that setting.
- Store the object key and metadata in the database, not the file. Unique keys. Validate MIME
  type, extension and size. Sensitive documents are private and served by signed URL, only
  after checking the user may see the underlying record.
- Replacing a file (S3 isn't rolled back by a DB transaction): upload new → save the DB
  reference → delete the old file. If the DB save fails, delete the new upload.

---

## 10. Security

- Validate all input; use the query builder / Eloquent bindings (no raw SQL with user input).
- Never log passwords, tokens or document contents. Secrets stay in `.env`.
- Rate-limit public and sensitive endpoints.

---

## 11. Database and local environment

- Local backend uses PostgreSQL (`127.0.0.1`, database `business_os`), the same type as
  production. Never point a local `.env` at the Laravel Cloud production database.
- **The local database holds real data.** Don't run `migrate`, `db:seed`, `migrate:fresh`,
  `migrate:rollback`, tinker writes or deletes without asking first. List pending migrations
  and say what each does.
- Tests use SQLite in memory (forced by `phpunit.xml`), so `php artisan test` is safe.
  SQLite passing doesn't prove PostgreSQL behaviour; avoid DB-specific SQL.
- Migrations are additive; `down()` only removes what its `up()` added.
- The project is worked on from more than one computer: `git fetch` before deciding a feature
  doesn't exist. After pulling, run `composer install` / `npm install` when lock files change.
- On Windows: don't rewrite files with PowerShell `Set-Content` (it garbles Khmer text and
  adds a BOM). Windows npm drops `@emnapi` entries from `package-lock.json`; restore them by
  hand instead of regenerating the lock file.

---

## 12. Checks (CI runs these on every push — `.github/workflows/ci.yml`)

```bash
# backend/
./vendor/bin/pint                                # CI runs: pint --test
./vendor/bin/phpstan analyse --memory-limit=1G   # Larastan; new code adds nothing to phpstan-baseline.neon
composer audit
php artisan test

# frontend/
npm run lint
npx next typegen && npx tsc --noEmit
npm run build

# admin/
npm run lint
npx next typegen && npx tsc --noEmit
npm run build

# mobile/
npm run lint
npx tsc --noEmit
```

- Add a feature test for every new endpoint and every bug fix.
- For business endpoints, test: own company allowed, other company denied (guessing IDs
  fails), branch restrictions, module/permission denied, validation errors, error format.
- Never disable lint rules, weaken types or edit the baseline to make a check pass.
- Never claim a check passed unless it ran. If it couldn't run, say why.

---

## 13. Git

- Check `git status` first. Never overwrite, reset or discard the user's changes without asking.
- New feature that may go live on its own: propose a `feature/<name>` branch from an
  up-to-date `main` and ask before creating it. Hosting deploys from `main`.
- Commit only when asked. Keep changes focused; no unrelated refactors.
- Never commit secrets or generated files.

---

## 14. Documentation

- System documentation (architecture, ERD, business flows, module relationships):
  none yet. Ask before creating one; once it exists, keep updating that one document and
  never create another. Don't document planned features as if they exist.
- `backend/resources/ai/system-guide.md` is the user guide the in-app AI assistant reads.
  Update it when screens, menu names or workflows change.

---

## 15. How to work

1. **Understand:** read the existing code, search before assuming something doesn't exist,
   check web and mobile consumers.
2. **Plan** (skip for small changes): what changes, what's reused, DB changes, API impact, risks.
3. **Implement:** extend existing code; reuse shared pieces, but don't abstract what's used once.
   Comments explain *why* and business rules, not what the code obviously does.
4. **Verify:** run the relevant checks above; look at the real screen for UI changes.
5. **Report:** what changed, files touched, key decisions, checks run, what's left. Be honest
   about what wasn't verified.

**Don't rebuild what already works. Don't overcomplicate what can be simple.
Don't break what existing customers already depend on.**
