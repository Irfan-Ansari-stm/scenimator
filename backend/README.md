# AnimatePro Backend

A production-style Express.js API for AnimatePro, backed by the PostgreSQL
schema delivered earlier (`animatepro_schema.sql`, included here as
`db/001_schema.sql`). Every table in that schema is exercised by at least
one endpoint — see the coverage table below.

This has been built and verified against a real, running PostgreSQL 16
instance (not just written and hoped-for): every route in the end-to-end
test suite (`e2e_test.sh`) was executed against the live API, including
Row-Level Security isolation, quota enforcement, seat limits, MFA, webhook
delivery, and notification creation.

## Architecture

Layered, by responsibility, not by table:

```
src/
  config/        env loading, logger
  db/            pg pool, the RLS-aware transaction helper, generic repo
  middleware/    auth (JWT), org-context + role guard, admin gate,
                 validation (Zod), rate limiting, error handling
  modules/
    auth/            signup, login, refresh, MFA, password reset
    users/           profile
    organizations/   orgs, members, SSO, SCIM, API keys, webhooks
    billing/         plans, subscriptions, invoices
    usage/           quota tracking + race-safe reservation
    assets/          library browsing + uploads
    projects/        projects, versions, templates, deep-copy/duplicate
    scenes/          scenes
    objects/         canvas nodes incl. character rig hierarchy
    animation/       keyframe tracks + keyframes
    effects/         effect configs
    aiAnimate/       AI Animate generation requests
    exportJobs/      export jobs
    comments/        project comments
    notifications/   in-app notifications + preferences
    webhooks/        outbound webhook signing + delivery + retries
    admin/           moderation queue, feature flags, audit log, dashboard
  jobs/          scheduled maintenance (billing rollover, partition
                 pre-creation, session/token cleanup, version pruning)
  routes/        composes all module routers behind /api/v1
  app.js, server.js
```

Each module that needs one has its own `*.service.js` (database logic) with
routes calling into it — the standard "route → service → db" shape. A
handful of very thin resources (scenes, effects, comments) keep the query
inline in the route file rather than adding a same-file service wrapper
purely for ceremony; that is a deliberate simplicity choice, not a missing
layer — every module still goes through the shared `db/context.js`
transaction helper, never raw pool queries.

### How multi-tenancy actually works

The database schema uses PostgreSQL Row-Level Security keyed on two session
variables (`app.current_org_id`, `app.current_user_id`) plus a
`app.is_service_context` escape hatch for operations that are legitimately
cross-tenant (signup, SCIM, the internal Admin API).

`src/db/context.js` is the one place that sets these, inside a transaction,
for every single database operation:

```js
withTransaction({ userId, orgId }, async (client) => { ... });   // normal request
withTransaction({ service: true }, async (client) => { ... });   // signup, admin, SCIM
```

This means tenant isolation is enforced by Postgres itself, not only by
"remembering" to add `WHERE org_id = ...` in every query — confirmed by the
database's own smoke test and by this backend's `e2e_test.sh`, both of
which include a live cross-tenant isolation check.

## Running without Docker

Requirements: Node.js 18+, PostgreSQL 15+ with the schema applied.

```bash
# 1. Apply the schema (once, against a fresh database)
createdb animatepro
psql -d animatepro -f db/001_schema.sql

# 2. Set the runtime role's password (the schema creates the role with no
#    login password by design — see 001_core.sql)
psql -d animatepro -c "ALTER ROLE app_readwrite LOGIN PASSWORD 'change_me';"

# 3. Configure the app
cp .env.example .env
# edit .env: DATABASE_URL, JWT secrets, ENCRYPTION_KEY (openssl rand -base64 32)

# 4. Install and run
npm install
npm start                 # production
npm run dev                # auto-restart on change
```

Health check: `GET http://localhost:4000/health`

## Running with Docker

```bash
cp .env.example .env
# edit .env — at minimum set JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, ENCRYPTION_KEY, APP_DB_PASSWORD
docker compose up --build
```

`docker-compose.yml` runs Postgres 16, applies `db/001_schema.sql` and sets
the runtime role's password automatically on first start (via Postgres's
own `docker-entrypoint-initdb.d` mechanism — this only runs against a brand
new, empty data volume), then starts the API on port 4000.

## Environment variables

See `.env.example` for the full list with comments. Everything has a
sensible development default except the four marked `:?` in
`docker-compose.yml`, which the compose file deliberately refuses to start
without (JWT secrets, encryption key, DB password) — you should never run
this with placeholder secrets outside local development.

## Authentication model

- Short-lived JWT access tokens (`Authorization: Bearer <token>`), 15 min default.
- Long-lived, rotating refresh tokens (raw value returned once, only its
  SHA-256 hash is stored — `POST /auth/refresh` issues a new pair and
  revokes the one just used, so a replayed old refresh token is rejected).
