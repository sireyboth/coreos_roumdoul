# CoreOS Platform Admin

The web app our platform team uses to look after customer companies. Customers use
`frontend/`; the two apps are separate and share only the Laravel API.

Built so far:

- **Dashboard:** revenue, unpaid invoices, company growth, plans and latest activity
  (`Services/Platform/Dashboard/Overview.php`), and what needs attention: trials ending within 7 days, ended subscriptions on
  active companies, active companies with no plan, companies at a plan limit, overdue invoices,
  and last month's missing exchange rate. One class per check in
  `backend/app/Services/Platform/Dashboard/Rules/`.
- **Companies:** list and detail, read only. The header search opens any company.
- **Billing:** a record of invoices sent to companies, in USD. Nothing is charged and companies
  don't see it. An invoice is never edited or deleted: mark it paid, or void it and issue another.
- **Modules:** add and edit the features a plan can include. The code never changes.
- **Plans:** create and edit, with modules, limits and prices. A change reaches every company on
  the plan at once. Plans are not deleted here; set one to inactive instead.
- **Subscriptions:** each company's plan, billing price, status and dates, with its history.
  The status is a record only: it does not block a company or remove modules.
- **Tax rates:** tax on salary and NSSF for Cambodia, by the date they take effect. A rate in
  force or in the past is read only; copy it and give the copy a future date.
- **Exchange rates:** the monthly riel rate for payroll tax.
- **Audit logs:** who changed what, across all companies. Passwords and tokens are hidden.
- **Team:** platform admins and their roles. Nobody can give more access than they have, or
  change their own roles or status. People are disabled, not deleted. Passwords need at
  least 12 characters.

Company module overrides, feature flags, system settings and support access are still done in the Filament panel (`backend`'s `/admin`).

## Run it locally

```bash
# Terminal 1: the API
cd backend && php artisan serve

# Terminal 2: this app, on http://localhost:3001
cd admin && npm install && npm run dev
```

The API address defaults to `http://localhost:8000`. To change it, copy `.env.example`
to `.env.local`. Check that nothing else is using that port.

## Demo data

Fills an empty local database with made-up companies, subscriptions and invoices. It refuses to
run outside local, or when any company exists:

```bash
cd backend && php artisan db:seed --class=DemoPlatformSeeder
```

## Sign in

Platform admins are not company users. Create one in `backend/`:

```bash
php artisan platform:make-admin
```

The same account works here and in the Filament panel. A sign-in here lasts 12 hours.

## Checks

```bash
npm run lint
npx next typegen && npx tsc --noEmit
npm run build
```

## Hosting (nothing is deployed yet)

The app gets its own address, `admin.<our domain>`, separate from the customer app.

1. Deploy the backend first and run `php artisan migrate`. There are two new migrations:
   `2026_12_29_100000_add_team_platform_permissions` (the `team.*` permissions) and
   `2026_12_30_100000_create_platform_invoices` (the invoice table and `billing.*`
   permissions). There are no new environment variables.
2. Make sure production has a platform admin (`php artisan platform:make-admin`).
3. Create a second site on the host from this repository, with `admin` as its root folder.
4. Set `NEXT_PUBLIC_API_URL` to the production API address **before** building.
5. Build with `npm ci && npm run build`; start with `npm start` (port 3001), or let a
   Next.js host run it.
6. Point the DNS record of `admin.<our domain>` at that site, with HTTPS.
7. Check: sign in, open a company, and confirm `/robots.txt` disallows everything.

Worth adding at the host: limit who can reach the address (VPN, IP list or an access gate),
since this sign-in reaches every company and has no second factor yet.
