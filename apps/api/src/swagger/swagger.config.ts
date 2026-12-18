import { DocumentBuilder } from '@nestjs/swagger';

export function buildSwaggerDocument() {
  return new DocumentBuilder()
    .setTitle('Gumasta AI ERP API')
    .setDescription(
      `Enterprise Multi-Tenant AI ERP Platform — **React Native Tenant App** integration guide.

**Base URL:** \`http://localhost:3000/api/v1\`  
**Swagger:** \`http://localhost:3000/swagger\`  
**OpenAPI JSON:** \`/swagger-json\` (import to Postman/Insomnia)  
**Mobile integration guide:** \`docs/mobile-integration-guide.md\`  
**Postman collection:** \`docs/postman/Gumasta-Mobile-API.postman_collection.json\`  
**AI Service:** \`http://localhost:8000\` (must run separately)

---

## Demo Login (Distributor Tenant)

\`\`\`
POST /auth/login/mobile
{ "mobile": "9100100001", "mpin": "1001" }
\`\`\`

## Demo Login (Spa & Salon — GlowSpa)

\`\`\`
POST /salon/auth/login
{ "mobile": "9000099999", "mpin": "2468" }
\`\`\`

Copy \`data.tokens.accessToken\` or \`data.token\` → Swagger **Authorize** → paste token.

---

## Headers

| Header | When |
|--------|------|
| \`Authorization: Bearer <token>\` | All protected APIs |
| \`x-tenant-id: <uuid>\` | Platform admin acting on a tenant only |

Tenant users: \`tenantId\` comes from JWT — no header needed.

---

## Tenant App Screen → API Map

| Screen | APIs |
|--------|------|
| Login | \`POST /auth/login/mobile\` |
| Home dashboard | \`GET /auth/profile\`, \`GET /inventory/stock/summary\` |
| Items list | \`GET /tenant-catalog/items\` |
| Import item | \`GET /catalog/global-products/search\` → \`POST /tenant-catalog/items/import\` |
| Barcode scan | \`GET /tenant-catalog/items/barcode/:barcode\` |
| MRP update | \`PUT /tenant-catalog/items/:id/variants/:variantId\` |
| Opening stock | \`POST /inventory/opening-stock\` |
| Stock list | \`GET /inventory/stock\` |
| Branch stock summary | \`GET /inventory/stock/summary\` |
| Stock ledger | \`GET /inventory/stock-ledger\` |
| Partners | \`GET /partners\` |
| Scan bill (OCR) | \`POST /ai/ocr/raw-text\` (live) → \`POST /ai/purchase/scan-invoice\` → \`POST /purchases\` |
| Voice bill | \`POST /ai/voice/transcribe\` → \`POST /ai/sales/voice-invoice\` → \`POST /sales/invoices\` |
| Save purchase | \`POST /purchases\` |
| Offline catalog | \`GET /tenant-catalog/billing-index?since=\` |
| Customer picker | \`GET /partners?search=&type=CUSTOMER&picker=true\` |
| Fast items | \`GET /sales/fast-movers?limit=20&days=30\` |
| Ask AI | \`POST /ai/assistant/ask\` |
| **Spa & Salon login** | \`POST /salon/auth/login\` |
| Salon dashboard | \`GET /salon/dashboard\` |
| Service menu | \`GET /salon/services\` |
| Day calendar | \`GET /salon/appointments?from=\` |
| Book / walk-in | \`POST /salon/appointments\` |
| GST checkout | \`POST /salon/invoices\` |
| Customer CMS | \`GET /salon/clients\`, \`GET /salon/clients/:id\` |
| Business insights | \`GET /salon/insights\` |
| Public booking config | \`GET /salon/public/config?slug=\` |

---

## Still Coming

- WhatsApp OTP login
- \`POST /ai/voice/qty-only\` — line qty mic shortcut
- \`POST /ai/purchase/voice-invoice\`
- Media upload (Bunny/MinIO)
`,
    )
    .setVersion('1.0')
    .addBearerAuth()
    .addApiKey({ type: 'apiKey', name: 'x-tenant-id', in: 'header' }, 'tenant-id')
    .addTag('Auth', 'Login, refresh, profile, MPIN')
    .addTag('Tenant Catalog', 'Tenant items — create, import, variants, MRP')
    .addTag('Inventory', 'Opening stock, balances, branch summary, ledger')
    .addTag('Sales', 'Sales invoices — save voice/barcode/counter bills, fast movers')
    .addTag('Purchases', 'Purchase invoices — save OCR/manual purchase, stock IN')
    .addTag('Global Product Catalog', 'Platform catalog — search & import source')
    .addTag('Categories', 'Industry-wise category trees')
    .addTag('Business Partners', 'Customers, vendors, dues, credit')
    .addTag('Routes', 'Sales routes')
    .addTag('Warehouses', 'Tenant warehouses')
    .addTag('Branches', 'Tenant branches')
    .addTag('Business Units', 'Tenant business units')
    .addTag('Brands', 'Master brands')
    .addTag('UOM', 'Units of measure')
    .addTag('GST', 'GST rates')
    .addTag('HSN', 'HSN codes')
    .addTag('SAC', 'SAC codes — service GST (Spa & Salon)')
    .addTag(
      'Salon',
      'Spa & Salon vertical — services, appointments, GST billing, customer CMS, packages. React Native ready.',
    )
    .addTag('Territories', 'State → District → Mandal')
    .addTag('Tenants', 'Platform tenant management')
    .addTag('Industries', 'Industry master')
    .addTag('Subscriptions', 'Plans & billing')
    .addTag('RBAC', 'Roles & permissions')
    .addTag('Health', 'Health checks')
    .build();
}
