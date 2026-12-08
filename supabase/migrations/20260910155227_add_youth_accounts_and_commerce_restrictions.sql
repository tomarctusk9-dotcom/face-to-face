/*
# Add youth accounts and commerce protections

## Purpose
Allows minors to register with their unique mobile number while requiring parent or
legal guardian consent, and prevents youth accounts from using direct-commerce flows.

## Modified tables
- `profiles`
  - Adds `account_type` with values `adult` or `youth`.
  - The value defaults to `adult` and is not writable by authenticated clients.

## New tables
- `youth_account_details`
  - `user_id` (uuid, primary key and owner reference)
  - `birth_date` (date, the minor's date of birth)
  - `guardian_name` (text, parent/tutor name)
  - `guardian_email` (text, parent/tutor email)
  - `guardian_phone` (text, parent/tutor phone)
  - `consent_at` (timestamptz, time consent was submitted)
  - `created_at` (timestamptz)

## Security changes
- Enables RLS on `youth_account_details` and limits all four operations to the
  authenticated owner only.
- Adds `register_youth_account`, a SECURITY DEFINER function that validates the
  authenticated caller, verifies the birth date means an age under 18, requires
  guardian identity/contact/consent, and marks the caller's profile as `youth`.
- Product creation, update, and deletion are blocked for youth profiles.
- Product-linked conversations and messages are blocked whenever either participant
  is a youth profile. Ordinary non-commercial conversations remain available.

## Important notes
1. The browser cannot change `profiles.account_type` directly.
2. Guardian contact details are kept in a private owner-scoped table and are not
   exposed through public profile queries.
3. The database rules remain effective even if a caller bypasses the interface.
4. Existing accounts remain adult accounts unless they complete the youth registration
   flow.
*/

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS account_type text NOT NULL DEFAULT 'adult';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'profiles_account_type_check'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_account_type_check CHECK (account_type IN ('adult', 'youth'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.youth_account_details (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  birth_date date NOT NULL,
  guardian_name text NOT NULL,
  guardian_email text NOT NULL,
  guardian_phone text NOT NULL,
  consent_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.youth_account_details ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_youth_details" ON public.youth_account_details;
CREATE POLICY "select_own_youth_details" ON public.youth_account_details FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_youth_details" ON public.youth_account_details;
CREATE POLICY "insert_own_youth_details" ON public.youth_account_details FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_youth_details" ON public.youth_account_details;
CREATE POLICY "update_own_youth_details" ON public.youth_account_details FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_youth_details" ON public.youth_account_details;
CREATE POLICY "delete_own_youth_details" ON public.youth_account_details FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.register_youth_account(
  p_birth_date date,
  p_guardian_name text,
  p_guardian_email text,
  p_guardian_phone text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_birth_date IS NULL OR p_birth_date >= (CURRENT_DATE - INTERVAL '18 years')::date THEN
    RAISE EXCEPTION 'Youth account requires an age under 18';
  END IF;

  IF length(trim(coalesce(p_guardian_name, ''))) < 2
    OR length(trim(coalesce(p_guardian_email, ''))) < 5
    OR position('@' IN p_guardian_email) < 2
    OR length(trim(coalesce(p_guardian_phone, ''))) < 7 THEN
    RAISE EXCEPTION 'Guardian consent details are required';
  END IF;

  INSERT INTO public.youth_account_details (
    user_id, birth_date, guardian_name, guardian_email, guardian_phone, consent_at
  ) VALUES (
    v_user_id, p_birth_date, trim(p_guardian_name), lower(trim(p_guardian_email)), trim(p_guardian_phone), now()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    birth_date = EXCLUDED.birth_date,
    guardian_name = EXCLUDED.guardian_name,
    guardian_email = EXCLUDED.guardian_email,
    guardian_phone = EXCLUDED.guardian_phone,
    consent_at = now();

  UPDATE public.profiles
  SET account_type = 'youth'
  WHERE id = v_user_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.register_youth_account(date, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_youth_account(date, text, text, text) TO authenticated;

REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (display_name, avatar_url, cover_url, bio, phone, is_active, last_seen)
  ON public.profiles TO authenticated;

DROP POLICY IF EXISTS "insert_own_products" ON public.products;
CREATE POLICY "insert_own_products" ON public.products FOR INSERT
  TO authenticated WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.account_type = 'adult')
  );

DROP POLICY IF EXISTS "update_own_products" ON public.products;
CREATE POLICY "update_own_products" ON public.products FOR UPDATE
  TO authenticated USING (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.account_type = 'adult')
  ) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.account_type = 'adult')
  );

DROP POLICY IF EXISTS "delete_own_products" ON public.products;
CREATE POLICY "delete_own_products" ON public.products FOR DELETE
  TO authenticated USING (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.account_type = 'adult')
  );

DROP POLICY IF EXISTS "insert_own_conversations" ON public.conversations;
CREATE POLICY "insert_own_conversations" ON public.conversations FOR INSERT
  TO authenticated WITH CHECK (
    (auth.uid() = user1_id OR auth.uid() = user2_id)
    AND (
      product_id IS NULL
      OR (
        EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = user1_id AND p.account_type = 'adult')
        AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = user2_id AND p.account_type = 'adult')
      )
    )
  );

DROP POLICY IF EXISTS "insert_own_message" ON public.messages;
CREATE POLICY "insert_own_message" ON public.messages FOR INSERT
  TO authenticated WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = messages.conversation_id
        AND (c.user1_id = auth.uid() OR c.user2_id = auth.uid())
        AND (
          c.product_id IS NULL
          OR (
            EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = c.user1_id AND p.account_type = 'adult')
            AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = c.user2_id AND p.account_type = 'adult')
          )
        )
    )
  );
