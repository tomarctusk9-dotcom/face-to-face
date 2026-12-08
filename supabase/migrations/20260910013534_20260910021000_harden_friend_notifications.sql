/*
# Harden friend notification integrity

1. Purpose
- Ensure friend-related notifications can only be inserted when the matching friendship state exists.

2. Modified objects
- `public.notifications` INSERT policy is replaced with relationship-aware checks.

3. Security changes
- `friend_request` notifications require a pending friendship where the authenticated actor is the requester and the recipient is the addressee.
- `friend_accept` notifications require an accepted friendship where the authenticated actor is the addressee and the recipient is the requester.
- Existing like and comment notification rules remain unchanged.

4. Data safety
- No rows, tables, or columns are deleted or changed.
*/

DROP POLICY IF EXISTS "notifications_insert_own_action" ON public.notifications;
CREATE POLICY "notifications_insert_own_action"
ON public.notifications
FOR INSERT
TO authenticated
WITH CHECK (
  (
    type IN ('like', 'comment')
    AND auth.uid() = actor_id
    AND auth.uid() <> user_id
    AND EXISTS (
      SELECT 1
      FROM public.posts
      WHERE posts.id = notifications.post_id
        AND posts.user_id = notifications.user_id
    )
  )
  OR
  (
    type = 'friend_request'
    AND auth.uid() = actor_id
    AND auth.uid() <> user_id
    AND post_id IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.friendships
      WHERE friendships.requester_id = auth.uid()
        AND friendships.addressee_id = notifications.user_id
        AND friendships.status = 'pending'
    )
  )
  OR
  (
    type = 'friend_accept'
    AND auth.uid() = actor_id
    AND auth.uid() <> user_id
    AND post_id IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.friendships
      WHERE friendships.requester_id = notifications.user_id
        AND friendships.addressee_id = auth.uid()
        AND friendships.status = 'accepted'
    )
  )
);
