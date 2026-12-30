# Platform Admin app (our team only)

`frontend/` is for customer companies. This app is for the CoreOS platform team.
The root CLAUDE.md rules apply too. Next.js here has breaking changes: read the guide in
`node_modules/next/dist/docs/` before using an API you haven't used in this app.

## Layout

```text
src/app/                 pages: thin, they load a feature and show it
  login/   (panel)/      (panel) = signed-in pages: one layout, one login check
src/features/<area>/     components, hooks and helpers of ONE area
src/components/ui/       basic parts (copied from frontend/ only when needed)
src/components/layout/   sidebar, header, platform label
src/components/shared/   used by 2 or more areas (create it when that happens)
src/lib/api/             client.ts + one file per area
src/lib/permissions.ts   the only place for permission codes and can()
src/lib/i18n/en/  km/    admin text only, one file per area
```

Backend side: `routes/api/platform.php`, `Controllers/Api/Platform/`,
`Services/Platform/<Area>/`, `tests/Feature/Api/Platform/`. Assistant dashboard rules
go in `Services/Platform/Dashboard/Rules/`, one class each.

## Rules

- **One area, one name** everywhere: page, feature, API file, controller, service, text file, test.
- Never import from `frontend/`; a feature never imports another feature. Lint enforces both.
- Call only `/api/platform/*`, through `@/lib/api`. No direct `fetch`.
- No calculations or business rules in pages or components: they live in backend services.
- No shared package, sign-in code, cache or saved user details with the client app.
- No install prompt, service worker or company branding. Keep search engines out.
- On a company page, always show which company is being viewed or changed.
- Every new endpoint: check the permission (`platform_permission:<area>.view|manage`) and test
  both allowed and refused. New permission codes go in `lib/permissions.ts` too.
- Look: teal accent, dark teal sidebar, "Platform Admin" label on every page and the login.
- Split a file when it does more than one job. No unused code, no catch-all helper files.

## Adding an area (copy `companies`)

1. API: route in `platform.php`, controller, Form Request, service, test.
2. `lib/api/<area>.ts`, listed in `lib/api/index.ts`.
3. `features/<area>/`, then a thin page under `app/(panel)/<area>/`.
4. `lib/i18n/en/<area>.ts` and `km/<area>.ts`, listed in both `index.ts`.
5. A line in `components/layout/sidebar.tsx` and in `lib/permissions.ts`.
