-- 005_sync_auth_users.sql
-- Automatically sync users created in Supabase Authentication -> Users into public.users
-- without deleting or overwriting existing user records or deactivation flags.

CREATE OR REPLACE FUNCTION public.handle_auth_user_sync()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT;
  v_name TEXT;
  v_role_id INTEGER;
BEGIN
  v_email := LOWER(TRIM(COALESCE(NEW.email, '')));
  IF v_email = '' THEN
    RETURN NEW;
  END IF;

  v_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
    SPLIT_PART(v_email, '@', 1),
    'Admin User'
  );

  v_role_id := CASE
    WHEN (NEW.raw_user_meta_data->>'role_id') ~ '^[0-9]+$'
      THEN (NEW.raw_user_meta_data->>'role_id')::INTEGER
    ELSE 1
  END;

  INSERT INTO public.users (auth_user_id, name, email, password, role_id, active)
  VALUES (NEW.id, v_name, v_email, '', v_role_id, TRUE)
  ON CONFLICT (email) DO UPDATE
    SET auth_user_id = EXCLUDED.auth_user_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_auth_user_to_public_users ON auth.users;
CREATE TRIGGER trg_sync_auth_user_to_public_users
  AFTER INSERT OR UPDATE OF email ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_auth_user_sync();

-- Backfill any existing auth.users rows that do not yet have a public.users record
INSERT INTO public.users (auth_user_id, name, email, password, role_id, active)
SELECT
  au.id,
  COALESCE(NULLIF(TRIM(au.raw_user_meta_data->>'name'), ''), SPLIT_PART(LOWER(au.email), '@', 1), 'Admin User'),
  LOWER(au.email),
  '',
  CASE
    WHEN (au.raw_user_meta_data->>'role_id') ~ '^[0-9]+$'
      THEN (au.raw_user_meta_data->>'role_id')::INTEGER
    ELSE 1
  END,
  TRUE
FROM auth.users au
WHERE au.email IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.users pu
    WHERE pu.auth_user_id = au.id OR LOWER(pu.email) = LOWER(au.email)
  );
