-- Least-privilege runtime role for CarVolf (docs/security/database-security.md).
--
-- NOT run automatically, and never by Claude. A person runs it, staging first, as the owner
-- (neondb_owner) on the Neon branch it is meant for, after creating the role in the Neon Console
-- (Roles → New role "carvolf_app") so Neon manages its password:
--
--   psql "<owner direct URL of the branch>" -v ON_ERROR_STOP=1 -f infrastructure/sql/runtime-role.sql
--
-- Re-runnable: every statement is a GRANT/REVOKE or ALTER DEFAULT PRIVILEGES.
-- Rollback: unset DATABASE_APP_URL in Vercel (the app falls back to DATABASE_URL, the owner) and
-- redeploy. Nothing here changes data or schema.
--
-- What the role can do: read and write rows in the app's tables. What it can't: create, alter or
-- drop anything, change grants, or update/delete rows in the audit tables (activity_log,
-- security_event), which become append-only for the running app. Migrations keep running as the
-- owner through DATABASE_URL_UNPOOLED.

\set ON_ERROR_STOP on

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'carvolf_app') THEN
    RAISE EXCEPTION 'Create the role carvolf_app in the Neon Console first (Roles → New role).';
  END IF;
END $$;

-- No inherited powers (Neon Console roles join neon_superuser; this role must not use it).
REVOKE neon_superuser FROM carvolf_app;
ALTER ROLE carvolf_app NOCREATEDB NOCREATEROLE NOBYPASSRLS;

GRANT CONNECT ON DATABASE neondb TO carvolf_app;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO carvolf_app;

-- Rows in every app table, today's and those future migrations create as the owner.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO carvolf_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO carvolf_app;
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO carvolf_app;
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO carvolf_app;

-- Audit trails are append-only for the app. (ON DELETE CASCADE from garage/user still works:
-- referential actions run as the table owner.)
REVOKE UPDATE, DELETE, TRUNCATE ON activity_log, security_event FROM carvolf_app;

-- Drizzle's migration journal: nothing for the app.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'drizzle') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA drizzle FROM carvolf_app';
    EXECUTE 'REVOKE ALL ON SCHEMA drizzle FROM carvolf_app';
  END IF;
END $$;

-- Verification: every line must say ok.
SELECT 'not superuser' AS check, CASE WHEN NOT rolsuper AND NOT rolcreaterole AND NOT rolcreatedb AND NOT rolbypassrls THEN 'ok' ELSE 'FAIL' END AS result
  FROM pg_roles WHERE rolname = 'carvolf_app'
UNION ALL
SELECT 'not in neon_superuser', CASE WHEN NOT pg_has_role('carvolf_app', 'neon_superuser', 'MEMBER') THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'no DDL on public', CASE WHEN NOT has_schema_privilege('carvolf_app', 'public', 'CREATE') THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'security_event append-only', CASE WHEN has_table_privilege('carvolf_app', 'security_event', 'INSERT')
  AND NOT has_table_privilege('carvolf_app', 'security_event', 'UPDATE') AND NOT has_table_privilege('carvolf_app', 'security_event', 'DELETE') THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'activity_log append-only', CASE WHEN has_table_privilege('carvolf_app', 'activity_log', 'INSERT')
  AND NOT has_table_privilege('carvolf_app', 'activity_log', 'UPDATE') AND NOT has_table_privilege('carvolf_app', 'activity_log', 'DELETE') THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'every app table writable', CASE WHEN bool_and(has_table_privilege('carvolf_app', format('public.%I', tablename), 'SELECT,INSERT')) THEN 'ok' ELSE 'FAIL' END
  FROM pg_tables WHERE schemaname = 'public';
