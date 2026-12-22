CREATE TABLE IF NOT EXISTS app_agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  name text NOT NULL,
  instructions text NOT NULL,
  model text,
  provider_id text REFERENCES app_providers(id) ON DELETE SET NULL,
  enabled boolean NOT NULL DEFAULT true,
  max_iterations integer NOT NULL DEFAULT 5,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT app_agents_max_iterations_check CHECK (max_iterations BETWEEN 1 AND 10)
);

CREATE TABLE IF NOT EXISTS app_agent_executions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES app_agents(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  status text NOT NULL,
  input text NOT NULL,
  output text,
  error text,
  iteration_count integer NOT NULL DEFAULT 0,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  CONSTRAINT app_agent_execution_status_check CHECK (status IN ('running', 'succeeded', 'failed', 'cancelled'))
);

CREATE TABLE IF NOT EXISTS app_sandbox_workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  name text NOT NULL,
  status text NOT NULL DEFAULT 'provisioned',
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT app_sandbox_workspace_status_check CHECK (status IN ('provisioned', 'active', 'deleted'))
);

CREATE TABLE IF NOT EXISTS app_sandbox_executions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES app_sandbox_workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  command text NOT NULL,
  status text NOT NULL,
  audit_result text,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  CONSTRAINT app_sandbox_execution_status_check CHECK (status IN ('running', 'blocked', 'cancelled', 'succeeded', 'failed'))
);

CREATE TABLE IF NOT EXISTS app_integrations (
  id text PRIMARY KEY,
  name text NOT NULL,
  category text NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  credential_ciphertext text,
  credential_label text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO app_integrations (id, name, category, enabled)
VALUES
  ('github', 'GitHub', 'developer', false),
  ('railway', 'Railway', 'developer', false),
  ('telegram', 'Telegram', 'messaging', false),
  ('discord', 'Discord', 'messaging', false),
  ('slack', 'Slack', 'messaging', false),
  ('google-drive', 'Google Drive', 'productivity', false),
  ('google-calendar', 'Google Calendar', 'productivity', false),
  ('notion', 'Notion', 'productivity', false),
  ('n8n', 'n8n', 'automation', false),
  ('make', 'Make', 'automation', false),
  ('zapier', 'Zapier', 'automation', false),
  ('ollama', 'Ollama', 'ai-media', false),
  ('comfyui', 'ComfyUI', 'ai-media', false),
  ('whisper', 'Whisper', 'ai-media', false),
  ('text-to-speech', 'Text-to-Speech', 'ai-media', false),
  ('image-generation', 'Image Generation', 'ai-media', false),
  ('web-search', 'Web Search', 'ai-media', false)
ON CONFLICT (id) DO NOTHING;
