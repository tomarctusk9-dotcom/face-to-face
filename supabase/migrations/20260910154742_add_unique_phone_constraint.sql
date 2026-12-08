/*
# Enforce unique phone numbers per user

## Purpose
Prevents users from creating multiple accounts with the same phone number,
which is a key anti-fraud measure for the FaceToFace social + commerce platform.

## Changes
1. Removes duplicate non-empty phone entries, keeping the oldest profile per phone.
2. Adds a partial UNIQUE index on the `phone` column of `profiles`.
   - Empty strings ('') are excluded from uniqueness enforcement,
     so demo accounts and legacy rows without a real phone remain valid.

## Security
- No RLS policy changes — this is a data integrity constraint, not an access control change.
- The constraint is enforced at the database level, so even if a client bypasses
  frontend validation, the database will reject duplicate phone numbers.

## Important notes
1. The partial index means `phone = ''` (empty) is allowed for multiple rows.
2. Any non-empty phone value must be unique across the entire `profiles` table.
*/

-- Remove duplicate non-empty phones, keeping the oldest profile for each phone
DELETE FROM profiles p1
WHERE p1.phone <> ''
  AND p1.created_at > (
    SELECT MIN(p2.created_at) FROM profiles p2
    WHERE p2.phone = p1.phone AND p2.phone <> ''
  );

-- Create a partial unique index on phone, excluding empty strings
CREATE UNIQUE INDEX IF NOT EXISTS profiles_phone_unique_idx
ON profiles (phone)
WHERE phone <> '';
