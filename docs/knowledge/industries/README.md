# Industry business-flow knowledge (platform RAG)

Each file: `{INDUSTRY_CODE}-business-flow.md`

| Code | File |
|------|------|
| `MANUFACTURING` | `MANUFACTURING-business-flow.md` |
| `CAFE_OFFICE` | `CAFE_OFFICE-business-flow.md` |
| `ECOMMERCE` | `ECOMMERCE-business-flow.md` |

Indexed with `industry_code` = filename prefix. Manufacturing tenant JWT retrieval also loads `MANUFACTURING` + `*` platform chunks.

Tenant-specific SOPs → API `POST /knowledge/tenant/documents`, not these files.

Reload vectors after edits: `pnpm knowledge:index-platform`.