- Optional TOTP MFA (`/auth/mfa/*`), secret encrypted at rest (AES-256-GCM).
- Every org-scoped request also needs an `X-Org-Id` header (or `:orgId` in
  the URL); `requireOrgContext` middleware verifies real membership before
  anything touches the database.
- The internal Admin API (`/admin/*`) is gated separately by
  `app.users.is_platform_admin` or the `X-Admin-Token` bootstrap header
  (useful for local dev/CI; leave `ADMIN_BOOTSTRAP_TOKEN` unset in real
  production and promote real admin users instead).

## Table → endpoint coverage

| Table | Exercised by |
|---|---|
| organizations | `/organizations` (list/create/get/patch/delete) |
| users | `/auth/signup`, `/auth/me`, `/users/me` |
| organization_members | `/organizations/:id/members` |
| user_credentials | `/auth/login`, `/auth/reset-password`, `/auth/mfa/*` |
| mfa_recovery_codes | `/auth/mfa/enroll/verify` |
| sessions | `/auth/login`, `/auth/refresh`, `/auth/logout` |
| verification_tokens | `/auth/forgot-password`, `/auth/reset-password`, `/auth/verify-email` |
| sso_connections | `/organizations/:id/sso` |
| scim_tokens | `/organizations/:id/scim-tokens` |
| api_keys | `/organizations/:id/api-keys` |
| webhooks | `/organizations/:id/webhooks` |
| webhook_deliveries | populated automatically by the webhook dispatcher; read via `/organizations/:id/webhooks/:id/deliveries` |
| plans | `GET /plans` |
| subscriptions | `/organizations/:id/subscription` |
| invoices | `/organizations/:id/invoices` (created on a paid plan change) |
| usage_counters | `/organizations/:id/usage`; written by AI Animate, export, and uploads |
| assets | `/assets`, `/assets/upload`, `/assets/my-uploads` |
| projects | `/projects` (full CRUD + duplicate) |
| template_details | `/projects/:id/publish-template`, `/projects/templates` |
| project_versions | `/projects/:id/versions` |
| scenes | `/projects/:id/scenes` |
| objects | `/scenes/:id/objects`, `/objects/:id`, `/objects/:id/children` |
| ai_generation_requests | `/projects/:id/ai-animate` |
| animation_tracks | `/objects/:id/tracks` |
| keyframes | `/tracks/:id/keyframes` |
| effect_configs | `/objects/:id/effects`, `/scenes/:id/effects` |
| comments | `/projects/:id/comments` |
| export_jobs | `/projects/:id/export` |
| notification_preferences | `/notification-preferences` |
| notifications | `/notifications`; written by export/AI-generation/comment events |
| moderation_flags | `/admin/moderation` |
| feature_flags | `/admin/feature-flags` |
| audit_logs | written by sensitive actions (role changes, org deletion, plan changes, moderation decisions); read via `/admin/audit-logs` |

## Testing

`e2e_test.sh` is a black-box test against a running server (not a mock) —
signup through export, covering every module above plus a live RLS
cross-tenant isolation check:

```bash
npm start &
npm run test:e2e
```

## Notable production-readiness decisions

- **Race-safe quotas**: AI Animate generations, export minutes, and storage
  all use `SELECT ... FOR UPDATE` on the subscription row before checking a
  limit, so concurrent requests can't jointly blow past a plan cap. A
  failure after reservation (e.g. a render error) refunds the reserved unit
  in its own transaction.
- **SSRF-guarded webhooks**: outbound webhook URLs are checked against
  private/loopback/link-local/metadata-endpoint ranges both at registration
  and again at delivery time (defeats DNS-rebinding), and redirects are
  never followed.
- **Signed webhook payloads**: `X-AnimatePro-Signature: sha256=<hmac>`,
  documented in `webhooks.dispatcher.js`, with bounded retries and a
  recorded row (`webhook_deliveries`) per attempt.
- **Idempotent export requests**: an optional `idempotencyKey` makes a
  retried export request return the original job instead of billing/
  rendering twice.
- **`SECURITY DEFINER`, carefully**: the only privilege escalation in the
  system is the audit-log partition-creation function, which the runtime
  role otherwise couldn't run (it has no DDL rights at all). Its
  `search_path` is pinned and `EXECUTE` is revoked from `PUBLIC`.
- **Scheduled maintenance** (`src/jobs/maintenance.js`) uses a Postgres
  advisory lock so it's safe to run from multiple API instances; it rolls
  billing periods forward, pre-creates upcoming audit-log partitions,
  purges spent sessions/tokens, and prunes old project version snapshots.
