/*
# Create notifications table for FaceToFace

## Overview
Adds a notifications table so users receive real-time alerts when someone likes or comments on their posts.

## New Tables

1. **notifications**
   - `id` (uuid, PK)
   - `user_id` (uuid, references profiles, the post owner who receives the notification)
   - `actor_id` (uuid, references profiles, the user who performed the action)
   - `post_id` (uuid, references posts, the post involved)
   - `type` (text, either 'like' or 'comment')
   - `read` (boolean, default false, whether the user has seen it)
   - `created_at` (timestamptz)

## Security (RLS)
- Users can only read their own notifications (where user_id = auth.uid()).
- Any authenticated user can insert notifications (since another user's action triggers them).
- Users can update their own notifications (to mark as read).
- Users can delete their own notifications.

## Notes
1. user_id is the recipient (post owner), actor_id is the person who liked/commented.
2. No self-notifications: triggers should skip when actor_id = user_id.
3. Index on user_id + read for efficient unread queries.
*/

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('like', 'comment')),
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notifications_select_own" ON notifications;
CREATE POLICY "notifications_select_own" ON notifications
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_insert_any" ON notifications;
CREATE POLICY "notifications_insert_any" ON notifications
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = actor_id);

DROP POLICY IF EXISTS "notifications_update_own" ON notifications;
CREATE POLICY "notifications_update_own" ON notifications
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_delete_own" ON notifications;
CREATE POLICY "notifications_delete_own" ON notifications
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications (user_id, read);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications (created_at DESC);
