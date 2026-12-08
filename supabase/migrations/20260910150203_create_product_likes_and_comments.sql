/*
# Create product_likes and product_comments tables

1. New Tables
- `product_likes`
  - `id` (uuid, primary key)
  - `product_id` (uuid, not null, references products ON DELETE CASCADE)
  - `user_id` (uuid, not null, defaults to auth.uid(), references profiles ON DELETE CASCADE)
  - `created_at` (timestamptz, default now())
  - Unique constraint on (product_id, user_id) to prevent duplicate likes.

- `product_comments`
  - `id` (uuid, primary key)
  - `product_id` (uuid, not null, references products ON DELETE CASCADE)
  - `user_id` (uuid, not null, defaults to auth.uid(), references profiles ON DELETE CASCADE)
  - `content` (text, not null)
  - `created_at` (timestamptz, default now())

2. Security
- Enable RLS on both tables.
- SELECT is open to all authenticated users (buyers can see likes and comments).
- INSERT/DELETE are owner-scoped: users can only like/comment for themselves and delete their own.
- `user_id` defaults to `auth.uid()` so client inserts without passing user_id succeed.

3. Indexes
- `idx_product_likes_product_id` on `product_id` for counting likes per product.
- `idx_product_comments_product_id` on `product_id` for fetching comments per product.
*/

CREATE TABLE IF NOT EXISTS product_likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, user_id)
);

ALTER TABLE product_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_all_product_likes" ON product_likes;
CREATE POLICY "select_all_product_likes" ON product_likes FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_own_product_like" ON product_likes;
CREATE POLICY "insert_own_product_like" ON product_likes FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_product_like" ON product_likes;
CREATE POLICY "delete_own_product_like" ON product_likes FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_product_likes_product_id ON product_likes(product_id);

CREATE TABLE IF NOT EXISTS product_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE product_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_all_product_comments" ON product_comments;
CREATE POLICY "select_all_product_comments" ON product_comments FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_own_product_comment" ON product_comments;
CREATE POLICY "insert_own_product_comment" ON product_comments FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_product_comment" ON product_comments;
CREATE POLICY "delete_own_product_comment" ON product_comments FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_product_comments_product_id ON product_comments(product_id);
