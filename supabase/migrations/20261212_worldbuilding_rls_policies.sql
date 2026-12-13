-- Migration: Allow authenticated users to create, update, and delete their own
-- standalone or story-linked characters, places, and objects without disabling RLS.
-- Safe & idempotent: keeps RLS enabled, preserves shared dummy read access,
-- and prevents cross-user writes or tampering with shared dummy records.

DO $$
DECLARE
  tbl TEXT;
  pol RECORD;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['characters', 'places', 'objects']
  LOOP
    -- Ensure RLS remains enabled
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);

    -- Remove legacy policies on the table so there are no conflicting or broken story_id-only checks
    FOR pol IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'public' AND tablename = tbl
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, tbl);
    END LOOP;

    -- SELECT: users can read their own records and the shared RootShelf dummy examples
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT USING (author_id = %L::uuid OR auth.uid() = author_id)',
      tbl || '_select_own_or_dummy',
      tbl,
      'dc74210e-798b-4766-9110-30cde75a0590'
    );

    -- INSERT: authenticated user can insert only with their own author_id,
    -- and if story_id is provided, that story must also belong to auth.uid()
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (
        auth.uid() IS NOT NULL
        AND auth.uid() = author_id
        AND author_id <> %L::uuid
        AND (
          story_id IS NULL
          OR EXISTS (
            SELECT 1 FROM public.stories s
            WHERE s.id = story_id AND s.author_id = auth.uid()
          )
        )
      )',
      tbl || '_insert_own',
      tbl,
      'dc74210e-798b-4766-9110-30cde75a0590'
    );

    -- UPDATE: authenticated user can update only their own records
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated
      USING (
        auth.uid() IS NOT NULL
        AND auth.uid() = author_id
        AND author_id <> %L::uuid
      )
      WITH CHECK (
        auth.uid() IS NOT NULL
        AND auth.uid() = author_id
        AND author_id <> %L::uuid
        AND (
          story_id IS NULL
          OR EXISTS (
            SELECT 1 FROM public.stories s
            WHERE s.id = story_id AND s.author_id = auth.uid()
          )
        )
      )',
      tbl || '_update_own',
      tbl,
      'dc74210e-798b-4766-9110-30cde75a0590',
      'dc74210e-798b-4766-9110-30cde75a0590'
    );

    -- DELETE: authenticated user can delete only their own records
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated
      USING (
        auth.uid() IS NOT NULL
        AND auth.uid() = author_id
        AND author_id <> %L::uuid
      )',
      tbl || '_delete_own',
      tbl,
      'dc74210e-798b-4766-9110-30cde75a0590'
    );
  END LOOP;
END
$$;
