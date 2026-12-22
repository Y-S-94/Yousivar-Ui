ALTER TABLE app_messages
  ADD COLUMN IF NOT EXISTS edited_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE INDEX IF NOT EXISTS app_messages_visible_idx
  ON app_messages (conversation_id, created_at ASC)
  WHERE deleted_at IS NULL;
