-- Grant service_role full access to all public tables
-- This is needed for admin API endpoints that use service_role key to bypass RLS

DO $$
DECLARE
  tbl RECORD;
BEGIN
  FOR tbl IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
  LOOP
    EXECUTE format('GRANT ALL ON public.%I TO service_role', tbl.tablename);
    RAISE NOTICE 'Granted ALL on public.% to service_role', tbl.tablename;
  END LOOP;
END $$;

-- Also grant usage on sequences (for auto-increment columns)
DO $$
DECLARE
  seq RECORD;
BEGIN
  FOR seq IN
    SELECT sequencename
    FROM pg_sequences
    WHERE schemaname = 'public'
  LOOP
    EXECUTE format('GRANT ALL ON public.%I TO service_role', seq.sequencename);
    RAISE NOTICE 'Granted ALL on public.% to service_role', seq.sequencename;
  END LOOP;
END $$;

-- Ensure future tables also get service_role access
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
