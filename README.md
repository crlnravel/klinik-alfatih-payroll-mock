# Klinik Al Fatih payroll

Next.js App Router with PostgreSQL, Node 22.12+ and npm. The web app uses individual accounts. Old shared passwords and Python session cookies have no authority.

## Default access

| Role | Read payroll and salary lines | Employees and bank details | Monthly amounts and finalize | Slips and settings | Accounts, audit and schema |
| --- | --- | --- | --- | --- | --- |
| Viewer | Yes | No | No | No | No |
| Admin | Yes | Yes | Yes | Yes | No |
| Super Admin | Yes | Yes | Yes | Yes | Yes |

By default, Viewer sees **all employees' names and pay**, including the month not yet finalized. Reserve this role for authorized reviewers. All roles can change their own password. Employee job titles are independent of login accounts. Importing staff never creates logins.

Open Manajemen pengguna → Peran & hak akses as Super Admin to create roles and edit permissions. Changes are logged and revoke sessions for affected roles. Payroll editing, delivery and slip settings require payroll read access. Directory access includes bank details and employee pay components. Account administration, role changes, audit access and the database diagram are reserved for Super Admin. Under Akun, a Super Admin can create users, change roles, reset passwords and suspend access. Changes revoke the target's sessions. A Super Admin cannot edit their own access or suspend themselves. Changing your password signs you out everywhere. Sessions expire after eight hours. Ten failed attempts in ten minutes throttle login for that email.

## Setup

1. Run `npm ci`. Create an empty, dedicated PostgreSQL database with a migration owner and a separate login called `clinic_app`. For existing installations first back up the database and verify it matches the original schema. Resolve case-insensitive duplicate account emails, job titles and employee codes.
2. Set `DATABASE_URL` in the migration shell to the migration owner's URI. Supply `OWNER_EMAIL` and `OWNER_PASSWORD` from a private secret source for this step only. Run `npm run db:init` once. A fresh database starts with the owner account, linked to employee KAF-001 with the jabatan Administrasi. Use `npm run db:init -- --demo` only on a fresh local database to include 26 fictional employees. Use `npm run db:init -- --existing` for the original PostgreSQL schema. Existing users with placeholder or incompatible password hashes need a Super Admin reset.
3. Run `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/runtime.sql` as the database owner. Remove the migration and bootstrap credentials from the app environment. Copy `.env.example` to `.env.local`, set the runtime database URL for clinic_app, and set APP_ORIGIN to the exact browser origin without a trailing slash. Use HTTPS behind a reverse proxy on a hosted deployment. Only the runtime credentials belong in the deployed environment.
4. Run `npm run build` then `npm start`. Open http://127.0.0.1:3467/login locally. The default bind is loopback. A proxy must forward to this port. Use `npm run dev` for development.
5. Sign in with the initial owner's email and password. Create named accounts in Manajemen pengguna → Akun. Select an unassigned employee for each account. Use Profil saya to change your password. Keep at least one active owner. No default passwords or public registration.

The schema scripts run together in a transaction. The migration script also accepts a local, gitignored .local/migration.env. The app does not load that file. DB sessions store only token digests. Requests that mutate data must use POST, JSON and the configured origin. The browser receives role-specific server projections. Account and payroll changes are logged in audit_logs.

## Payroll

A new employee's number (KAF-001, …) is given automatically; adding one by hand goes in three steps. CSV imports use public/karyawan.csv and commit in one transaction; a `kode` column is optional there. Store account numbers as text. Slip gaji is one table with a row per employee. Uang Lembur and Jasa Layanan are typed straight into it and saved when you leave the box; they belong to that month only and start at zero in the next one. Fixed pay and deductions, which repeat every month, are edited by clicking the employee's name there, which needs directory access as well as payroll access. This month and last month are read live from those records, so nothing is created or copied by hand. Tinjau & finalisasi shows each payslip before anything is locked. Finalizing snapshots the active employees, locks the month and, when mail is on, queues the slips. Riwayat lists finalized months and exports them as CSV. Rekap tahunan adds up one year's finalized slips per employee, with the take-home pay month by month, and exports it in the columns of the clinic's salary sheet.

## Deleting

A position can be deleted once no employee uses it. Deleting an account keeps the employee. Deleting an employee also deletes their account, which only a Super Admin can do. You cannot delete your own account. Finalized payroll and the activity log are kept after either deletion.

Mail is off by default. To queue real payslips, configure MAIL_ENABLED=true on the app and worker, MAIL_FROM and SMTP_URL (smtps://) on the worker. Run `npm run mail` to process queued messages. The worker attaches the payslip as an HTML file, laid out like the on-screen preview, refuses example.com, records sent or failed status, and only processes finalized periods. Test against a private mail sandbox before enabling delivery. An interruption between provider acceptance and database commit can produce a duplicate. Check provider logs before retrying.

## Accessibility

Profil saya → Aksesibilitas offers larger text and higher contrast, remembered on that device. Text sizes follow the browser's own setting, a skip link leads to the page content, and on phones secondary buttons show icons while keeping their names for screen readers.

## Verification

Run `npm run build` and then `npm test` with a disposable loopback PostgreSQL migration URL. Tests create and remove an isolated schema and launch a separate production server with mail disabled. No real messages are sent. Keep demo credentials and the local database directory out of Git.

## Upgrading an existing RBAC installation

Back up the database and run `psql "$DATABASE_URL" -1 -v ON_ERROR_STOP=1 -f db/003_employee_accounts.sql` once as migration owner before switching releases. Fresh initializations already apply this migration. Each account requires a unique employee. Existing logins are matched by email. Unmatched logins get inactive ACC- employee records under Administrasi to exclude them from future payroll until verified. Employee payroll eligibility and account access remain separate. Disable the account separately when revoking access. Login email and display name remain independent from payroll contact fields.

## Upgrading from employee-linked accounts

Back up the database, then run `psql "$DATABASE_URL" -1 -v ON_ERROR_STOP=1 -f db/004_roles.sql -f db/runtime.sql` as migration owner before deploying this version. Run once for existing installations with migration 003. Fresh initialization already includes 004. The runtime grant is required before sign-in.

## Upgrading to deletion and automatic periods

Back up the database, then run `psql "$DATABASE_URL" -1 -v ON_ERROR_STOP=1 -f db/005_deletion.sql -f db/runtime.sql` once as migration owner before deploying this version. Fresh initialization already includes 005.

## Upgrading to per-month amounts

Apply 005 first if it is not applied yet. Back up the database, then run `psql "$DATABASE_URL" -1 -v ON_ERROR_STOP=1 -f db/006_monthly.sql -f db/runtime.sql` once as migration owner before deploying this version. Fresh initialization already includes 006. Lembur and jasa layanan amounts saved on employees are moved into the current month. `db/runtime.sql` now covers the table 006 creates, so in the earlier upgrade steps run it only after all migrations are applied.
