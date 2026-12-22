CREATE TABLE IF NOT EXISTS app_knowledge_bases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app_knowledge_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  knowledge_base_id uuid NOT NULL REFERENCES app_knowledge_bases(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  name text NOT NULL,
  mime_type text NOT NULL,
  status text NOT NULL DEFAULT 'uploaded',
  byte_size integer NOT NULL,
  content text,
  created_at timestamptz NOT NULL DEFAULT now(),
  indexed_at timestamptz,
  CONSTRAINT app_knowledge_document_status_check CHECK (status IN ('uploaded', 'indexing', 'indexed', 'failed'))
);

CREATE TABLE IF NOT EXISTS app_document_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES app_knowledge_documents(id) ON DELETE CASCADE,
  knowledge_base_id uuid NOT NULL REFERENCES app_knowledge_bases(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  chunk_index integer NOT NULL,
  content text NOT NULL,
  search_vector tsvector,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT app_document_chunk_index_check CHECK (chunk_index >= 0)
);

CREATE INDEX IF NOT EXISTS app_document_chunks_search_idx
  ON app_document_chunks USING GIN (search_vector);
