CREATE TABLE IF NOT EXISTS app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT app_users_email_canonical CHECK (email = lower(email)),
  CONSTRAINT app_users_email_length CHECK (char_length(email) BETWEEN 3 AND 254),
  CONSTRAINT app_users_password_hash_length CHECK (char_length(password_hash) BETWEEN 80 AND 256)
);

CREATE TABLE IF NOT EXISTS app_sessions (
  token_hash char(64) PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);

ALTER TABLE app_sessions DROP CONSTRAINT IF EXISTS app_sessions_expiry_after_creation;

CREATE INDEX IF NOT EXISTS app_sessions_user_active_idx
  ON app_sessions (user_id, expires_at)
  WHERE revoked_at IS NULL;
