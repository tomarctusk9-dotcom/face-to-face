ALTER TABLE facetoface_app.users ADD COLUMN IF NOT EXISTS is_private BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE facetoface_app.users ADD COLUMN IF NOT EXISTS premium_subscription TEXT NOT NULL DEFAULT 'none' CHECK (premium_subscription IN ('none','community','merchant'));
ALTER TABLE facetoface_app.users ADD COLUMN IF NOT EXISTS premium_subscribed_at TIMESTAMPTZ;
