/*
# Create friendships table for FaceToFace

## Overview
Adds a friendships table to support friend requests, acceptance, and removal.
Also extends notifications to support 'friend_request' and 'friend_accept' types.

## New Tables
1. **friendships**
   - `id` (uuid, PK)
   - `requester_id` (uuid, references profiles, the user who sent the request)
   - `addressee_id` (uuid, references profiles, the user who receives the request)
   - `status` (text: 'pending' | 'accepted' | 'declined')
   - `created_at` (timestamptz)
   - `updated_at` (timestamptz)

## Security (RLS)
- Users can read friendships where they are the requester or addressee.
- Users can insert rows only as the requester (they send the request).
- Users can update rows only as the addressee (they accept/decline).
- Users can delete rows only where they are the requester or addressee.

## Notes
1. Unique constraint on (requester_id, addressee_id) prevents duplicate requests.
2. Check constraint prevents self-friendship.
3. Notifications table type constraint is extended to include friend-related types.
*/

CREATE TABLE IF NOT EXISTS friendships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  addressee_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (requester_id, addressee_id),
  CHECK (requester_id <> addressee_id)
);

ALTER TABLE friendships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "friendships_select_involved" ON friendships;
CREATE POLICY "friendships_select_involved" ON friendships
  FOR SELECT TO authenticated
  USING (auth.uid() = requester_id OR auth.uid() = addressee_id);

DROP POLICY IF EXISTS "friendships_insert_as_requester" ON friendships;
CREATE POLICY "friendships_insert_as_requester" ON friendships
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = requester_id);

DROP POLICY IF EXISTS "friendships_update_as_addressee" ON friendships;
CREATE POLICY "friendships_update_as_addressee" ON friendships
  FOR UPDATE TO authenticated
  USING (auth.uid() = addressee_id)
  WITH CHECK (auth.uid() = addressee_id);

DROP POLICY IF EXISTS "friendships_delete_involved" ON friendships;
CREATE POLICY "friendships_delete_involved" ON friendships
  FOR DELETE TO authenticated
  USING (auth.uid() = requester_id OR auth.uid() = addressee_id);

CREATE INDEX IF NOT EXISTS idx_friendships_requester ON friendships (requester_id);
CREATE INDEX IF NOT EXISTS idx_friendships_addressee ON friendships (addressee_id);
CREATE INDEX IF NOT EXISTS idx_friendships_status ON friendships (status);

-- Extend notifications type constraint to include friend-related types
ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('like', 'comment', 'friend_request', 'friend_accept'));

-- Add post_id as nullable for friend notifications (already nullable, just ensure)
-- The notifications table already has post_id as NOT NULL, so we need to make it nullable
ALTER TABLE notifications ALTER COLUMN post_id DROP NOT NULL;

-- Update the insert policy to allow friend notifications without post_id
DROP POLICY IF EXISTS "notifications_insert_own_action" ON notifications;
CREATE POLICY "notifications_insert_own_action" ON notifications
  FOR INSERT TO authenticated
  WITH CHECK (
    -- Existing: like/comment notification (actor must match, recipient must own post, no self)
    (
      type IN ('like', 'comment')
      AND auth.uid() = actor_id
      AND auth.uid() <> user_id
      AND EXISTS (
        SELECT 1 FROM posts
        WHERE posts.id = notifications.post_id
          AND posts.user_id = notifications.user_id
      )
    )
    OR
    -- Friend request: actor sends to addressee, no self
    (
      type = 'friend_request'
      AND auth.uid() = actor_id
      AND auth.uid() <> user_id
      AND post_id IS NULL
    )
    OR
    -- Friend accept: addressee accepts, notifies requester
    (
      type = 'friend_accept'
      AND auth.uid() = actor_id
      AND auth.uid() <> user_id
      AND post_id IS NULL
    )
  );
