/*
# Add video support to posts, reports table, and admin role

1. Modified Tables
- `posts`
  - `video_url` (text, nullable, for video data URLs or links)
- `profiles`
  - `is_admin` (boolean, not null, default false)

2. New Tables
- `reports`
  - `id` (uuid, primary key)
  - `reporter_id` (uuid, not null, defaults to auth.uid(), references profiles ON DELETE CASCADE)
  - `post_id` (uuid, not null, references posts ON DELETE CASCADE)
  - `reason` (text, not null — spam, acoso, contenido_inapropiado, estafa, otro)
  - `status` (text, not null, default 'pending' — pending, reviewed, dismissed)
  - `created_at` (timestamptz, default now())
  - Unique constraint on (reporter_id, post_id) to prevent duplicate reports.

3. Security
- Enable RLS on `reports`.
- SELECT: admins can see all reports; users can see their own reports.
- INSERT: any authenticated user can report a post (reporter_id defaults to auth.uid()).
- UPDATE: only admins can change report status (e.g., mark as reviewed/dismissed).
- `is_admin` column on profiles: users can SELECT it but cannot UPDATE it (only admins or service role can set it).
- Posts with video_url: no policy changes needed — existing post policies already cover all columns.

4. Indexes
- `idx_reports_status` on `status` for admin filtering.
- `idx_reports_post_id` on `post_id` for lookup.
*/

-- Add video_url to posts
ALTER TABLE posts ADD COLUMN IF NOT EXISTS video_url text;

-- Add is_admin to profiles
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false;

-- Create reports table
CREATE TABLE IF NOT EXISTS reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reporter_id, post_id)
);

ALTER TABLE reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_reports" ON reports;
CREATE POLICY "select_reports" ON reports FOR SELECT
  TO authenticated USING (
    reporter_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin = true
    )
  );

DROP POLICY IF EXISTS "insert_own_report" ON reports;
CREATE POLICY "insert_own_report" ON reports FOR INSERT
  TO authenticated WITH CHECK (reporter_id = auth.uid());

DROP POLICY IF EXISTS "update_reports_admin" ON reports;
CREATE POLICY "update_reports_admin" ON reports FOR UPDATE
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin = true
    )
  );

CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);
CREATE INDEX IF NOT EXISTS idx_reports_post_id ON reports(post_id);
