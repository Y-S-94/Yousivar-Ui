ALTER TABLE app_users
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'user',
  ADD COLUMN IF NOT EXISTS suspended_at timestamptz;

ALTER TABLE app_users DROP CONSTRAINT IF EXISTS app_users_role_check;
ALTER TABLE app_users ADD CONSTRAINT app_users_role_check
  CHECK (role IN ('user', 'premium', 'administrator', 'super_administrator', 'system_service'));

CREATE TABLE IF NOT EXISTS app_providers (
  id text PRIMARY KEY,
  name text NOT NULL,
  kind text NOT NULL,
  base_url text NOT NULL,
  credential_ciphertext text,
  credential_label text,
  enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT app_providers_kind_check CHECK (kind IN ('openai-compatible', 'groq', 'pollinations', 'ollama', 'local')),
  CONSTRAINT app_providers_base_url_https_check CHECK (base_url ~* '^https://')
);

CREATE TABLE IF NOT EXISTS app_models (
  id text PRIMARY KEY,
  provider_id text NOT NULL REFERENCES app_providers(id) ON DELETE CASCADE,
  name text NOT NULL,
  display_name text NOT NULL,
  context_window integer,
  streaming boolean NOT NULL DEFAULT true,
  vision boolean NOT NULL DEFAULT false,
  tools boolean NOT NULL DEFAULT false,
  enabled boolean NOT NULL DEFAULT true,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT app_models_context_window_check CHECK (context_window IS NULL OR context_window > 0)
);

CREATE INDEX IF NOT EXISTS app_models_provider_enabled_idx
  ON app_models (provider_id, enabled);

CREATE TABLE IF NOT EXISTS app_admin_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
