/*
# Create products table (UserShop)

1. New Tables
- `products`
  - `id` (uuid, primary key)
  - `user_id` (uuid, not null, defaults to auth.uid(), references profiles ON DELETE CASCADE)
  - `title` (text, not null)
  - `price` (numeric(10,2), not null)
  - `description` (text, not null default '')
  - `image_url` (text, not null default '')
  - `created_at` (timestamptz, default now())

2. Security
- Enable RLS on `products`.
- Owner-scoped CRUD: authenticated users can INSERT/UPDATE/DELETE only their own products.
- SELECT is open to all authenticated users so buyers can browse any shop.
- `user_id` defaults to `auth.uid()` so client inserts without passing user_id succeed.

3. Indexes
- `idx_products_user_id` on `user_id` for profile-page queries.
- `idx_products_created_at` on `created_at DESC` for newest-first ordering.
*/

CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  price numeric(10,2) NOT NULL,
  description text NOT NULL DEFAULT '',
  image_url text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE products ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_all_products" ON products;
CREATE POLICY "select_all_products" ON products FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_own_products" ON products;
CREATE POLICY "insert_own_products" ON products FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_products" ON products;
CREATE POLICY "update_own_products" ON products FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_products" ON products;
CREATE POLICY "delete_own_products" ON products FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_products_user_id ON products(user_id);
CREATE INDEX IF NOT EXISTS idx_products_created_at ON products(created_at DESC);
