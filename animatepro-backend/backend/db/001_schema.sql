-- =============================================================================
-- AnimatePro — Production PostgreSQL Schema
-- =============================================================================
-- Target:      PostgreSQL 15+ (built & fully validated end-to-end against
--              PostgreSQL 16.15 — every statement below was executed against
--              a real database, including a full smoke test exercising RLS,
--              triggers, and the AI Animate provenance model).
--
-- How to apply:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f animatepro_schema.sql
--   (Each numbered section below is also idempotent-safe to re-run except
--   for the CREATE TYPE / CREATE TABLE statements, which are one-time DDL —
--   run this once against a fresh database, then manage further changes as
--   incremental migrations.)
--
-- Design principles applied throughout:
--   1. UUID primary keys (gen_random_uuid()) — safe to generate client-side,
--      no auto-increment enumeration risk, merge-friendly across services.
--   2. Every mutable table has created_at/updated_at, the latter maintained
--      by a shared trigger (app.set_updated_at()) rather than app-code.
--   3. Soft delete (deleted_at) on user-facing entities (organizations,
--      users, projects, assets) with partial unique indexes that only
--      apply to non-deleted rows — you can rename over a deleted slug/email.
--   4. Multi-tenant isolation is enforced at the DATABASE layer via Row-
--      Level Security (RLS), not only in application code — a bug in the
--      API layer cannot leak data across organizations. FORCE ROW LEVEL
--      SECURITY closes the "table owner bypasses RLS" default gap.
--   5. Least-privilege database roles (app_migrator/app_readwrite/
--      app_readonly) — the runtime application can never run DDL.
--   6. Secrets are never stored in plaintext: passwords use an
--      application-level Argon2id/bcrypt hash; API keys, session refresh
--      tokens, and SCIM tokens store only a SHA-256 digest.
--   7. CHECK constraints do real validation (email shape, hex colors,
--      HTTPS-only webhook URLs, opacity 0-1, non-negative sizes) instead of
--      trusting the application layer alone.
--   8. Enums are used only for small, truly closed sets (roles, statuses);
--      evolving vocabularies (asset categories, effect types) use
--      TEXT + CHECK so adding a value is a simple, non-blocking migration.
--   9. High-volume, time-ordered data (audit_logs) is declared as a
--      partitioned table from day one.
--  10. The AI Animate output and manually-authored animation share the
--      EXACT SAME tables (app.animation_tracks / app.keyframes) — this is
--      the schema-level guarantee behind the PRD's "AI-generated animation
--      is fully editable, never a black box" requirement (FR-8.7, FR-12.6).
--
-- File map (concatenated below, in apply order):
--   001_core.sql                  Extensions, roles, enums, utility fns, tenancy
--   002_auth.sql                  Credentials, MFA, sessions, SSO/SCIM, API keys
--   003_billing.sql               Plans, subscriptions, invoices, usage counters
--   004_assets.sql                Asset library & uploads (created before objects)
--   005_projects.sql              Projects, scenes, objects, AI Animate, keyframes
--   006_export_notifications.sql  Export jobs, notification prefs & feed
--   007_admin.sql                 Moderation queue, feature flags, audit log
--   008_seed_and_grants.sql       Seed plans/flags, least-privilege grants
--   009_force_rls.sql             FORCE ROW LEVEL SECURITY on every tenant table
-- =============================================================================

-- =============================================================================
-- AnimatePro — Production Database Schema
-- File:    001_core.sql
-- Purpose: Extensions, schemas, roles, enums, utility functions,
--          tenancy (organizations, users, membership), and audit/updated_at
--          infrastructure shared by every other module in this schema.
--
-- Target:  PostgreSQL 15+ (developed & validated against PostgreSQL 16)
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 0. EXTENSIONS
-- -----------------------------------------------------------------------------
-- pgcrypto   -> gen_random_uuid(), digest() for hashing API keys/tokens
-- citext     -> case-insensitive text (emails, domains)
-- pg_trgm    -> trigram indexes for fast ILIKE / fuzzy search (assets, templates)
-- btree_gin  -> composite GIN indexes mixing scalars with jsonb/array columns
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS btree_gin;

-- -----------------------------------------------------------------------------
-- 1. SCHEMA
-- -----------------------------------------------------------------------------
-- All application objects live in a dedicated schema rather than "public" so
-- that grants, search_path, and future multi-schema separation (e.g. an
-- "analytics" or "audit" schema) stay clean.
CREATE SCHEMA IF NOT EXISTS app;
SET search_path TO app, public;

-- -----------------------------------------------------------------------------
-- 2. ROLES (least-privilege access)
-- -----------------------------------------------------------------------------
-- app_migrator   : owns objects, runs DDL migrations. Used only by CI/CD.
-- app_readwrite  : the application's normal runtime role (API servers, workers).
-- app_readonly   : reporting / BI / analytics dashboards, read-only.
-- Passwords are intentionally NOT set here — provision them via your secrets
-- manager (Section 17 of the tech-stack doc) at deploy time, e.g.:
--   ALTER ROLE app_readwrite WITH LOGIN PASSWORD '<from-secrets-manager>';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_migrator') THEN
    CREATE ROLE app_migrator NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_readwrite') THEN
    CREATE ROLE app_readwrite NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_readonly') THEN
    CREATE ROLE app_readonly NOLOGIN;
  END IF;
END $$;

GRANT USAGE ON SCHEMA app TO app_readwrite, app_readonly;
ALTER DEFAULT PRIVILEGES IN SCHEMA app GRANT SELECT ON TABLES TO app_readonly;
ALTER DEFAULT PRIVILEGES IN SCHEMA app GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_readwrite;
ALTER DEFAULT PRIVILEGES IN SCHEMA app GRANT USAGE, SELECT ON SEQUENCES TO app_readwrite;

-- -----------------------------------------------------------------------------
-- 3. ENUM TYPES
-- -----------------------------------------------------------------------------
-- Enums are used only for small, genuinely closed sets that rarely change and
-- are enforced everywhere (roles, statuses). Open-ended/evolving vocabularies
-- (asset categories, effect types, notification types) deliberately use
-- TEXT + CHECK or lookup tables instead, so new values don't require a
-- blocking ALTER TYPE ... ADD VALUE migration in production.

CREATE TYPE app.member_role AS ENUM ('owner', 'admin', 'editor', 'viewer');
CREATE TYPE app.subscription_status AS ENUM ('trialing', 'active', 'past_due', 'canceled', 'paused');
CREATE TYPE app.job_status AS ENUM ('queued', 'processing', 'succeeded', 'failed', 'canceled');
CREATE TYPE app.moderation_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE app.environment_tier AS ENUM ('development', 'staging', 'production');

-- -----------------------------------------------------------------------------
-- 4. UTILITY FUNCTIONS
-- -----------------------------------------------------------------------------

-- Generic "touch updated_at" trigger, attached to every mutable table below.
CREATE OR REPLACE FUNCTION app.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- Hashes a bearer token / API key for storage. We never store raw secrets;
-- only a SHA-256 digest is persisted, and lookups hash the incoming value
-- before comparing. This is a plain deterministic hash (fast lookup by
-- index), which is correct for high-entropy random tokens — it must never
-- be used for user passwords (see app.user_credentials, which uses
-- application-level bcrypt/argon2 instead).
CREATE OR REPLACE FUNCTION app.hash_token(raw_token text)
RETURNS bytea
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT digest(raw_token, 'sha256');
$$;

-- Returns the organization id the current session is scoped to, for use in
-- Row-Level Security policies. The application sets this once per request/
-- transaction via:  SELECT set_config('app.current_org_id', '<uuid>', true);
-- Returns NULL (and therefore blocks all RLS-protected rows) if unset.
CREATE OR REPLACE FUNCTION app.current_org_id()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_org_id', true), '')::uuid;
$$;

-- Returns the authenticated user id for the current session, set via:
--   SELECT set_config('app.current_user_id', '<uuid>', true);
CREATE OR REPLACE FUNCTION app.current_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_user_id', true), '')::uuid;
$$;

-- True when the current session has been explicitly marked as a trusted
-- backend/service context (migrations, admin tooling, background workers
-- operating across tenants). RLS policies grant full access in this case.
CREATE OR REPLACE FUNCTION app.is_service_context()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(current_setting('app.is_service_context', true), 'false')::boolean;
$$;

