/*
# Harden profile column privileges

## Overview
Restricts which columns an authenticated user can UPDATE on their own profile.
Currently, the `profiles_update_own` RLS policy allows updating ALL columns on
the user's own row. This migration narrows the database-level UPDATE privilege
to only the columns a user should control: `display_name`, `avatar_url`,
`cover_url`, `bio`, `phone`, `is_active`, and `last_seen`.

Columns that are now NOT user-updatable via the anon-key client:
- `id` (identity — set at insert, never changed)
- `created_at` (audit timestamp — set at insert, never changed)

## Security changes
1. REVOKE full UPDATE on `profiles` from `authenticated`.
2. GRANT UPDATE only on the safe subset of columns to `authenticated`.
3. The existing `profiles_update_own` RLS policy remains in effect — it already
   restricts updates to `auth.uid() = id`. The column-level GRANT adds a second
   layer of defense: even if a policy bug allowed a different row, the
   attacker still cannot touch `id` or `created_at`.

## Data safety
- No columns are dropped, renamed, or retyped.
- No rows are modified.
- Existing user-controlled columns (display_name, avatar_url, cover_url, bio,
  phone, is_active, last_seen) remain fully updatable by the owner.
*/

-- Narrow column-level UPDATE privileges on profiles
REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (display_name, avatar_url, cover_url, bio, phone, is_active, last_seen)
  ON public.profiles TO authenticated;

-- Ensure SELECT remains available to all authenticated users (social network)
-- This is already in place but we make it explicit and idempotent
REVOKE SELECT ON public.profiles FROM authenticated;
GRANT SELECT ON public.profiles TO authenticated;

-- Ensure INSERT remains available only for own row
REVOKE INSERT ON public.profiles FROM authenticated;
GRANT INSERT (id, display_name, phone, avatar_url, cover_url, bio)
  ON public.profiles TO authenticated;

-- Revoke DELETE from authenticated — profiles should only be removed via
-- CASCADE when the auth.users row is deleted, not by direct client requests
REVOKE DELETE ON public.profiles FROM authenticated;
