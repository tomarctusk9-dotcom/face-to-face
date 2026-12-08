-- Create a dedicated schema for the FaceToFace Node.js backend.
-- This keeps the backend's tables separate from the existing Supabase
-- auth-integrated tables in the public schema.

CREATE SCHEMA IF NOT EXISTS facetoface_app;

SET search_path TO facetoface_app, public;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY DEFAULT (gen_random_uuid()::text),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  avatar_url TEXT NOT NULL DEFAULT '',
  cover_url TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  account_type TEXT NOT NULL DEFAULT 'adult' CHECK (account_type IN ('adult','youth')),
  is_active BOOLEAN NOT NULL DEFAULT false,
  is_admin BOOLEAN NOT NULL DEFAULT false,
  last_seen TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS youth_account_details (
  user_id TEXT PRIMARY KEY REFERENCES facetoface_app.users(id) ON DELETE CASCADE,
  birth_date DATE NOT NULL,
  guardian_name TEXT NOT NULL,
  guardian_email TEXT NOT NULL,
  guardian_phone TEXT NOT NULL,
  consent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY DEFAULT (gen_random_uuid()::text),
  user_id TEXT NOT NULL REFERENCES facetoface_app.users(id) ON DELETE CASCADE,
  content TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  video_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_posts_created_at ON facetoface_app.posts (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_user_id ON facetoface_app.posts (user_id);

CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY DEFAULT (gen_random_uuid()::text),
  user_id TEXT NOT NULL REFERENCES facetoface_app.users(id) ON DELETE CASCADE,
  post_id TEXT NOT NULL REFERENCES facetoface_app.posts(id) ON DELETE CASCADE,
  content TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_comments_post_id ON facetoface_app.comments (post_id);
CREATE INDEX IF NOT EXISTS idx_comments_created_at ON facetoface_app.comments (created_at);

CREATE TABLE IF NOT EXISTS likes (
  id TEXT PRIMARY KEY DEFAULT (gen_random_uuid()::text),
  user_id TEXT NOT NULL REFERENCES facetoface_app.users(id) ON DELETE CASCADE,
  post_id TEXT NOT NULL REFERENCES facetoface_app.posts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, post_id)
);
CREATE INDEX IF NOT EXISTS idx_likes_post_id ON facetoface_app.likes (post_id);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY DEFAULT (gen_random_uuid()::text),
  user_id TEXT NOT NULL REFERENCES facetoface_app.users(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES facetoface_app.users(id) ON DELETE CASCADE,
  post_id TEXT REFERENCES facetoface_app.posts(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'like',
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON facetoface_app.notifications (user_id);

CREATE TABLE IF NOT EXISTS friendships (
  id TEXT PRIMARY KEY DEFAULT (gen_random_uuid()::text),
  requester_id TEXT NOT NULL REFERENCES facetoface_app.users(id) ON DELETE CASCADE,
  addressee_id TEXT NOT NULL REFERENCES facetoface_app.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (requester_id, addressee_id)
);
CREATE INDEX IF NOT EXISTS idx_friendships_requester ON facetoface_app.friendships (requester_id);
CREATE INDEX IF NOT EXISTS idx_friendships_addressee ON facetoface_app.friendships (addressee_id);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY DEFAULT (gen_random_uuid()::text),
  user_id TEXT NOT NULL REFERENCES facetoface_app.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  price NUMERIC(10,2) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_products_user_id ON facetoface_app.products (user_id);
CREATE INDEX IF NOT EXISTS idx_products_created_at ON facetoface_app.products (created_at DESC);

CREATE TABLE IF NOT EXISTS product_likes (
  id TEXT PRIMARY KEY DEFAULT (gen_random_uuid()::text),
  product_id TEXT NOT NULL REFERENCES facetoface_app.products(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES facetoface_app.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (product_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_product_likes_product ON facetoface_app.product_likes (product_id);

CREATE TABLE IF NOT EXISTS product_comments (
  id TEXT PRIMARY KEY DEFAULT (gen_random_uuid()::text),
  product_id TEXT NOT NULL REFERENCES facetoface_app.products(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES facetoface_app.users(id) ON DELETE CASCADE,
  content TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_product_comments_product ON facetoface_app.product_comments (product_id);

CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY DEFAULT (gen_random_uuid()::text),
  user1_id TEXT NOT NULL REFERENCES facetoface_app.users(id) ON DELETE CASCADE,
  user2_id TEXT NOT NULL REFERENCES facetoface_app.users(id) ON DELETE CASCADE,
  product_id TEXT REFERENCES facetoface_app.products(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user1_id, user2_id, product_id)
);
CREATE INDEX IF NOT EXISTS idx_conversations_user1 ON facetoface_app.conversations (user1_id);
CREATE INDEX IF NOT EXISTS idx_conversations_user2 ON facetoface_app.conversations (user2_id);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY DEFAULT (gen_random_uuid()::text),
  conversation_id TEXT NOT NULL REFERENCES facetoface_app.conversations(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES facetoface_app.users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON facetoface_app.messages (conversation_id);
CREATE INDEX IF NOT EXISTS idx_messages_created_at ON facetoface_app.messages (created_at);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY DEFAULT (gen_random_uuid()::text),
  reporter_id TEXT NOT NULL REFERENCES facetoface_app.users(id) ON DELETE CASCADE,
  post_id TEXT NOT NULL REFERENCES facetoface_app.posts(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (reporter_id, post_id)
);
CREATE INDEX IF NOT EXISTS idx_reports_status ON facetoface_app.reports (status);
CREATE INDEX IF NOT EXISTS idx_reports_post_id ON facetoface_app.reports (post_id);

RESET search_path;