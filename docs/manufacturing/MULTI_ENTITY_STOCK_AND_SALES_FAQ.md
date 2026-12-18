# Multi-entity stock & branch sales (FAQ)

Telugu + English reference for **main (manufacturing) company**, **child (trading) companies**, and **retail branch** counter sales on web.

Local web: `http://localhost:3100` (after `pnpm dev:web` + `pnpm dev:api`).

---

## FAQ

### Main company vs child company?

| | Main (primary) | Child (trading) |
|---|----------------|-----------------|
| Role | Plant, packing, FG in **FACTORY** godowns | Resale in another state/GSTIN |
| Warehouse | e.g. `VH-FACTORY`, plant godowns | Auto **`{Legal name} Depot`** (`DEPOT`) + branch **outlet** store |
| GST | Manufacturing entity GSTIN | Separate GSTIN per child |

**Telugu:** Primary company factory lo FG untundi. Child company ki pratyekam Depot + branches. Rendu GSTIN madhya normal stock transfer **kadu**.

### Branch stock request — stock ekkada nundi?

1. **Branch manager** (mobile or web): outlet → **Stock request** → submit SKUs/qty.
2. **HQ** (`/manufacturing/branches/stock-requests`): approve, pick **factory lots** (TL / batch), optional vehicle/driver → dispatch.

**Same legal entity as factory:** System creates **stock transfer** factory godown → **branch outlet warehouse** (auto-approve/dispatch if enabled).

**Child company (different GSTIN):** Approve does **not** cross-GST transfer. It creates an **inter-company purchase order (IC-PO)** to the child; parent plant must **fulfill** the PO. Delivery warehouse is usually the **branch outlet** tied to the request.

**Telugu:** Same company — factory nundi branch ki transfer. Child company branch — IC-PO create, factory fulfill cheyali.

### Child DEPOT first, then branch? (requirement vs today)

**Target process**

1. Try **child DEPOT** stock for the branch request.
2. If short: **IC-PO** from parent factory → receive into **child DEPOT**.
3. **Stock transfer** DEPOT → branch outlet.
4. **Counter sale** from branch stock.

**Current product behaviour**

- HQ **Stock requests** lot picker reads **parent FACTORY** pools (not child DEPOT first).
- If child **DEPOT** already has FG, use **Stock transfers** (`/manufacturing/stock-transfers`): DEPOT → branch outlet manually until depot-first dispatch is built.

### Web lo sales ela?

| Scenario | Path |
|----------|------|
| **Branch counter** (walk-in) | `/manufacturing/branches` → outlet → **Counter sale** → open counter → bill |
| **Dealer / bulk from depot** | `/manufacturing/sales/new` — choose **child DEPOT** warehouse |
| **HQ approve requests** | `/manufacturing/branches/stock-requests` |
| **Check branch stock** | `/manufacturing/branches/{id}/stock` |
| **Check depot FG** | `/manufacturing/inventory` (filter warehouse = child Depot) |

**Telugu:** Branch sale — Branches → Counter sale. Depot nundi sale — Sales → New sale.

### Inter-company PO (no dedicated web screen yet)

API (Swagger / Postman):

- `GET /api/v1/manufacturing/org/inter-company/purchase-orders`
- `POST /api/v1/manufacturing/org/inter-company/purchase-orders`
- `POST /api/v1/manufacturing/org/inter-company/purchase-orders/:id/fulfill`

Branch stock request approve on **cross-GST** outlets auto-creates IC-PO (see request notes).

---

## Web click path: Factory → child stock → branch sale

1. **Setup → Org** — child legal entity, map plant/depot branches, create/link **retail outlet** to child entity. Confirm **Depot** warehouse on Unit finance card.
2. **Inventory (FG)** — verify FG in primary factory after packing.
3. **Into child company** — cross-GST: approve branch request (IC-PO) + plant fulfill; or manual IC-PO. Same-GST: **Stock transfer** factory → child depot.
4. **Stock transfers** — child **DEPOT** → **branch outlet** (if stock not already at branch).
5. **Branches** — outlet **Stock** → receive inbound transfer.
6. **Counter sale** — open counter, sell from branch stock (FIFO / lot picker when multiple lots).

Also shown live on:

- **Trade command center** — `/manufacturing/trade`
- **Setup → Org** — testing guide section (from API `GET .../org/testing-guide`)

---

## Related

- [BRANCH_COUNTER_MOBILE_API.md](./BRANCH_COUNTER_MOBILE_API.md) — mobile counter APIs
- Org demo: **Seed 3-unit demo** on `/manufacturing/setup/org`
