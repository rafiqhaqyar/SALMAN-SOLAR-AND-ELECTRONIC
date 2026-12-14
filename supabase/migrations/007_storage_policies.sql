-- 007_storage_policies.sql
-- Configure the existing 'salman_electronics' Supabase Storage bucket and strict RLS policies.
-- Does NOT create a new bucket; updates existing bucket settings and secures storage.objects.

UPDATE storage.buckets
SET
  public = TRUE,
  file_size_limit = 52428800,
  allowed_mime_types = ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'video/ogg'
  ]
WHERE id = 'salman_electronics';

-- Public read-only access for website display (product images, categories, banners, logos, projects)
DROP POLICY IF EXISTS salman_electronics_public_read ON storage.objects;
CREATE POLICY salman_electronics_public_read ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'salman_electronics');

-- Restricted uploads: only authenticated & authorized staff/admins (never unrestricted anon uploads)
DROP POLICY IF EXISTS salman_electronics_staff_insert ON storage.objects;
CREATE POLICY salman_electronics_staff_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'salman_electronics' AND public.is_staff());

-- Restricted updates/replacements: only authenticated & authorized staff/admins
DROP POLICY IF EXISTS salman_electronics_staff_update ON storage.objects;
CREATE POLICY salman_electronics_staff_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'salman_electronics' AND public.is_staff())
  WITH CHECK (bucket_id = 'salman_electronics' AND public.is_staff());

-- Restricted deletions: only authenticated & authorized staff/admins
DROP POLICY IF EXISTS salman_electronics_staff_delete ON storage.objects;
CREATE POLICY salman_electronics_staff_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'salman_electronics' AND public.is_staff());
