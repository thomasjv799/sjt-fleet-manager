# Deployment and recovery

Use isolated PostgreSQL 17 for rehearsal. Production uses PitStop’s existing Supabase database, with a dedicated sjt schema and restricted service role. Follow [Shared Supabase](shared.md) after staging and explicit approval. Apply db/001.sql once as a schema owner with pgcrypto available. Use a dedicated application login without superuser or schema creation rights. Grant it USAGE on sjt and the pgcrypto schema, sequence usage, read/write rights on fleet tables and insert-only audit rights. Deny untrusted schema creation. Force verified TLS for external PostgreSQL. Supply the Supabase pooler URL with the proper database user. Test connection and CPU budgets on Cloudflare before choosing a plan.

Enable Google in Firebase Authentication. Register your HTTPS origin with the Google web client and Firebase. Apply db/003-invites.sql once. A verified Google user can enter Firebase Authentication, but the application only grants access for an existing active admin UID or a matching single-use invitation. As an operator, insert an approved lowercase Google address, display name and exact origin into sjt.admin_invitations. The runtime needs SELECT and DELETE on that table, never INSERT. Invitations expire after seven days. First sign-in consumes the invitation and binds the verified UID. Use only private provisioning channels.

| Environment variable | Value |
| --- | --- |
| DATABASE_URL | Least-privileged PostgreSQL connection string |
| GOOGLE_CLIENT_ID | OAuth browser client ID |
| FIREBASE_KEY | Restricted Firebase web API key |
| ORIGIN | Exact HTTPS origin without a trailing slash |
| MCP_CLIENT | Registered assistant client ID |
| MCP_REDIRECT | Exact HTTPS callback |
| REMINDER_WEBHOOK | Private Discord webhook |

## Cloudflare

Install Wrangler 4. Use a staging Worker name and hostname first. Configure runtime values with Wrangler secrets or the dashboard. Build with npm ci and npm run build. Validate with wrangler deploy --dry-run. Review wrangler.toml before deploying. The scheduled trigger runs at 02:30 UTC. Keep the schedule disabled until recipients and migrated dates have been verified. No workers.dev or preview URL is enabled. Wrangler owns code and assets.

Supply CLOUDFLARE_API_TOKEN to Terraform and set TF_VAR_account_id, TF_VAR_zone_id and TF_VAR_hostname. Set TF_VAR_worker to the deployed Worker name. Use a protected remote state backend for team use. Run terraform -chdir=infra init, validate and plan separately. Inspect the plan and apply after review. Terraform owns the custom domain or self-hosted tunnel and DNS. It does not provision Supabase or Firebase. Use distinct state and a second hostname for a self-hosted rehearsal.

## Self-hosted

Set POSTGRES_PASSWORD in a private .env. Create .env.api with the table above. Use the db service hostname in DATABASE_URL. Start db with docker compose up -d db and provision the restricted database login and admin via docker compose exec db psql -U postgres -d fleet. The SQL initialization mount runs only for fresh volumes. Run docker compose up -d --build. Caddy binds loopback port 8080. For a tunnel, set TF_VAR_self_hosted=true in a separate environment, provision with Terraform, copy the tunnel token privately into TUNNEL_TOKEN and use docker compose --profile tunnel up -d. Set the new origin and authorized domains. Schedule docker compose exec -T api node api/node.ts --remind daily at 02:30 UTC. Disable the old schedule first.

Back up with pg_dump -Fc -n sjt using a protected account to encrypted off-machine storage. Test pg_restore in a fresh database with pgcrypto installed. Clear restored sessions, attempts and OAuth grants before serving traffic. Verify totals, access isolation and reminder recipients. Pin deployment images to reviewed digests and configure alerts for failures, unexpected spending, delivery retries and backup age.

### Worker database binding

For Hyperdrive use the Supabase direct database hostname, port 5432, database postgres and the dedicated runtime login without a project suffix. Disable query caching to avoid stale session and authorization decisions. Require verified TLS to the origin. Use the HYPERDRIVE binding and persist its configuration ID in the deployment configuration. Keep the origin password exclusively in Cloudflare. When bound, all routes and scheduled jobs use the request-scoped connection string. A broken binding fails closed. Self-hosted installations continue using DATABASE_URL.
