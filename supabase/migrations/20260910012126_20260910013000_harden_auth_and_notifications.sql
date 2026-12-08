/*
# Harden auth trigger and notification writes

1. Purpose
- Secure the existing profile-creation trigger without changing its behavior.
- Ensure notification rows can only be created by the acting user for the owner of the referenced post.

2. Modified database objects
- `public.handle_new_user()` keeps its existing trigger behavior and receives an explicit search path.
- `notifications` keeps all existing columns and rows; only its INSERT policy and UPDATE column privileges are tightened.

3. Security changes
- Revoke direct RPC execution of the internal profile trigger from `anon` and `authenticated`.
- Set the trigger function search path to `public, pg_temp`.
- Require notification `actor_id` to match `auth.uid()`.
- Require the recipient to own the referenced post and prevent self-notifications.
- Allow signed-in users to update only the `read` column on their own notifications.

4. Data safety notes
- No tables, columns, rows, or data are deleted.
- The existing client notification inserts remain supported because they provide `user_id`, `actor_id`, `post_id`, and `type`.
*/

ALTER FUNCTION public.handle_new_user() SET search_path = public, pg_temp;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated;

DROP POLICY IF EXISTS "notifications_insert_any" ON public.notifications;
CREATE POLICY "notifications_insert_own_action"
ON public.notifications
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = actor_id
  AND auth.uid() <> user_id
  AND EXISTS (
    SELECT 1
    FROM public.posts
    WHERE posts.id = notifications.post_id
      AND posts.user_id = notifications.user_id
  )
);

REVOKE UPDATE ON public.notifications FROM authenticated;
GRANT UPDATE (read) ON public.notifications TO authenticated;
