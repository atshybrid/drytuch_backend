# Gumasta — industry + tenant vector knowledge & training dataset

## Storage layout (`knowledge` schema)

| Table | Purpose |
|-------|---------|
| `documents` | One file / SOP / agent corpus entry (stable `source_key`) |
| `chunks` | Text chunks + `embedding vector(1536)` + optional `metric_hint` |
| `training_examples` | Chat transcripts for future fine-tune (JSON `messages`, export gate) |

### Scopes

- **PLATFORM** — `tenant_id` NULL, `industry_code` = `MANUFACTURING` \| `CAFE_OFFICE` \| `*` (all)
- **TENANT** — `tenant_id` required; only that tenant’s RAG retrieval

Retrieval rule (always):

```text
(platform AND industry in {tenantIndustry, '*'})
OR (tenant AND tenant_id = JWT tenant)
```

Live balances / bills → **API tools**, not vectors.

## Commands

```bash
# 1) DB extension + tables (local Docker or prod once)
pnpm db:migrate-knowledge

# 2) Index repo rules + docs + manufacturing agent glossary (needs OPENAI_API_KEY)
pnpm knowledge:index-platform

# 3) Export anonymized approved rows → JSONL for fine-tune
pnpm knowledge:export-training -- --industry MANUFACTURING --out ./exports/mfg-train.jsonl
```

## Tenant SOP upload (API)

`POST /api/v1/knowledge/tenant/documents` — markdown body, title, optional `lang`.

`POST /api/v1/knowledge/training/examples` — record agent Q&A (draft).

`PATCH /api/v1/knowledge/training/examples/:id` — owner marks `APPROVED_EXPORT` + `anonymized=true`.

## Industry map (platform index)

**Canonical business flow (write here first):** `docs/knowledge/industries/{CODE}-business-flow.md`  
Example: `MANUFACTURING-business-flow.md` → full ERP flow for that industry; indexed with exact `industry_code`.

| Path pattern | `industry_code` |
|--------------|-----------------|
| `docs/knowledge/industries/MANUFACTURING-business-flow.md` | `MANUFACTURING` |
| `.cursor/rules/*manufacturing*`, `*mfg*`, `docs/manufacturing/**` | `MANUFACTURING` |
| `.cursor/rules/*cafe*`, `docs/cafe/**` | `CAFE_OFFICE` |
| `.cursor/rules/*hivery*`, mobile POS/biller rules | `MANUFACTURING` or `*` |
| `AGENTS.md`, `gumasta-local-database`, `platform-mobile` | `*` |

Manufacturing tenant chat/search retrieves: **MANUFACTURING** platform chunks + **\*** + **tenant SOP** (if any).

## Environment

| Variable | Default |
|----------|---------|
| `OPENAI_API_KEY` | required for embeddings |
| `KNOWLEDGE_EMBEDDING_MODEL` | `text-embedding-3-small` |
| `KNOWLEDGE_VECTOR_ENABLED` | `true` in API for hybrid RAG |

## Fine-tune flow (later)

1. Collect `training_examples` from agent + synthetic platform Q&A.
2. Tenant admin reviews → `APPROVED_EXPORT` + `anonymized`.
3. `knowledge:export-training` → OpenAI / HF JSONL.
4. Train adapter; keep **RAG + tools** as source of truth for numbers.
