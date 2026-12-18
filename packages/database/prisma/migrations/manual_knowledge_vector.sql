-- Gumasta knowledge: platform + tenant RAG chunks (pgvector) + fine-tune dataset rows.
-- Apply: pnpm --filter @gumasta/database db:migrate-knowledge
-- Requires PostgreSQL with pgvector (Docker gumasta-postgres image or apt install postgresql-16-pgvector).

CREATE SCHEMA IF NOT EXISTS knowledge;

CREATE EXTENSION IF NOT EXISTS vector;

DO $$ BEGIN
  CREATE TYPE knowledge.knowledge_scope AS ENUM ('PLATFORM', 'TENANT');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE knowledge.training_example_status AS ENUM (
    'DRAFT',
    'REVIEWED',
    'APPROVED_EXPORT',
    'REJECTED'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS knowledge.documents (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope           knowledge.knowledge_scope NOT NULL,
  industry_code   VARCHAR(50) NOT NULL DEFAULT '*',
  tenant_id       UUID,
  title           VARCHAR(255) NOT NULL,
  source_kind     VARCHAR(50) NOT NULL,
  source_key      VARCHAR(500) NOT NULL,
  lang            VARCHAR(10) NOT NULL DEFAULT 'en',
  version_tag     VARCHAR(80),
  metadata        JSONB,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ,
  CONSTRAINT documents_tenant_scope_chk CHECK (
    (scope = 'PLATFORM' AND tenant_id IS NULL)
    OR (scope = 'TENANT' AND tenant_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS documents_source_uidx
  ON knowledge.documents (scope, COALESCE(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid), source_key)
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS knowledge.chunks (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id     UUID NOT NULL REFERENCES knowledge.documents (id) ON DELETE CASCADE,
  scope           knowledge.knowledge_scope NOT NULL,
  industry_code   VARCHAR(50) NOT NULL,
  tenant_id       UUID,
  chunk_index     INT NOT NULL DEFAULT 0,
  content         TEXT NOT NULL,
  token_estimate  INT,
  metric_hint     VARCHAR(50),
  phrases         TEXT,
  embedding       vector(1536),
  embedding_model VARCHAR(80),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chunks_document_idx ON knowledge.chunks (document_id);
CREATE INDEX IF NOT EXISTS chunks_scope_tenant_idx ON knowledge.chunks (scope, tenant_id) WHERE tenant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS chunks_scope_industry_idx ON knowledge.chunks (scope, industry_code) WHERE scope = 'PLATFORM';

-- IVFFlat needs rows; create after first index run. Script may run: CREATE INDEX ... WITH (lists = 100)
-- CREATE INDEX IF NOT EXISTS chunks_embedding_ivfflat ON knowledge.chunks
--   USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

CREATE TABLE IF NOT EXISTS knowledge.training_examples (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             UUID,
  industry_code         VARCHAR(50) NOT NULL,
  surface               VARCHAR(50) NOT NULL DEFAULT 'manufacturing_agent',
  status                knowledge.training_example_status NOT NULL DEFAULT 'DRAFT',
  messages              JSONB NOT NULL,
  tool_calls            JSONB,
  quality_score         SMALLINT,
  anonymized            BOOLEAN NOT NULL DEFAULT false,
  source_session_id     VARCHAR(120),
  source_user_id        UUID,
  notes                 TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS training_examples_export_idx
  ON knowledge.training_examples (industry_code, status, anonymized)
  WHERE status = 'APPROVED_EXPORT' AND anonymized = true;
