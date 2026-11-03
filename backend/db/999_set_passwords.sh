#!/bin/sh
# Runs automatically by the official postgres image's docker-entrypoint-initdb.d
# mechanism, AFTER 001_schema.sql (alphabetical order), against a fresh
# database only. Sets the runtime role's login password from an environment
# variable so no secret is ever baked into the schema files themselves.
set -e

: "${APP_DB_PASSWORD:?APP_DB_PASSWORD must be set for the database container}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-SQL
  ALTER ROLE app_readwrite LOGIN PASSWORD '${APP_DB_PASSWORD}';
  -- app_readwrite is created without BYPASSRLS in 001_core.sql and is never
  -- granted it; this is just a defense-in-depth assertion that stays true.
  DO \$\$
  BEGIN
    IF (SELECT rolbypassrls FROM pg_roles WHERE rolname = 'app_readwrite') THEN
      RAISE EXCEPTION 'app_readwrite must never have BYPASSRLS';
    END IF;
  END \$\$;
SQL
