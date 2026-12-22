CREATE TABLE IF NOT EXISTS app_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'New conversation',
  model text,
  system_prompt text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT app_conversations_title_length CHECK (char_length(title) BETWEEN 1 AND 200)
);

CREATE INDEX IF NOT EXISTS app_conversations_owner_updated_idx
  ON app_conversations (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS app_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES app_conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  role text NOT NULL,
  content text NOT NULL,
  model text,
  prompt_tokens integer,
  completion_tokens integer,
  total_tokens integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT app_messages_role_check CHECK (role IN ('system', 'user', 'assistant')),
  CONSTRAINT app_messages_content_length CHECK (char_length(content) <= 1000000),
  CONSTRAINT app_messages_token_counts_check
    CHECK (
      (prompt_tokens IS NULL OR prompt_tokens >= 0)
      AND (completion_tokens IS NULL OR completion_tokens >= 0)
      AND (total_tokens IS NULL OR total_tokens >= 0)
    )
);

CREATE INDEX IF NOT EXISTS app_messages_conversation_created_idx
  ON app_messages (conversation_id, created_at ASC);

CREATE INDEX IF NOT EXISTS app_messages_owner_idx
  ON app_messages (user_id, created_at DESC);
