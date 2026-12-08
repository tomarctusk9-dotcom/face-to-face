/*
# Optimize database queries and RLS policies for scale

## Overview
Adds missing indexes for foreign keys and common query patterns, and optimizes
all RLS policies to use `(SELECT auth.uid())` instead of bare `auth.uid()` to
avoid per-row re-evaluation at scale.

## New Indexes
1. `idx_comments_user_id` — covers FK `comments_user_id_fkey` (unindexed per advisor)
2. `idx_notifications_actor_id` — covers FK `notifications_actor_id_fkey` (unindexed per advisor)
3. `idx_notifications_post_id` — covers FK `notifications_post_id_fkey` (unindexed per advisor)
4. `idx_friendships_addressee_status` — composite (addressee_id, status) for pending-received queries
5. `idx_friendships_requester_status` — composite (requester_id, status) for pending-sent queries
6. `idx_posts_user_created` — composite (user_id, created_at DESC) for profile page post feeds
7. `idx_friendships_status_addressee` — composite (status, addressee_id) for accept/decline lookups
8. `idx_friendships_status_requester` — composite (status, requester_id) for cancel lookups

## RLS Policy Optimizations
All policies on profiles, posts, comments, likes, friendships, and notifications
are rewritten to use `(SELECT auth.uid())` instead of `auth.uid()`. This wraps
the function call in a subquery so Postgres evaluates it once per query
(initplan) instead of once per row, which is critical at scale.

## Data Safety
- No tables, columns, or rows are modified or deleted.
- All indexes use IF NOT EXISTS for idempotency.
- Policy drops+recreates preserve the exact same access logic.
*/

-- === Missing foreign key indexes ===

CREATE INDEX IF NOT EXISTS idx_comments_user_id ON comments (user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_actor_id ON notifications (actor_id);
CREATE INDEX IF NOT EXISTS idx_notifications_post_id ON notifications (post_id);

-- === Composite indexes for common query patterns ===

-- Profile page: fetch a user's posts ordered by newest first
CREATE INDEX IF NOT EXISTS idx_posts_user_created ON posts (user_id, created_at DESC);

-- Friends page: pending requests received (addressee_id + status = 'pending')
CREATE INDEX IF NOT EXISTS idx_friendships_addressee_status ON friendships (addressee_id, status);

-- Friends page: pending requests sent (requester_id + status = 'pending')
CREATE INDEX IF NOT EXISTS idx_friendships_requester_status ON friendships (requester_id, status);

-- Accept/decline: lookup by requester_id + status = 'pending' + addressee_id
-- The existing unique index on (requester_id, addressee_id) covers exact lookups,
-- but adding status as a prefix helps filter pending from accepted efficiently.
CREATE INDEX IF NOT EXISTS idx_friendships_status_requester ON friendships (status, requester_id);
CREATE INDEX IF NOT EXISTS idx_friendships_status_addressee ON friendships (status, addressee_id);

-- === Optimize RLS policies: auth.uid() -> (SELECT auth.uid()) ===

-- profiles
DROP POLICY IF EXISTS "profiles_select_all" ON profiles;
CREATE POLICY "profiles_select_all" ON profiles
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "profiles_update_own" ON profiles;
CREATE POLICY "profiles_update_own" ON profiles
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

DROP POLICY IF EXISTS "profiles_insert_own" ON profiles;
CREATE POLICY "profiles_insert_own" ON profiles
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = id);

-- posts
DROP POLICY IF EXISTS "posts_select_all" ON posts;
CREATE POLICY "posts_select_all" ON posts
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "posts_insert_own" ON posts;
CREATE POLICY "posts_insert_own" ON posts
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "posts_update_own" ON posts;
CREATE POLICY "posts_update_own" ON posts
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "posts_delete_own" ON posts;
CREATE POLICY "posts_delete_own" ON posts
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- comments
DROP POLICY IF EXISTS "comments_select_all" ON comments;
CREATE POLICY "comments_select_all" ON comments
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "comments_insert_own" ON comments;
CREATE POLICY "comments_insert_own" ON comments
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "comments_delete_own" ON comments;
CREATE POLICY "comments_delete_own" ON comments
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- likes
DROP POLICY IF EXISTS "likes_select_all" ON likes;
CREATE POLICY "likes_select_all" ON likes
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "likes_insert_own" ON likes;
CREATE POLICY "likes_insert_own" ON likes
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "likes_delete_own" ON likes;
CREATE POLICY "likes_delete_own" ON likes
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- friendships
DROP POLICY IF EXISTS "friendships_select_involved" ON friendships;
CREATE POLICY "friendships_select_involved" ON friendships
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = requester_id OR (SELECT auth.uid()) = addressee_id);

DROP POLICY IF EXISTS "friendships_insert_as_requester" ON friendships;
CREATE POLICY "friendships_insert_as_requester" ON friendships
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = requester_id);

DROP POLICY IF EXISTS "friendships_update_as_addressee" ON friendships;
CREATE POLICY "friendships_update_as_addressee" ON friendships
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = addressee_id)
  WITH CHECK ((SELECT auth.uid()) = addressee_id);

DROP POLICY IF EXISTS "friendships_delete_involved" ON friendships;
CREATE POLICY "friendships_delete_involved" ON friendships
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = requester_id OR (SELECT auth.uid()) = addressee_id);

-- notifications
DROP POLICY IF EXISTS "notifications_select_own" ON notifications;
CREATE POLICY "notifications_select_own" ON notifications
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "notifications_insert_own_action" ON notifications;
CREATE POLICY "notifications_insert_own_action" ON notifications
  FOR INSERT TO authenticated
  WITH CHECK (
    (
      type IN ('like', 'comment')
      AND (SELECT auth.uid()) = actor_id
      AND (SELECT auth.uid()) <> user_id
      AND EXISTS (
        SELECT 1 FROM posts
        WHERE posts.id = notifications.post_id
          AND posts.user_id = notifications.user_id
      )
    )
    OR
    (
      type = 'friend_request'
      AND (SELECT auth.uid()) = actor_id
      AND (SELECT auth.uid()) <> user_id
      AND post_id IS NULL
      AND EXISTS (
        SELECT 1 FROM friendships
        WHERE friendships.requester_id = (SELECT auth.uid())
          AND friendships.addressee_id = notifications.user_id
          AND friendships.status = 'pending'
      )
    )
    OR
    (
      type = 'friend_accept'
      AND (SELECT auth.uid()) = actor_id
      AND (SELECT auth.uid()) <> user_id
      AND post_id IS NULL
      AND EXISTS (
        SELECT 1 FROM friendships
        WHERE friendships.requester_id = notifications.user_id
          AND friendships.addressee_id = (SELECT auth.uid())
          AND friendships.status = 'accepted'
      )
    )
  );

DROP POLICY IF EXISTS "notifications_update_own" ON notifications;
CREATE POLICY "notifications_update_own" ON notifications
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "notifications_delete_own" ON notifications;
CREATE POLICY "notifications_delete_own" ON notifications
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);
