/*
# Add phone column to profiles table

## Overview
Adds a `phone` column to the `profiles` table to store the user's phone number
collected during registration. Also updates the `handle_new_user` trigger
function to persist the phone from `raw_user_meta_data` when a new auth user
is created.

## Modified Tables
1. **profiles**
   - New column: `phone` (text, NOT NULL, default empty string)
   - Stores the phone number the user provides at registration

## Modified Functions
1. **handle_new_user()**
   - Now reads `phone` from `raw_user_meta_data` and inserts it into the
     profiles row alongside `display_name`.

## Security
- No RLS policy changes needed; the existing `profiles_update_own` policy
  already allows users to update their own row, and `profiles_insert_own`
  allows inserting their own row. The new column inherits these policies
  automatically.

## Data Safety
- `ALTER TABLE ... ADD COLUMN` is non-destructive; existing rows get the
  default value (empty string).
- No columns are dropped or renamed.
*/

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone text NOT NULL DEFAULT '';

-- Recreate the trigger function to include phone in the insert
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, phone)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'display_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'phone', '')
  );
  RETURN NEW;
END;
$$;