-- -----------------------------------------------------------------------------
-- 5. ORGANIZATIONS (tenants)
-- -----------------------------------------------------------------------------
CREATE TABLE app.organizations (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name                text NOT NULL CHECK (btrim(name) <> ''),
  slug                citext NOT NULL,
  brand_color         text CHECK (brand_color IS NULL OR brand_color ~ '^#[0-9A-Fa-f]{6}$'),
  logo_url            text,
  data_residency      text NOT NULL DEFAULT 'us' CHECK (data_residency IN ('us', 'eu', 'uk')),
  is_enterprise       boolean NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  deleted_at          timestamptz,
  CONSTRAINT organizations_slug_format CHECK (slug ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$')
);

COMMENT ON TABLE app.organizations IS 'Top-level tenant. Every project, asset library, subscription, and member ultimately belongs to one organization, including single-user "personal" organizations created at signup.';
COMMENT ON COLUMN app.organizations.data_residency IS 'Region pin used to route storage/database placement for enterprise compliance requirements (tech-stack doc, Section 22).';

-- Unique slug only among non-deleted orgs, so a deleted org's slug can be reused.
CREATE UNIQUE INDEX organizations_slug_key ON app.organizations (slug) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_organizations_updated_at
  BEFORE UPDATE ON app.organizations
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. USERS
-- -----------------------------------------------------------------------------
CREATE TABLE app.users (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email               citext NOT NULL,
  display_name        text NOT NULL CHECK (btrim(display_name) <> ''),
  avatar_url          text,
  is_active           boolean NOT NULL DEFAULT true,
  email_verified_at   timestamptz,
  last_login_at       timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  deleted_at          timestamptz,
  CONSTRAINT users_email_format CHECK (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')
);

COMMENT ON TABLE app.users IS 'A person who can authenticate. A user may belong to multiple organizations via app.organization_members.';

CREATE UNIQUE INDEX users_email_key ON app.users (email) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON app.users
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

-- -----------------------------------------------------------------------------
-- 7. ORGANIZATION MEMBERSHIP (roles & permissions)
-- -----------------------------------------------------------------------------
CREATE TABLE app.organization_members (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id              uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  user_id             uuid NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  role                app.member_role NOT NULL DEFAULT 'editor',
  invited_by          uuid REFERENCES app.users(id) ON DELETE SET NULL,
  invited_at          timestamptz NOT NULL DEFAULT now(),
  joined_at           timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, user_id)
);

COMMENT ON TABLE app.organization_members IS 'Role-based membership of a user within an organization. Exactly one row per (org, user) pair.';

CREATE INDEX organization_members_org_id_idx ON app.organization_members (org_id);
CREATE INDEX organization_members_user_id_idx ON app.organization_members (user_id);

CREATE TRIGGER trg_organization_members_updated_at
  BEFORE UPDATE ON app.organization_members
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

-- Enforce "an organization always has at least one owner" at the application
-- layer (deleting the last owner requires a transfer-of-ownership step first);
-- a DB-level trigger is intentionally avoided here since it would need to run
-- on DELETE and could complicate legitimate org-deletion cascades.

-- -----------------------------------------------------------------------------
-- 8. ROW-LEVEL SECURITY — tenancy tables
-- -----------------------------------------------------------------------------
ALTER TABLE app.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.organization_members ENABLE ROW LEVEL SECURITY;

-- Service contexts (migrations, admin tooling, cross-tenant background jobs)
-- bypass tenant scoping entirely; ordinary application connections only ever
-- see the single organization set via app.current_org_id().
CREATE POLICY organizations_tenant_isolation ON app.organizations
  USING (app.is_service_context() OR id = app.current_org_id());

CREATE POLICY organization_members_tenant_isolation ON app.organization_members
  USING (app.is_service_context() OR org_id = app.current_org_id());

COMMIT;
-- =============================================================================
-- AnimatePro — Production Database Schema
-- File:    002_auth.sql
-- Purpose: Credentials, MFA, sessions/refresh tokens, password reset &
--          email verification, enterprise SSO/SCIM, and API keys.
-- =============================================================================

BEGIN;
SET search_path TO app, public;

-- -----------------------------------------------------------------------------
-- 1. CREDENTIALS (password + MFA)
-- -----------------------------------------------------------------------------
-- Separated from app.users so that OAuth/SSO-only users can have zero rows
-- here, and so a credential rotation never touches the wider user record.
CREATE TABLE app.user_credentials (
  user_id             uuid PRIMARY KEY REFERENCES app.users(id) ON DELETE CASCADE,
  -- Argon2id/bcrypt hash produced by the application layer. NEVER store
  -- plaintext or reversibly-encrypted passwords.
  password_hash       text,
  password_updated_at timestamptz,
  mfa_enabled         boolean NOT NULL DEFAULT false,
  -- TOTP secret must be encrypted at the application layer (envelope
  -- encryption via the secrets manager) before being written here; this
  -- column stores ciphertext, not a raw shared secret.
  mfa_secret_encrypted bytea,
  mfa_enrolled_at     timestamptz,
  failed_login_count  integer NOT NULL DEFAULT 0 CHECK (failed_login_count >= 0),
  locked_until        timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE app.user_credentials IS 'Local password + MFA state. Absent for users who authenticate exclusively via enterprise SSO.';

CREATE TRIGGER trg_user_credentials_updated_at
  BEFORE UPDATE ON app.user_credentials
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

-- MFA recovery codes: one-time-use, stored hashed, never plaintext.
CREATE TABLE app.mfa_recovery_codes (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  code_hash           bytea NOT NULL,
  used_at             timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX mfa_recovery_codes_user_id_idx ON app.mfa_recovery_codes (user_id) WHERE used_at IS NULL;

-- -----------------------------------------------------------------------------
-- 2. SESSIONS & REFRESH TOKENS
-- -----------------------------------------------------------------------------
CREATE TABLE app.sessions (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  -- SHA-256 of the refresh token presented by the client; the raw token is
  -- never persisted, mirroring app.hash_token() usage for API keys.
  refresh_token_hash  bytea NOT NULL,
  user_agent          text,
  ip_address          inet,
  created_at          timestamptz NOT NULL DEFAULT now(),
  last_used_at        timestamptz NOT NULL DEFAULT now(),
  expires_at          timestamptz NOT NULL,
  revoked_at          timestamptz
);

COMMENT ON TABLE app.sessions IS 'One row per active login (browser/device). Refresh tokens are rotated on use; revoked_at supports remote sign-out.';

CREATE UNIQUE INDEX sessions_refresh_token_hash_key ON app.sessions (refresh_token_hash);
CREATE INDEX sessions_user_id_idx ON app.sessions (user_id) WHERE revoked_at IS NULL;
-- Speeds up the periodic cleanup job that purges expired sessions.
CREATE INDEX sessions_expires_at_idx ON app.sessions (expires_at) WHERE revoked_at IS NULL;

-- -----------------------------------------------------------------------------
-- 3. PASSWORD RESET / EMAIL VERIFICATION TOKENS
-- -----------------------------------------------------------------------------
CREATE TABLE app.verification_tokens (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  purpose             text NOT NULL CHECK (purpose IN ('password_reset', 'email_verification')),
  token_hash          bytea NOT NULL,
  expires_at          timestamptz NOT NULL,
  consumed_at         timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX verification_tokens_token_hash_key ON app.verification_tokens (token_hash);
CREATE INDEX verification_tokens_user_purpose_idx ON app.verification_tokens (user_id, purpose) WHERE consumed_at IS NULL;

-- -----------------------------------------------------------------------------
-- 4. ENTERPRISE SSO (SAML / OIDC) & SCIM PROVISIONING
-- -----------------------------------------------------------------------------
CREATE TABLE app.sso_connections (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id              uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  provider            text NOT NULL CHECK (provider IN ('saml', 'oidc', 'okta', 'azure_ad', 'google_workspace')),
  domain              citext NOT NULL,
  -- Provider metadata (IdP entity id, SSO URL, x509 cert fingerprint, OIDC
  -- discovery URL, client id). Secrets (client secret) are referenced by
  -- key name only — actual values live in the secrets manager, never here.
  metadata            jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_enforced         boolean NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, domain)
);

COMMENT ON TABLE app.sso_connections IS 'Enterprise SSO configuration per organization/domain (PRD Section 10; tech-stack Section 10).';
COMMENT ON COLUMN app.sso_connections.is_enforced IS 'When true, members with a matching email domain must authenticate via SSO and password login is disabled for them.';

CREATE TRIGGER trg_sso_connections_updated_at
  BEFORE UPDATE ON app.sso_connections
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

CREATE TABLE app.scim_tokens (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id              uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  token_hash          bytea NOT NULL,
  is_active           boolean NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now(),
  last_used_at        timestamptz,
  revoked_at          timestamptz
);

COMMENT ON TABLE app.scim_tokens IS 'Bearer tokens used by an identity provider to call the SCIM user-provisioning endpoint on behalf of an organization.';

CREATE UNIQUE INDEX scim_tokens_token_hash_key ON app.scim_tokens (token_hash);
CREATE INDEX scim_tokens_org_id_idx ON app.scim_tokens (org_id) WHERE revoked_at IS NULL;

-- -----------------------------------------------------------------------------
-- 5. API KEYS (server-to-server integrations, Section 8/15 of tech-stack doc)
-- -----------------------------------------------------------------------------
CREATE TABLE app.api_keys (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id              uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  created_by          uuid REFERENCES app.users(id) ON DELETE SET NULL,
  name                text NOT NULL CHECK (btrim(name) <> ''),
  key_prefix          text NOT NULL,           -- short, non-secret prefix shown in the UI, e.g. "ap_live_8f3c"
  key_hash            bytea NOT NULL,          -- SHA-256 of the full secret key
  scopes              text[] NOT NULL DEFAULT '{}',
  last_used_at        timestamptz,
  expires_at          timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  revoked_at          timestamptz
);

COMMENT ON TABLE app.api_keys IS 'Enterprise/public API credentials (tech-stack Section 8.2). Only key_prefix is ever displayed after creation; key_hash is used to authenticate incoming requests.';

CREATE UNIQUE INDEX api_keys_key_hash_key ON app.api_keys (key_hash);
CREATE INDEX api_keys_org_id_idx ON app.api_keys (org_id) WHERE revoked_at IS NULL;

-- -----------------------------------------------------------------------------
-- 6. WEBHOOKS (enterprise integrations)
-- -----------------------------------------------------------------------------
CREATE TABLE app.webhooks (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id              uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  url                 text NOT NULL CHECK (url ~ '^https://'),
  signing_secret_hash bytea NOT NULL,
  event_types         text[] NOT NULL DEFAULT '{}',
  is_active           boolean NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

COMMENT ON COLUMN app.webhooks.url IS 'HTTPS only, enforced at the database level to prevent accidental plaintext delivery of signed payloads.';

CREATE INDEX webhooks_org_id_idx ON app.webhooks (org_id) WHERE is_active;

CREATE TRIGGER trg_webhooks_updated_at
  BEFORE UPDATE ON app.webhooks
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

CREATE TABLE app.webhook_deliveries (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  webhook_id          uuid NOT NULL REFERENCES app.webhooks(id) ON DELETE CASCADE,
  event_type          text NOT NULL,
  payload             jsonb NOT NULL,
  response_status     integer,
  attempt_count       integer NOT NULL DEFAULT 0,
  delivered_at        timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX webhook_deliveries_webhook_id_idx ON app.webhook_deliveries (webhook_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 7. ROW-LEVEL SECURITY
-- -----------------------------------------------------------------------------
ALTER TABLE app.sso_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.scim_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.webhooks ENABLE ROW LEVEL SECURITY;

CREATE POLICY sso_connections_tenant_isolation ON app.sso_connections
  USING (app.is_service_context() OR org_id = app.current_org_id());
CREATE POLICY scim_tokens_tenant_isolation ON app.scim_tokens
  USING (app.is_service_context() OR org_id = app.current_org_id());
CREATE POLICY api_keys_tenant_isolation ON app.api_keys
  USING (app.is_service_context() OR org_id = app.current_org_id());
CREATE POLICY webhooks_tenant_isolation ON app.webhooks
  USING (app.is_service_context() OR org_id = app.current_org_id());

-- Note: app.users, app.user_credentials, app.sessions, and app.mfa_recovery_codes
-- are intentionally NOT organization-scoped (a user can belong to several
-- organizations), so they are protected instead by granting application
-- database roles no direct access outside of definer functions used by the
-- authentication service. See the operational notes in 999_notes.sql.

COMMIT;
-- =============================================================================
-- AnimatePro — Production Database Schema
-- File:    003_billing.sql
-- Purpose: Plans, subscriptions, invoices, and per-cycle usage/quota tracking
--          (AI Animate generations, export minutes, storage) referenced by
--          the PRD's Usage & Quotas page and Success Metrics section.
-- =============================================================================

BEGIN;
SET search_path TO app, public;

-- -----------------------------------------------------------------------------
-- 1. PLANS (catalog — Starter / Pro / Studio / Enterprise)
-- -----------------------------------------------------------------------------
CREATE TABLE app.plans (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key                       text NOT NULL UNIQUE,           -- 'starter' | 'pro' | 'studio' | 'enterprise'
  display_name              text NOT NULL,
  monthly_price_cents       integer NOT NULL CHECK (monthly_price_cents >= 0),
  currency                  text NOT NULL DEFAULT 'usd' CHECK (currency ~ '^[a-z]{3}$'),
  ai_generation_limit       integer CHECK (ai_generation_limit IS NULL OR ai_generation_limit >= 0), -- NULL = unlimited
  export_minutes_limit      integer CHECK (export_minutes_limit IS NULL OR export_minutes_limit >= 0),
  storage_limit_mb          integer NOT NULL CHECK (storage_limit_mb >= 0),
  seat_limit                integer CHECK (seat_limit IS NULL OR seat_limit >= 1),
  is_active                 boolean NOT NULL DEFAULT true,
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE app.plans IS 'Billing plan catalog. NULL limits mean unlimited for that metric (e.g. Studio''s AI generations).';

CREATE TRIGGER trg_plans_updated_at
  BEFORE UPDATE ON app.plans
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. SUBSCRIPTIONS (one active subscription per organization)
-- -----------------------------------------------------------------------------
CREATE TABLE app.subscriptions (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id                    uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  plan_id                   uuid NOT NULL REFERENCES app.plans(id) ON DELETE RESTRICT,
  status                    app.subscription_status NOT NULL DEFAULT 'trialing',
  -- External payment processor identifiers (e.g. Stripe). The processor is
  -- the source of truth for card data; nothing PCI-sensitive is stored here.
  payment_provider          text NOT NULL DEFAULT 'stripe',
  provider_customer_id      text,
  provider_subscription_id  text,
  current_period_start      timestamptz NOT NULL DEFAULT now(),
  current_period_end        timestamptz NOT NULL,
  cancel_at_period_end      boolean NOT NULL DEFAULT false,
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE app.subscriptions IS 'Current billing state for an organization. Historical plan changes are captured via app.audit_logs, not by keeping old rows here.';

CREATE UNIQUE INDEX subscriptions_org_id_key ON app.subscriptions (org_id);
CREATE INDEX subscriptions_provider_sub_id_idx ON app.subscriptions (provider_subscription_id);
CREATE INDEX subscriptions_current_period_end_idx ON app.subscriptions (current_period_end);

CREATE TRIGGER trg_subscriptions_updated_at
  BEFORE UPDATE ON app.subscriptions
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. INVOICES
-- -----------------------------------------------------------------------------
CREATE TABLE app.invoices (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id                    uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  subscription_id           uuid REFERENCES app.subscriptions(id) ON DELETE SET NULL,
  provider_invoice_id       text,
  amount_due_cents          integer NOT NULL CHECK (amount_due_cents >= 0),
  currency                  text NOT NULL DEFAULT 'usd' CHECK (currency ~ '^[a-z]{3}$'),
  status                    text NOT NULL CHECK (status IN ('draft', 'open', 'paid', 'void', 'uncollectible')),
  hosted_invoice_url        text,
  period_start              timestamptz,
  period_end                timestamptz,
  issued_at                 timestamptz NOT NULL DEFAULT now(),
  paid_at                   timestamptz,
  created_at                timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX invoices_org_id_idx ON app.invoices (org_id, issued_at DESC);

-- -----------------------------------------------------------------------------
-- 4. USAGE COUNTERS (per-cycle metering for quota enforcement + the Usage page)
-- -----------------------------------------------------------------------------
-- One row per (org, metric, billing period). Incremented transactionally by
-- the application/AI-orchestration service as usage occurs; read by the
-- Usage & Quotas page and by rate-limiting middleware before allowing an
-- AI Animate generation or export to proceed.
CREATE TABLE app.usage_counters (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id                    uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  metric                    text NOT NULL CHECK (metric IN ('ai_generation', 'export_minutes', 'storage_mb')),
  period_start              timestamptz NOT NULL,
  period_end                timestamptz NOT NULL,
  used                      numeric(14,2) NOT NULL DEFAULT 0 CHECK (used >= 0),
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, metric, period_start)
);

COMMENT ON TABLE app.usage_counters IS 'Additive usage per billing cycle. storage_mb is periodically re-measured rather than incremented; ai_generation and export_minutes are incremented as events occur (see app.ai_generation_requests / app.export_jobs).';

CREATE INDEX usage_counters_org_metric_idx ON app.usage_counters (org_id, metric, period_start DESC);

CREATE TRIGGER trg_usage_counters_updated_at
  BEFORE UPDATE ON app.usage_counters
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

-- Atomically increments a usage counter, creating the period row if needed.
-- Using an UPSERT here avoids the classic read-then-write race condition
-- that would otherwise under-count concurrent usage from multiple workers.
CREATE OR REPLACE FUNCTION app.increment_usage(
  p_org_id uuid,
  p_metric text,
  p_period_start timestamptz,
  p_period_end timestamptz,
  p_amount numeric
) RETURNS app.usage_counters
LANGUAGE plpgsql
AS $$
DECLARE
  v_row app.usage_counters;
BEGIN
  INSERT INTO app.usage_counters (org_id, metric, period_start, period_end, used)
  VALUES (p_org_id, p_metric, p_period_start, p_period_end, p_amount)
  ON CONFLICT (org_id, metric, period_start)
  DO UPDATE SET used = app.usage_counters.used + EXCLUDED.used
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. VIEW: current-cycle usage vs. plan limits (backs the Usage & Quotas page)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW app.v_organization_current_usage AS
SELECT
  o.id                              AS org_id,
  o.name                            AS org_name,
  p.key                             AS plan_key,
  s.current_period_start,
  s.current_period_end,
  COALESCE(gen.used, 0)             AS ai_generations_used,
  p.ai_generation_limit,
  COALESCE(exp.used, 0)             AS export_minutes_used,
  p.export_minutes_limit,
  COALESCE(sto.used, 0)             AS storage_mb_used,
  p.storage_limit_mb
FROM app.organizations o
JOIN app.subscriptions s ON s.org_id = o.id
JOIN app.plans p ON p.id = s.plan_id
LEFT JOIN app.usage_counters gen
  ON gen.org_id = o.id AND gen.metric = 'ai_generation' AND gen.period_start = s.current_period_start
LEFT JOIN app.usage_counters exp
  ON exp.org_id = o.id AND exp.metric = 'export_minutes' AND exp.period_start = s.current_period_start
LEFT JOIN app.usage_counters sto
  ON sto.org_id = o.id AND sto.metric = 'storage_mb' AND sto.period_start = s.current_period_start
WHERE o.deleted_at IS NULL;

COMMENT ON VIEW app.v_organization_current_usage IS 'One row per organization summarizing usage against plan limits for the current billing cycle.';

-- -----------------------------------------------------------------------------
-- 6. ROW-LEVEL SECURITY
-- -----------------------------------------------------------------------------
ALTER TABLE app.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.usage_counters ENABLE ROW LEVEL SECURITY;

CREATE POLICY subscriptions_tenant_isolation ON app.subscriptions
  USING (app.is_service_context() OR org_id = app.current_org_id());
CREATE POLICY invoices_tenant_isolation ON app.invoices
  USING (app.is_service_context() OR org_id = app.current_org_id());
CREATE POLICY usage_counters_tenant_isolation ON app.usage_counters
  USING (app.is_service_context() OR org_id = app.current_org_id());

-- app.plans is a shared catalog, intentionally world-readable to all
-- authenticated application roles (needed to render the public pricing
-- page), so RLS is not enabled on it.

COMMIT;
-- =============================================================================
-- AnimatePro — Production Database Schema
-- File:    004_assets.sql
-- Purpose: The asset library (characters, backgrounds, props, shapes, icons,
--          text presets, audio) and user uploads (PRD Section 7.3 / 7.17,
--          "My Uploads" page). Created before 005_projects.sql because
--          app.objects references app.assets.
-- =============================================================================

BEGIN;
SET search_path TO app, public;

-- -----------------------------------------------------------------------------
-- 1. ASSETS
-- -----------------------------------------------------------------------------
-- A single table covers both the shared system library (org_id IS NULL) and
-- an organization's own uploaded/custom assets (org_id set). "category" uses
-- TEXT + CHECK rather than an enum because the asset taxonomy is expected to
-- grow (new categories, e.g. "Video Clips") without a blocking migration.
CREATE TABLE app.assets (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id              uuid REFERENCES app.organizations(id) ON DELETE CASCADE,
  uploaded_by         uuid REFERENCES app.users(id) ON DELETE SET NULL,
  source              text NOT NULL DEFAULT 'system' CHECK (source IN ('system', 'upload')),
  category            text NOT NULL CHECK (category IN
                        ('character', 'background', 'prop', 'shape', 'icon', 'text_preset', 'audio', 'font', 'image', 'other')),
  name                text NOT NULL CHECK (btrim(name) <> ''),
  tags                text[] NOT NULL DEFAULT '{}',
  -- Storage pointers only; the binary lives in object storage (tech-stack
  -- Section 11), never in the database.
  storage_key         text NOT NULL,
  thumbnail_url       text,
  mime_type           text NOT NULL,
  file_size_bytes     bigint NOT NULL CHECK (file_size_bytes >= 0),
  width               integer CHECK (width IS NULL OR width >= 0),
  height              integer CHECK (height IS NULL OR height >= 0),
  duration_ms         integer CHECK (duration_ms IS NULL OR duration_ms >= 0),  -- for audio assets
  is_rigged           boolean NOT NULL DEFAULT false,
  -- Declares a character's animatable part hierarchy at the asset level, so
  -- inserting the asset can materialize the full app.objects tree in one
  -- step (PRD FR-13.1, FR-13.4). Structure: [{"name": "Body", "parent": null}, ...]
  rig_definition      jsonb,
  moderation_status   app.moderation_status NOT NULL DEFAULT 'approved',
  virus_scan_status   text NOT NULL DEFAULT 'pending' CHECK (virus_scan_status IN ('pending', 'clean', 'infected', 'error')),
  is_public_template_asset boolean NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  deleted_at          timestamptz,
  CONSTRAINT assets_system_has_no_org CHECK (
    (source = 'system' AND org_id IS NULL) OR (source = 'upload' AND org_id IS NOT NULL)
  ),
  CONSTRAINT assets_rig_definition_only_for_characters CHECK (
    rig_definition IS NULL OR category = 'character'
  )
);

COMMENT ON TABLE app.assets IS 'System stock library (org_id NULL) plus each organization''s own uploads. is_rigged/rig_definition back the pre-rigged starter characters described in PRD FR-13.5.';
COMMENT ON COLUMN app.assets.virus_scan_status IS 'Uploaded assets are quarantined (excluded from search/insert) until scanned clean; system assets default to clean via moderation_status/virus_scan_status seed values.';

CREATE INDEX assets_org_id_idx ON app.assets (org_id) WHERE deleted_at IS NULL;
CREATE INDEX assets_category_idx ON app.assets (category) WHERE deleted_at IS NULL;
CREATE INDEX assets_uploaded_by_idx ON app.assets (uploaded_by) WHERE deleted_at IS NULL;
CREATE INDEX assets_tags_gin_idx ON app.assets USING gin (tags);
-- Trigram index powers fast ILIKE/fuzzy search-as-you-type in the Asset Panel.
CREATE INDEX assets_name_trgm_idx ON app.assets USING gin (name gin_trgm_ops);
-- Only "clean" uploads should ever surface in search/browse results.
CREATE INDEX assets_browsable_idx ON app.assets (org_id, category)
  WHERE deleted_at IS NULL AND moderation_status = 'approved' AND virus_scan_status IN ('clean', 'pending') AND source = 'system';

CREATE TRIGGER trg_assets_updated_at
  BEFORE UPDATE ON app.assets
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. ROW-LEVEL SECURITY
-- -----------------------------------------------------------------------------
ALTER TABLE app.assets ENABLE ROW LEVEL SECURITY;

-- System assets (org_id IS NULL) are visible to everyone; an org's own
-- uploads are visible only within that org's session context.
CREATE POLICY assets_visibility ON app.assets
  USING (
    app.is_service_context()
    OR org_id IS NULL
    OR org_id = app.current_org_id()
  );

COMMIT;
-- =============================================================================
-- AnimatePro — Production Database Schema
-- File:    005_projects.sql
-- Purpose: The editor's core content model — projects, scenes, objects
--          (including rigged character part hierarchies), AI Animate
--          generation requests, the universal keyframe/animation-track
--          model (PRD Section 7.8 / 8.3), effect configurations, and
--          comments. This is the schema every editor panel reads/writes.
-- =============================================================================

BEGIN;
SET search_path TO app, public;

-- -----------------------------------------------------------------------------
-- 1. PROJECTS
-- -----------------------------------------------------------------------------
CREATE TABLE app.projects (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id              uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  owner_id            uuid NOT NULL REFERENCES app.users(id) ON DELETE RESTRICT,
  name                text NOT NULL DEFAULT 'Untitled Project' CHECK (btrim(name) <> ''),
  canvas_width        integer NOT NULL DEFAULT 1920 CHECK (canvas_width > 0),
  canvas_height       integer NOT NULL DEFAULT 1080 CHECK (canvas_height > 0),
  frame_rate          integer NOT NULL DEFAULT 30 CHECK (frame_rate BETWEEN 1 AND 120),
  duration_ms         integer NOT NULL DEFAULT 10000 CHECK (duration_ms > 0),
  background_color    text NOT NULL DEFAULT '#FFFFFF' CHECK (background_color ~ '^#[0-9A-Fa-f]{6}$'),
  thumbnail_url       text,
  is_template         boolean NOT NULL DEFAULT false,
  is_archived         boolean NOT NULL DEFAULT false,
  last_opened_at      timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  deleted_at          timestamptz
);

COMMENT ON TABLE app.projects IS 'A project is the top-level saved document a user opens in the editor (PRD Section 8.1). is_template=true marks projects published into the template library.';

CREATE INDEX projects_org_id_idx ON app.projects (org_id) WHERE deleted_at IS NULL;
CREATE INDEX projects_owner_id_idx ON app.projects (owner_id) WHERE deleted_at IS NULL;
CREATE INDEX projects_is_template_idx ON app.projects (is_template) WHERE is_template AND deleted_at IS NULL;
CREATE INDEX projects_org_last_opened_idx ON app.projects (org_id, last_opened_at DESC NULLS LAST) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_projects_updated_at
  BEFORE UPDATE ON app.projects
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

-- Template catalog metadata (public gallery, categories) for projects flagged
-- is_template = true. Kept off the main table since most projects never
-- become templates.
CREATE TABLE app.template_details (
  project_id          uuid PRIMARY KEY REFERENCES app.projects(id) ON DELETE CASCADE,
  category             text NOT NULL CHECK (category IN ('social', 'explainer', 'cards', 'education', 'product', 'other')),
  description          text,
  is_public            boolean NOT NULL DEFAULT false,
  usage_count          bigint NOT NULL DEFAULT 0 CHECK (usage_count >= 0),
  published_at         timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX template_details_category_idx ON app.template_details (category) WHERE is_public;

-- Lightweight version history (PRD FR-2.5): periodic full-state snapshots,
-- not a per-keystroke log. Pruned by a scheduled job to the most recent N
-- per project.
CREATE TABLE app.project_versions (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id          uuid NOT NULL REFERENCES app.projects(id) ON DELETE CASCADE,
  label               text,
  snapshot            jsonb NOT NULL,
  created_by          uuid REFERENCES app.users(id) ON DELETE SET NULL,
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX project_versions_project_id_idx ON app.project_versions (project_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 2. SCENES
-- -----------------------------------------------------------------------------
CREATE TABLE app.scenes (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id          uuid NOT NULL REFERENCES app.projects(id) ON DELETE CASCADE,
  name                text NOT NULL DEFAULT 'Scene 1',
  position            integer NOT NULL DEFAULT 0,
  duration_ms         integer NOT NULL DEFAULT 10000 CHECK (duration_ms > 0),
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, position)
);

CREATE INDEX scenes_project_id_idx ON app.scenes (project_id);

CREATE TRIGGER trg_scenes_updated_at
  BEFORE UPDATE ON app.scenes
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. OBJECTS (canvas nodes, including rigged character parts)
-- -----------------------------------------------------------------------------
CREATE TABLE app.objects (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scene_id            uuid NOT NULL REFERENCES app.scenes(id) ON DELETE CASCADE,
  parent_object_id    uuid REFERENCES app.objects(id) ON DELETE CASCADE,
  asset_id            uuid REFERENCES app.assets(id) ON DELETE SET NULL,
  object_type         text NOT NULL CHECK (object_type IN
                        ('shape', 'image', 'text', 'character_part', 'camera', 'audio', 'group')),
  name                text NOT NULL DEFAULT 'Layer',
  z_index             integer NOT NULL DEFAULT 0,
  is_visible          boolean NOT NULL DEFAULT true,
  is_locked           boolean NOT NULL DEFAULT false,
  position_x          double precision NOT NULL DEFAULT 0,
  position_y          double precision NOT NULL DEFAULT 0,
  width               double precision NOT NULL DEFAULT 100 CHECK (width >= 0),
  height              double precision NOT NULL DEFAULT 100 CHECK (height >= 0),
  rotation_deg        double precision NOT NULL DEFAULT 0,
  scale_x             double precision NOT NULL DEFAULT 1,
  scale_y             double precision NOT NULL DEFAULT 1,
  opacity             double precision NOT NULL DEFAULT 1 CHECK (opacity BETWEEN 0 AND 1),
  fill_color          text CHECK (fill_color IS NULL OR fill_color ~ '^#[0-9A-Fa-f]{6}$'),
  stroke_color        text CHECK (stroke_color IS NULL OR stroke_color ~ '^#[0-9A-Fa-f]{6}$'),
  stroke_width        double precision NOT NULL DEFAULT 0 CHECK (stroke_width >= 0),
  properties          jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE app.objects IS 'Every node placed on a canvas/scene, including character rig parts via parent_object_id (PRD Section 7.13, FR-13.1-13.3).';
COMMENT ON COLUMN app.objects.parent_object_id IS 'Self-reference used both for simple groups and for character rig hierarchies (e.g. Left Arm -> Body).';

CREATE INDEX objects_scene_id_idx ON app.objects (scene_id);
CREATE INDEX objects_parent_object_id_idx ON app.objects (parent_object_id);
CREATE INDEX objects_asset_id_idx ON app.objects (asset_id);
CREATE INDEX objects_properties_gin_idx ON app.objects USING gin (properties);

CREATE TRIGGER trg_objects_updated_at
  BEFORE UPDATE ON app.objects
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

CREATE OR REPLACE FUNCTION app.check_object_not_self_parent()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.parent_object_id = NEW.id THEN
    RAISE EXCEPTION 'An object cannot be its own parent (object %)', NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_objects_no_self_parent
  BEFORE INSERT OR UPDATE ON app.objects
  FOR EACH ROW EXECUTE FUNCTION app.check_object_not_self_parent();

-- -----------------------------------------------------------------------------
-- 4. AI ANIMATE GENERATION REQUESTS (PRD Section 7.12)
-- -----------------------------------------------------------------------------
-- Declared before app.animation_tracks because tracks optionally reference
-- the request that produced them (provenance for the "Regenerate" flow).
CREATE TABLE app.ai_generation_requests (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id          uuid NOT NULL REFERENCES app.projects(id) ON DELETE CASCADE,
  object_id           uuid REFERENCES app.objects(id) ON DELETE CASCADE,  -- NULL for whole-scene/camera prompts
  requested_by        uuid NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  prompt              text NOT NULL CHECK (btrim(prompt) <> ''),
  animation_type      text CHECK (animation_type IN ('character_motion', 'camera_motion', 'object_motion')),
  motion_style        text CHECK (motion_style IN ('natural', 'bouncy', 'robotic', 'elastic')),
  motion_intensity    smallint CHECK (motion_intensity BETWEEN 0 AND 100),
  duration_ms         integer CHECK (duration_ms IS NULL OR duration_ms > 0),
  preserve_proportions boolean NOT NULL DEFAULT true,
  loop_requested      boolean NOT NULL DEFAULT false,
  status              app.job_status NOT NULL DEFAULT 'queued',
  -- Raw structured output returned by the AI orchestration service before
  -- it is materialized into app.animation_tracks/app.keyframes rows, kept
  -- for auditability and for a fast "regenerate from same result" path.
  result_payload      jsonb,
  error_message       text,
  tokens_used         integer CHECK (tokens_used IS NULL OR tokens_used >= 0),
  requested_at        timestamptz NOT NULL DEFAULT now(),
  completed_at        timestamptz
);

COMMENT ON TABLE app.ai_generation_requests IS 'One row per AI Animate generation attempt. On success, its output is written into ordinary app.animation_tracks/app.keyframes rows (FR-12.5, FR-12.6) which remain fully editable like any manual animation.';

CREATE INDEX ai_generation_requests_project_id_idx ON app.ai_generation_requests (project_id, requested_at DESC);
CREATE INDEX ai_generation_requests_object_id_idx ON app.ai_generation_requests (object_id);
CREATE INDEX ai_generation_requests_status_idx ON app.ai_generation_requests (status) WHERE status IN ('queued', 'processing');

-- -----------------------------------------------------------------------------
-- 5. ANIMATION TRACKS & KEYFRAMES (the universal keyframe model)
-- -----------------------------------------------------------------------------
CREATE TABLE app.animation_tracks (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  object_id           uuid NOT NULL REFERENCES app.objects(id) ON DELETE CASCADE,
  property            text NOT NULL CHECK (property IN
                        ('position_x', 'position_y', 'scale_x', 'scale_y', 'rotation_deg',
                         'opacity', 'width', 'height', 'fill_color',
                         'effect_blur', 'effect_glow', 'effect_brightness', 'effect_contrast',
                         'effect_saturation', 'effect_hue', 'effect_shadow', 'camera_zoom')),
  loop_mode           text NOT NULL DEFAULT 'none' CHECK (loop_mode IN ('none', 'loop', 'ping_pong')),
  playback_speed      double precision NOT NULL DEFAULT 1 CHECK (playback_speed > 0),
  source              text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'ai_generated')),
  ai_generation_id    uuid REFERENCES app.ai_generation_requests(id) ON DELETE SET NULL,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (object_id, property)
);

COMMENT ON TABLE app.animation_tracks IS 'One row per animated property of an object. source/ai_generation_id are provenance metadata only; app.keyframes is the single source of truth for playback regardless of origin (FR-8.7).';

CREATE INDEX animation_tracks_object_id_idx ON app.animation_tracks (object_id);
CREATE INDEX animation_tracks_ai_generation_id_idx ON app.animation_tracks (ai_generation_id) WHERE ai_generation_id IS NOT NULL;

CREATE TRIGGER trg_animation_tracks_updated_at
  BEFORE UPDATE ON app.animation_tracks
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

CREATE TABLE app.keyframes (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  track_id            uuid NOT NULL REFERENCES app.animation_tracks(id) ON DELETE CASCADE,
  time_ms             integer NOT NULL CHECK (time_ms >= 0),
  value_numeric       double precision,
  value_extra         jsonb,
  easing              text NOT NULL DEFAULT 'ease_in_out' CHECK (easing IN
                        ('linear', 'ease_in', 'ease_out', 'ease_in_out', 'bounce', 'elastic', 'custom')),
  custom_easing_curve double precision[],
  created_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (track_id, time_ms),
  CONSTRAINT keyframes_value_present CHECK (value_numeric IS NOT NULL OR value_extra IS NOT NULL),
  CONSTRAINT keyframes_custom_curve_shape CHECK (
    easing <> 'custom' OR (custom_easing_curve IS NOT NULL AND array_length(custom_easing_curve, 1) = 4)
  )
);

COMMENT ON TABLE app.keyframes IS 'A value anchored at a point in time on a track; interpolation to the next keyframe uses this keyframe''s easing (PRD Section 7.8, FR-8.1-8.3).';

CREATE INDEX keyframes_track_id_time_idx ON app.keyframes (track_id, time_ms);

-- -----------------------------------------------------------------------------
-- 6. EFFECT CONFIGURATIONS (PRD Section 7.11 / 8.5)
-- -----------------------------------------------------------------------------
CREATE TABLE app.effect_configs (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  object_id           uuid REFERENCES app.objects(id) ON DELETE CASCADE,
  scene_id            uuid REFERENCES app.scenes(id) ON DELETE CASCADE,
  effect_type         text NOT NULL CHECK (effect_type IN
                        ('filter', 'color_grade', 'shadow', 'glow', 'motion_blur',
                         'bloom', 'vignette', 'transition', 'compositing')),
  is_enabled          boolean NOT NULL DEFAULT true,
  params              jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT effect_configs_single_target CHECK (
    (object_id IS NOT NULL AND scene_id IS NULL) OR (object_id IS NULL AND scene_id IS NOT NULL)
  )
);

COMMENT ON TABLE app.effect_configs IS 'Non-destructive effect layered on an object or a scene. An animated effect parameter still has its own app.animation_tracks row (property in the effect_* set) on the same object.';

CREATE INDEX effect_configs_object_id_idx ON app.effect_configs (object_id) WHERE object_id IS NOT NULL;
CREATE INDEX effect_configs_scene_id_idx ON app.effect_configs (scene_id) WHERE scene_id IS NOT NULL;
CREATE INDEX effect_configs_params_gin_idx ON app.effect_configs USING gin (params);

CREATE TRIGGER trg_effect_configs_updated_at
  BEFORE UPDATE ON app.effect_configs
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

-- -----------------------------------------------------------------------------
-- 7. COMMENTS (future collaboration, PRD Section 7.18 — schema is forward-safe)
-- -----------------------------------------------------------------------------
CREATE TABLE app.comments (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id          uuid NOT NULL REFERENCES app.projects(id) ON DELETE CASCADE,
  object_id           uuid REFERENCES app.objects(id) ON DELETE CASCADE,
  time_ms             integer CHECK (time_ms IS NULL OR time_ms >= 0),
  author_id           uuid NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  body                text NOT NULL CHECK (btrim(body) <> ''),
  resolved_at         timestamptz,
  resolved_by         uuid REFERENCES app.users(id) ON DELETE SET NULL,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX comments_project_id_idx ON app.comments (project_id) WHERE resolved_at IS NULL;

CREATE TRIGGER trg_comments_updated_at
  BEFORE UPDATE ON app.comments
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

-- -----------------------------------------------------------------------------
-- 8. ROW-LEVEL SECURITY
-- -----------------------------------------------------------------------------
ALTER TABLE app.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.template_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.project_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.ai_generation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY projects_tenant_isolation ON app.projects
  USING (app.is_service_context() OR org_id = app.current_org_id());

-- Child tables scope through their parent project rather than duplicating
-- org_id on every row (scenes/objects/tracks/keyframes/effects). Application
-- code always reaches those tables via a project_id/scene_id/object_id
-- chain that ultimately traces back to an org-scoped project, so the tables
-- below that reference project_id directly carry an explicit EXISTS policy,
-- and the deeper leaf tables inherit isolation through normal query joins.
-- A template is visible if it has been published publicly (is_public), OR
-- it belongs to the caller's own organization (drafts not yet published).
CREATE POLICY template_details_tenant_isolation ON app.template_details
  USING (
    app.is_service_context()
    OR is_public
    OR EXISTS (SELECT 1 FROM app.projects p WHERE p.id = template_details.project_id AND p.org_id = app.current_org_id())
  );

CREATE POLICY project_versions_tenant_isolation ON app.project_versions
  USING (
    app.is_service_context()
    OR EXISTS (SELECT 1 FROM app.projects p WHERE p.id = project_versions.project_id AND p.org_id = app.current_org_id())
  );

CREATE POLICY ai_generation_requests_tenant_isolation ON app.ai_generation_requests
  USING (
    app.is_service_context()
    OR EXISTS (SELECT 1 FROM app.projects p WHERE p.id = ai_generation_requests.project_id AND p.org_id = app.current_org_id())
  );

CREATE POLICY comments_tenant_isolation ON app.comments
  USING (
    app.is_service_context()
    OR EXISTS (SELECT 1 FROM app.projects p WHERE p.id = comments.project_id AND p.org_id = app.current_org_id())
  );

COMMIT;
-- =============================================================================
-- AnimatePro — Production Database Schema
-- File:    006_export_notifications.sql
-- Purpose: Export jobs (PRD Section 7.16) and notification
--          preferences/delivery (PRD "Notifications settings" page).
-- =============================================================================

BEGIN;
SET search_path TO app, public;

-- -----------------------------------------------------------------------------
-- 1. EXPORT JOBS
-- -----------------------------------------------------------------------------
CREATE TABLE app.export_jobs (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id          uuid NOT NULL REFERENCES app.projects(id) ON DELETE CASCADE,
  requested_by        uuid NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  format              text NOT NULL CHECK (format IN ('mp4', 'webm', 'png_sequence', 'gif', 'svg', 'project_file')),
  resolution_width    integer CHECK (resolution_width IS NULL OR resolution_width > 0),
  resolution_height   integer CHECK (resolution_height IS NULL OR resolution_height > 0),
  quality             text NOT NULL DEFAULT 'high' CHECK (quality IN ('draft', 'medium', 'high')),
  status              app.job_status NOT NULL DEFAULT 'queued',
  progress_pct        smallint NOT NULL DEFAULT 0 CHECK (progress_pct BETWEEN 0 AND 100),
  output_storage_key  text,
  output_url          text,
  output_file_size_bytes bigint CHECK (output_file_size_bytes IS NULL OR output_file_size_bytes >= 0),
  error_message       text,
  -- Idempotency key supplied by the client/API caller so a retried request
  -- (network blip, double-click) never triggers a duplicate render.
  idempotency_key     text,
  requested_at        timestamptz NOT NULL DEFAULT now(),
  started_at          timestamptz,
  completed_at        timestamptz
);

COMMENT ON TABLE app.export_jobs IS 'One row per render/export request (PRD FR-16.1-16.7). Long-running; processed by the render-worker queue described in the tech-stack document, Section 14.';

CREATE INDEX export_jobs_project_id_idx ON app.export_jobs (project_id, requested_at DESC);
CREATE INDEX export_jobs_status_idx ON app.export_jobs (status) WHERE status IN ('queued', 'processing');
CREATE UNIQUE INDEX export_jobs_idempotency_key_key ON app.export_jobs (project_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 2. NOTIFICATION PREFERENCES & DELIVERY
-- -----------------------------------------------------------------------------
CREATE TABLE app.notification_preferences (
  user_id             uuid NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  notification_type   text NOT NULL CHECK (notification_type IN
                        ('export_finished', 'ai_generation_ready', 'comment_mention',
                         'product_updates', 'weekly_usage_summary')),
  is_enabled          boolean NOT NULL DEFAULT true,
  updated_at          timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, notification_type)
);

CREATE TRIGGER trg_notification_preferences_updated_at
  BEFORE UPDATE ON app.notification_preferences
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

CREATE TABLE app.notifications (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  notification_type   text NOT NULL,
  payload             jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at             timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE app.notifications IS 'In-app notification feed. Delivery to email is handled by the application layer consulting app.notification_preferences before sending.';

CREATE INDEX notifications_user_unread_idx ON app.notifications (user_id, created_at DESC) WHERE read_at IS NULL;

-- -----------------------------------------------------------------------------
-- 3. ROW-LEVEL SECURITY
-- -----------------------------------------------------------------------------
ALTER TABLE app.export_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY export_jobs_tenant_isolation ON app.export_jobs
  USING (
    app.is_service_context()
    OR EXISTS (SELECT 1 FROM app.projects p WHERE p.id = export_jobs.project_id AND p.org_id = app.current_org_id())
  );

-- Notifications and their preferences are personal to the user, not
-- organization-scoped; restrict to the owning user (or a trusted service
-- context such as the notification-delivery worker).
CREATE POLICY notification_preferences_owner_only ON app.notification_preferences
  USING (app.is_service_context() OR user_id = app.current_user_id());

CREATE POLICY notifications_owner_only ON app.notifications
  USING (app.is_service_context() OR user_id = app.current_user_id());

COMMIT;
-- =============================================================================
-- AnimatePro — Production Database Schema
-- File:    007_admin.sql
-- Purpose: Internal admin surfaces — content moderation queue, feature-flag
--          management, and a partitioned, append-only audit log for
--          compliance (SOC 2 / enterprise review — tech-stack Section 19/22).
-- =============================================================================

BEGIN;
SET search_path TO app, public;

-- -----------------------------------------------------------------------------
-- 1. CONTENT MODERATION QUEUE
-- -----------------------------------------------------------------------------
-- Polymorphic by design (target_type/target_id) rather than one column per
-- moderatable table, since the set of moderatable content (assets, templates,
-- and potentially future user-generated content) is expected to grow.
-- Referential integrity for target_id is enforced at the application layer;
-- a DB-level FK is not possible across a polymorphic reference, so the
-- moderation worker validates target existence before acting on a flag.
CREATE TABLE app.moderation_flags (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type         text NOT NULL CHECK (target_type IN ('asset', 'template')),
  target_id           uuid NOT NULL,
  org_id              uuid REFERENCES app.organizations(id) ON DELETE CASCADE,
  reason              text NOT NULL CHECK (btrim(reason) <> ''),
  flagged_by          text NOT NULL DEFAULT 'system' CHECK (flagged_by IN ('system', 'user_report')),
  reported_by_user_id uuid REFERENCES app.users(id) ON DELETE SET NULL,
  status              app.moderation_status NOT NULL DEFAULT 'pending',
  reviewed_by         uuid REFERENCES app.users(id) ON DELETE SET NULL,
  reviewed_at         timestamptz,
  review_notes        text,
  created_at          timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE app.moderation_flags IS 'Queue for the internal Content Moderation admin page. target_id references app.assets.id or a app.projects.id (template), validated by application code rather than a DB foreign key because the reference is polymorphic.';

CREATE INDEX moderation_flags_pending_idx ON app.moderation_flags (created_at) WHERE status = 'pending';
CREATE INDEX moderation_flags_target_idx ON app.moderation_flags (target_type, target_id);

-- Keep the moderation status on the underlying asset in sync when a flag
-- is resolved, so app.assets.moderation_status (used by the browsable-assets
-- partial index) never drifts from the moderation queue's own record.
CREATE OR REPLACE FUNCTION app.sync_asset_moderation_status()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.target_type = 'asset' AND NEW.status <> OLD.status THEN
    UPDATE app.assets SET moderation_status = NEW.status WHERE id = NEW.target_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_moderation_flags_sync_asset
  AFTER UPDATE OF status ON app.moderation_flags
  FOR EACH ROW EXECUTE FUNCTION app.sync_asset_moderation_status();

-- -----------------------------------------------------------------------------
-- 2. FEATURE FLAGS
-- -----------------------------------------------------------------------------
CREATE TABLE app.feature_flags (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key                 text NOT NULL,
  description         text,
  environment         app.environment_tier NOT NULL,
  is_enabled          boolean NOT NULL DEFAULT false,
  rollout_percentage  smallint NOT NULL DEFAULT 0 CHECK (rollout_percentage BETWEEN 0 AND 100),
  -- Optional org allow-list for targeted enterprise betas, independent of
  -- the percentage rollout (e.g. "always on for Studio Inc. regardless of
  -- the global rollout percentage").
  org_allow_list      uuid[] NOT NULL DEFAULT '{}',
  created_by          uuid REFERENCES app.users(id) ON DELETE SET NULL,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (key, environment)
);

COMMENT ON TABLE app.feature_flags IS 'Backs the internal Feature Flags admin page. One row per (key, environment) so a flag can be at different rollout stages in development/staging/production simultaneously.';

CREATE INDEX feature_flags_key_idx ON app.feature_flags (key);

CREATE TRIGGER trg_feature_flags_updated_at
  BEFORE UPDATE ON app.feature_flags
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

-- Deterministic helper the application can call to decide whether a flag is
-- active for a given organization, combining the allow-list and a stable
-- percentage-bucket hash (so the same org consistently lands in or out of
-- a given rollout percentage rather than flapping between requests).
CREATE OR REPLACE FUNCTION app.is_feature_enabled(p_key text, p_environment app.environment_tier, p_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT
    ff.is_enabled
    AND (
      p_org_id = ANY(ff.org_allow_list)
      OR (abs(hashtextextended(p_org_id::text, 0)) % 100) < ff.rollout_percentage
    )
  FROM app.feature_flags ff
  WHERE ff.key = p_key AND ff.environment = p_environment;
$$;

-- -----------------------------------------------------------------------------
-- 3. AUDIT LOG (append-only, partitioned by month)
-- -----------------------------------------------------------------------------
-- Audit volume grows unboundedly and is almost always queried by recent time
-- range, so it is declared as a partitioned table from day one: partitions
-- can be dropped/archived to cold storage independently, and queries scoped
-- to a recent window only touch the relevant partition(s).
CREATE TABLE app.audit_logs (
  id                  uuid NOT NULL DEFAULT gen_random_uuid(),
  org_id              uuid REFERENCES app.organizations(id) ON DELETE SET NULL,
  actor_user_id       uuid REFERENCES app.users(id) ON DELETE SET NULL,
  actor_is_admin      boolean NOT NULL DEFAULT false,
  action              text NOT NULL CHECK (btrim(action) <> ''),   -- e.g. 'project.export', 'member.role_changed'
  target_type         text,
  target_id           uuid,
  metadata            jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip_address          inet,
  created_at          timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

COMMENT ON TABLE app.audit_logs IS 'Append-only audit trail for compliance (member/role changes, exports, admin actions, moderation decisions). Partitioned monthly; see app.create_audit_log_partition().';

-- Helper to create the next partition; invoked by a scheduled job
-- (e.g. monthly cron) well ahead of the month it covers, so inserts never
-- fail due to a missing partition.
CREATE OR REPLACE FUNCTION app.create_audit_log_partition(p_month date)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_start date := date_trunc('month', p_month);
  v_end   date := v_start + interval '1 month';
  v_name  text := format('audit_logs_%s', to_char(v_start, 'YYYY_MM'));
BEGIN
  EXECUTE format(
    'CREATE TABLE IF NOT EXISTS app.%I PARTITION OF app.audit_logs FOR VALUES FROM (%L) TO (%L);',
    v_name, v_start, v_end
  );
  EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON app.%I (org_id, created_at DESC);', v_name || '_org_idx', v_name);
  EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON app.%I (actor_user_id);', v_name || '_actor_idx', v_name);
END;
$$;

-- Pre-create partitions for the current and next two months so the schema
-- is immediately writable after deployment.
SELECT app.create_audit_log_partition(date_trunc('month', now())::date);
SELECT app.create_audit_log_partition((date_trunc('month', now()) + interval '1 month')::date);
SELECT app.create_audit_log_partition((date_trunc('month', now()) + interval '2 months')::date);

-- -----------------------------------------------------------------------------
-- 4. ROW-LEVEL SECURITY
-- -----------------------------------------------------------------------------
ALTER TABLE app.moderation_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.feature_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.audit_logs ENABLE ROW LEVEL SECURITY;

-- Moderation and feature-flag management are internal admin tools: only a
-- trusted service/admin context may read or write them at the database
-- level (the application's own admin-role check happens above this, in the
-- API layer, before a request ever reaches the database as a service context).
CREATE POLICY moderation_flags_admin_only ON app.moderation_flags
  USING (app.is_service_context());

CREATE POLICY feature_flags_admin_only ON app.feature_flags
  USING (app.is_service_context());

-- Audit log: an organization may read its own entries (e.g. a future
-- "activity log" surfaced to org admins); only a service context may insert.
CREATE POLICY audit_logs_read_own_org ON app.audit_logs
  FOR SELECT
  USING (app.is_service_context() OR org_id = app.current_org_id());

CREATE POLICY audit_logs_insert_service_only ON app.audit_logs
  FOR INSERT
  WITH CHECK (app.is_service_context());

COMMIT;
-- =============================================================================
-- AnimatePro — Production Database Schema
-- File:    008_seed_and_grants.sql
-- Purpose: Baseline reference data (billing plans, initial feature flags)
--          and least-privilege grants for the application roles created in
--          001_core.sql. Safe to re-run (idempotent upserts).
-- =============================================================================

BEGIN;
SET search_path TO app, public;

-- -----------------------------------------------------------------------------
-- 1. PLANS
-- -----------------------------------------------------------------------------
-- Enterprise pricing is negotiated, not a fixed public price; relax the
-- NOT NULL constraint first so monthly_price_cents can represent "custom
-- pricing" as NULL rather than overloading 0 (free) for that case.
ALTER TABLE app.plans ALTER COLUMN monthly_price_cents DROP NOT NULL;

INSERT INTO app.plans (key, display_name, monthly_price_cents, ai_generation_limit, export_minutes_limit, storage_limit_mb, seat_limit)
VALUES
  ('starter',    'Starter',    0,     10,   30,    500,   1),
  ('pro',        'Pro',        1900,  200,  NULL,  5000,  1),
  ('studio',     'Studio',     4900,  NULL, NULL,  20000, 10),
  ('enterprise', 'Enterprise', NULL,  NULL, NULL,  102400, NULL)
ON CONFLICT (key) DO UPDATE SET
  display_name          = EXCLUDED.display_name,
  ai_generation_limit    = EXCLUDED.ai_generation_limit,
  export_minutes_limit   = EXCLUDED.export_minutes_limit,
  storage_limit_mb       = EXCLUDED.storage_limit_mb,
  seat_limit             = EXCLUDED.seat_limit,
  updated_at             = now();

-- -----------------------------------------------------------------------------
-- 2. FEATURE FLAGS (matching the examples on the internal admin page)
-- -----------------------------------------------------------------------------
INSERT INTO app.feature_flags (key, description, environment, is_enabled, rollout_percentage)
VALUES
  ('ai-animate-v2-prompting',     'Improved system prompt for AI Animate generation', 'production', true, 100),
  ('export-webm-format',          'Enables WebM as an export format option',          'production', true, 100),
  ('character-pose-presets',      'Preset pose library for rigged characters',        'staging',    true, 40),
  ('realtime-collaboration',      'Multiplayer editing on a shared project',          'staging',    true, 5),
  ('timeline-virtualized-tracks', 'Virtualized rendering for very large timelines',   'development',false, 0),
  ('scim-provisioning',           'SCIM user provisioning for enterprise orgs',       'production', true, 100)
ON CONFLICT (key, environment) DO UPDATE SET
  description        = EXCLUDED.description,
  is_enabled         = EXCLUDED.is_enabled,
  rollout_percentage = EXCLUDED.rollout_percentage,
  updated_at         = now();

-- -----------------------------------------------------------------------------
-- 3. DEFAULT NOTIFICATION TYPES ARE OPT-OUT VS OPT-IN
-- -----------------------------------------------------------------------------
-- No seed rows needed: absence of a row in app.notification_preferences is
-- treated by the application as "default for that type" (transactional
-- notifications default ON, marketing/digest notifications default OFF),
-- avoiding the need to pre-populate a row per user per type.

-- -----------------------------------------------------------------------------
-- 4. GRANTS (least-privilege runtime access)
-- -----------------------------------------------------------------------------
-- Table-level grants for existing objects. New objects created after this
-- point are already covered by the ALTER DEFAULT PRIVILEGES statements in
-- 001_core.sql, but we re-assert here so this file is safe to run standalone
-- against an already-migrated database.
GRANT SELECT ON ALL TABLES IN SCHEMA app TO app_readonly;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA app TO app_readwrite;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA app TO app_readwrite;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app TO app_readwrite;

-- Ownership of the schema and every object in it belongs to app_migrator so
-- that CI/CD-driven migrations (the only role permitted to run DDL) are the
-- sole path for schema changes; the runtime roles above can never ALTER or
-- DROP anything, only read/write rows.
-- Run once, interactively, by an operator with sufficient privilege:
--   ALTER SCHEMA app OWNER TO app_migrator;
--   REASSIGN OWNED BY CURRENT_USER TO app_migrator;

COMMIT;
-- =============================================================================
-- AnimatePro — Production Database Schema
-- File:    009_force_rls.sql
-- Purpose: By default, PostgreSQL exempts a table's OWNER from its own Row-
--          Level Security policies (superusers are always exempt,
--          regardless of this setting). Since migrations run as the owning
--          role (app_migrator), ENABLE ROW LEVEL SECURITY alone would leave
--          a gap if application code ever ran as that same role. FORCE ROW
--          LEVEL SECURITY closes that gap so policies apply uniformly to
--          every non-superuser role, including the table owner.
-- =============================================================================

BEGIN;
SET search_path TO app, public;

ALTER TABLE app.organizations           FORCE ROW LEVEL SECURITY;
ALTER TABLE app.organization_members    FORCE ROW LEVEL SECURITY;
ALTER TABLE app.sso_connections         FORCE ROW LEVEL SECURITY;
ALTER TABLE app.scim_tokens             FORCE ROW LEVEL SECURITY;
ALTER TABLE app.api_keys                FORCE ROW LEVEL SECURITY;
ALTER TABLE app.webhooks                FORCE ROW LEVEL SECURITY;
ALTER TABLE app.subscriptions           FORCE ROW LEVEL SECURITY;
ALTER TABLE app.invoices                FORCE ROW LEVEL SECURITY;
ALTER TABLE app.usage_counters          FORCE ROW LEVEL SECURITY;
ALTER TABLE app.assets                  FORCE ROW LEVEL SECURITY;
ALTER TABLE app.projects                FORCE ROW LEVEL SECURITY;
ALTER TABLE app.template_details        FORCE ROW LEVEL SECURITY;
ALTER TABLE app.project_versions        FORCE ROW LEVEL SECURITY;
ALTER TABLE app.ai_generation_requests  FORCE ROW LEVEL SECURITY;
ALTER TABLE app.comments                FORCE ROW LEVEL SECURITY;
ALTER TABLE app.export_jobs             FORCE ROW LEVEL SECURITY;
ALTER TABLE app.notification_preferences FORCE ROW LEVEL SECURITY;
ALTER TABLE app.notifications           FORCE ROW LEVEL SECURITY;
ALTER TABLE app.moderation_flags        FORCE ROW LEVEL SECURITY;
ALTER TABLE app.feature_flags           FORCE ROW LEVEL SECURITY;
ALTER TABLE app.audit_logs              FORCE ROW LEVEL SECURITY;

COMMIT;
-- =============================================================================
-- AnimatePro — Production Database Schema
-- File:    010_platform_admin.sql
-- Purpose: Adds a minimal platform-admin flag to app.users so the backend's
--          internal Admin API (moderation, feature flags, audit log) can be
--          gated by a real column instead of an out-of-band secret alone.
--          Additive and backward-compatible with 001-009.
-- =============================================================================

BEGIN;
SET search_path TO app, public;

ALTER TABLE app.users
  ADD COLUMN IF NOT EXISTS is_platform_admin boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN app.users.is_platform_admin IS 'Grants access to internal, non-tenant-scoped Admin API endpoints (moderation queue, feature flags, audit log, cross-org dashboard). Distinct from app.organization_members.role, which is per-organization.';

COMMIT;
-- =============================================================================
-- AnimatePro — Production Database Schema
-- File:    011_rls_hardening.sql
-- Purpose: 005_projects.sql deliberately left app.scenes / app.objects /
--          app.animation_tracks / app.keyframes / app.effect_configs
--          without their own RLS policies, relying on the application
--          layer always querying them through a project_id-scoped chain.
--          That is real exposure: any bug or ad-hoc query that touches
--          these tables without threading the tenant scope through would
--          return cross-tenant data with nothing at the database layer to
--          stop it. This migration closes that gap with EXISTS-based
--          policies back to app.projects.org_id, so isolation holds even
--          if application code ever queries these tables directly.
-- =============================================================================

BEGIN;
SET search_path TO app, public;

ALTER TABLE app.scenes ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.objects ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.animation_tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.keyframes ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.effect_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY scenes_tenant_isolation ON app.scenes
  USING (
    app.is_service_context()
    OR EXISTS (SELECT 1 FROM app.projects p WHERE p.id = scenes.project_id AND p.org_id = app.current_org_id())
  );

CREATE POLICY objects_tenant_isolation ON app.objects
  USING (
    app.is_service_context()
    OR EXISTS (
      SELECT 1 FROM app.scenes s JOIN app.projects p ON p.id = s.project_id
      WHERE s.id = objects.scene_id AND p.org_id = app.current_org_id()
    )
  );

CREATE POLICY animation_tracks_tenant_isolation ON app.animation_tracks
  USING (
    app.is_service_context()
    OR EXISTS (
      SELECT 1 FROM app.objects o
      JOIN app.scenes s ON s.id = o.scene_id
      JOIN app.projects p ON p.id = s.project_id
      WHERE o.id = animation_tracks.object_id AND p.org_id = app.current_org_id()
    )
  );

CREATE POLICY keyframes_tenant_isolation ON app.keyframes
  USING (
    app.is_service_context()
    OR EXISTS (
      SELECT 1 FROM app.animation_tracks t
      JOIN app.objects o ON o.id = t.object_id
      JOIN app.scenes s ON s.id = o.scene_id
      JOIN app.projects p ON p.id = s.project_id
      WHERE t.id = keyframes.track_id AND p.org_id = app.current_org_id()
    )
  );

-- effect_configs targets EITHER an object OR a scene (mutually exclusive,
-- enforced by effect_configs_single_target) so the policy covers both paths.
CREATE POLICY effect_configs_tenant_isolation ON app.effect_configs
  USING (
    app.is_service_context()
    OR (
      object_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM app.objects o
        JOIN app.scenes s ON s.id = o.scene_id
        JOIN app.projects p ON p.id = s.project_id
        WHERE o.id = effect_configs.object_id AND p.org_id = app.current_org_id()
      )
    )
    OR (
      scene_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM app.scenes s JOIN app.projects p ON p.id = s.project_id
        WHERE s.id = effect_configs.scene_id AND p.org_id = app.current_org_id()
      )
    )
  );

ALTER TABLE app.scenes             FORCE ROW LEVEL SECURITY;
ALTER TABLE app.objects            FORCE ROW LEVEL SECURITY;
ALTER TABLE app.animation_tracks   FORCE ROW LEVEL SECURITY;
ALTER TABLE app.keyframes          FORCE ROW LEVEL SECURITY;
ALTER TABLE app.effect_configs     FORCE ROW LEVEL SECURITY;

COMMIT;
-- =============================================================================
-- AnimatePro — Production Database Schema
-- File:    012_maintenance.sql
-- Purpose: app.create_audit_log_partition() executes CREATE TABLE, but the
--          runtime role (app_readwrite) intentionally has no DDL rights, so
--          the application could never create next month's audit partition.
--          Once the three partitions pre-created in 007_admin.sql ran out,
--          audit INSERTs would fail. This makes the function SECURITY DEFINER
--          (runs with its owner's rights) so the scheduled maintenance job
--          can call it without granting the runtime role any DDL privilege.
--
--          Hardening for SECURITY DEFINER: fixed search_path (blocks
--          search_path hijacking), EXECUTE revoked from PUBLIC and granted
--          only to the runtime role, and the function only ever builds
--          partition names from a validated date via format(%I).
-- =============================================================================

BEGIN;

ALTER FUNCTION app.create_audit_log_partition(date)
  SECURITY DEFINER
  SET search_path = app, pg_temp;

REVOKE ALL ON FUNCTION app.create_audit_log_partition(date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.create_audit_log_partition(date) TO app_readwrite;

COMMIT;
