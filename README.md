# St Joseph’s Fleet Manager

Browser-only fleet operations, billing and PitStop compliance for one travel business. The admin dashboard starts with revenue, pending bills, recent work and assignments. Document alerts follow those daily tasks. The driver view contains assigned work and personally submitted bills. No installation, service worker or offline storage is required.

[15-second design walkthrough with synthetic records](docs/demo.mp4) · [Deployment and recovery](docs/operations.md) · [Database review](docs/database.md) · [Security](SECURITY.md)

The walkthrough illustrates the design. To exercise the actual React UI, use the demo commands below. The source is a pre-release. Do not point it at production until the integration and operational checks pass.

## Try locally

Use Node 24 and npm. Run from the repository root.

```sh
npm ci
npm run demo
```

Choose Preview as admin or Preview as driver. The demo uses memory-only fixtures. Refresh resets changes. Do not enter real credentials in demo mode. The standalone demo uses the same components and can be generated with `npm run preview:export`. Open dist-demo.html in a browser. Never publish this file to the production host.

Generate the visual comparison with `node design/compare.mjs export`. Open dist-demo.html and choose a theme and viewport.

## Code map

| Path | Responsibility |
| --- | --- |
| web | Responsive React UI, print receipts, CSV, demo fixtures |
| shared.ts | Input schemas, authorization, integer billing and report arithmetic |
| api/server.ts | Hono, sign-in, OAuth and read-only MCP endpoint |
| api/store.ts | Parameterized PostgreSQL, transactions and reminder delivery |
| db | Schema, sample and migration utility |
| infra | Cloudflare Terraform and self-hosted web configuration |
| tests | Policy, DOM, PostgreSQL and browser checks |

React and Vite produce static assets. Cloudflare Workers or the Node adapter serve the same API. SQL is explicit and runs through pg. Firebase verifies pre-enrolled Google admins. Driver passwords use PostgreSQL pgcrypto. Browsers restore sessions on reload using an eight-hour Secure, HttpOnly, SameSite=Strict cookie. Logout revokes the session and clears the cookie.

## Verify

```sh
npm run build
npm test
node db/import.mjs db/example.json
npx playwright-core install chromium webkit
node tests/browser.mjs
node tests/compare-browser.mjs
# Only after the CI postgres, shared.sql and enrollment fixtures in a fresh disposable
# sjt_test database. Use the CI TEST_DATABASE_URL. Requires the production build.
TZ=Asia/Kolkata node --experimental-strip-types tests/workflows.mjs
TZ=Asia/Kolkata node --experimental-strip-types tests/session-browser.mjs
```

CI also initializes an isolated Postgres 17 instance, executes tests/postgres.mjs, runs dependency auditing and validates Terraform. The browser suite uses synthetic data. Test real Google authorization, driver revocation, PDF printing, external MCP clients and reminder delivery separately on staging. Run on physical Safari and Chrome mobile devices before rollout.

## API and assistant

GET /api/config returns the public Google browser client ID. POST /api/login accepts a Google Identity Services credential or driver code and password. GET /api/data returns the caller's scoped snapshot. POST /api/action/{operation} requires a session cookie or bearer token, JSON and a fresh UUID Idempotency-Key for each logical mutation. Reuse the same key on transport retries. See shared.ts for the exact schemas. Logout deletes the current session.

The remote MCP endpoint is /mcp. Configure a pre-registered public OAuth client with a single exact HTTPS redirect URI. Use authorization code with PKCE S256 and fleet.read. The admin signs in with Google and accepts consent. The access token lasts 30 minutes. Dynamic client registration, refresh tokens and write tools are intentionally absent. Clients requiring dynamic registration need additional integration. The server implements a small stateless JSON-RPC subset with initialize, ping, notifications, tools/list and tools/call. No SSE stream is required for these responses.

| Tool | Output |
| --- | --- |
| monthly_trip_summary | Approved amounts in paise for a YYYY-MM month |
| pending_bills | Pending IDs, dates and gross amounts |
| vehicle_rates | Active registrations, rates and batta |
| active_assignments | Reference, date, time and registration |
| document_expiries | Document type, registration and date |

List tools reject outputs above 200 records. The web snapshot rejects more than 5,000 bills to avoid partial totals. Replace snapshots with cursor paging and server-side aggregates before expansion.

## Current boundaries

This release covers shared vehicles, rates, driver credentials, assignment, trip submission, approval, edit, rejection, void, reports, printing, expenses, document dates, snoozes, renewal history and Discord reminders. The old Telegram agent, multi-channel notification preferences, direct PDF attachment sharing, advanced export presets, PDF template parity and full legacy backup UI have not been ported. Browser printing can save a PDF. Web Share sends a text summary when available. [Shared Supabase setup](docs/shared.md) keeps PitStop as the source for linked compliance dates. The first self-hosted configuration still uses Google via Firebase. Keycloak is a future adapter.

### Optional document email

Apply `db/006-email.sql` once after the fleet schema. As database owner, insert one row in `sjt.mail_config(sender,recipient)` with a verified sender address and the administrator's inbox. Set `RESEND_API_KEY` as a Worker secret or private server environment variable using a sending-only key restricted to the sender domain. Keep credentials out of Terraform state and browser builds.

In PitStop, open a vehicle and save its email preferences. Each vehicle starts off. The scheduled handler (or daily `npm start -- --remind` at 08:00 Asia/Kolkata for self-hosting) groups eligible documents into one message. Archived vehicles, paused documents and missed dates are skipped. Receipts suppress repeated advance and expiry notices per document and expiry. Provider acceptance does not confirm inbox delivery.
