# Gumasta — React Native Tenant App (Spoon-Feeding Guide)

**Base URL:** `http://localhost:3000/api/v1`  
**Swagger:** http://localhost:3000/swagger  
**AI Service:** `http://localhost:8000` (backend team runs separately)

---

## Step 0 — Install & Setup

```bash
# Backend must be running
npm run dev          # API on :3000

# AI service (for OCR / voice / assistant)
cd apps/ai-service && source .venv/bin/activate
uvicorn main:app --reload --port 8000

# One-time: seed AI permissions + re-login
pnpm db:seed
```

---

## Step 1 — API Client Setup (copy-paste)

```typescript
// src/api/client.ts
import * as SecureStore from 'expo-secure-store';

const API_BASE = 'http://localhost:3000/api/v1'; // Android emulator: 10.0.2.2:3000

type ApiOptions = {
  method?: string;
  body?: unknown;
  token?: string | null;
  tenantId?: string;
  isFormData?: boolean;
};

export async function api<T>(path: string, opts: ApiOptions = {}): Promise<T> {
  const token = opts.token ?? (await SecureStore.getItemAsync('access_token'));

  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (opts.tenantId) headers['x-tenant-id'] = opts.tenantId;
  if (!opts.isFormData) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${API_BASE}${path}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.isFormData
      ? (opts.body as FormData)
      : opts.body
        ? JSON.stringify(opts.body)
        : undefined,
  });

  const json = await res.json();
  if (!res.ok) throw new Error(json?.message ?? json?.error ?? 'API error');
  return json.data ?? json;
}

/** Standard wrapper: { success, message, data } */
export function unwrap<T>(response: { data?: T } | T): T {
  if (response && typeof response === 'object' && 'data' in response) {
    return (response as { data: T }).data;
  }
  return response as T;
}
```

---

## Step 2 — Login Flow

### Screen: Login (Mobile + MPIN)

```
┌─────────────────────────┐
│   📱 9100100001         │
│   ● ● ● ●  MPIN: 1001   │
│   [      Login      ]   │
└─────────────────────────┘
```

### API

```
POST /auth/login/mobile
```

**Request:**
```json
{ "mobile": "9100100001", "mpin": "1001" }
```

**Response structure:**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": {
      "id": "uuid",
      "mobile": "9100100001",
      "userType": "TENANT",
      "tenantId": "uuid",
      "permissions": ["catalog.tenant-product.read", "ai.ocr.use", ...]
    },
    "tokens": {
      "accessToken": "eyJ...",
      "refreshToken": "eyJ...",
      "expiresIn": 900
    }
  }
}
```

### Code

```typescript
// src/api/auth.ts
import * as SecureStore from 'expo-secure-store';
import { api, unwrap } from './client';

export async function loginMobile(mobile: string, mpin: string) {
  const res = await api<{ message: string; data: { user: any; tokens: any } }>(
    '/auth/login/mobile',
    { method: 'POST', body: { mobile, mpin }, token: null },
  );
  const { user, tokens } = unwrap(res);
  await SecureStore.setItemAsync('access_token', tokens.accessToken);
  await SecureStore.setItemAsync('refresh_token', tokens.refreshToken);
  return user;
}

export async function getProfile() {
  return api('/auth/profile');
}
```

### Demo accounts

| Role | Mobile | MPIN |
|------|--------|------|
| Distributor | 9100100001 | 1001 |
| Trader | 9100100002 | 1002 |
| Super Admin | 8282868389 | 1947 |

---

## Step 3 — Home Dashboard

### APIs to call on mount

```typescript
const [profile, stockSummary] = await Promise.all([
  api('/auth/profile'),
  api('/inventory/stock/summary'),
]);
```

### `GET /inventory/stock/summary` — Branch-wise stock

**Response:**
```json
[
  {
    "branchId": "uuid",
    "branchName": "Main Shop",
    "branchCode": "MAIN",
    "warehouseCount": 1,
    "stockLineCount": 45,
    "totalQuantity": 12400,
    "warehouses": [
      {
        "id": "uuid",
        "name": "Main Godown",
        "code": "MAIN-WH",
        "stockLines": 45,
        "totalQuantity": 12400
      }
    ]
  }
]
```

### UI

```
┌─ Home ──────────────────────────────┐
│  Welcome, Distributor Admin         │
│                                     │
│  ┌─────────┐  ┌─────────┐          │
│  │ Stock   │  │ Items   │          │
│  │ 12,400  │  │   45    │          │
│  └─────────┘  └─────────┘          │
│                                     │
│  Branch: Main Shop — 12,400 pcs    │
│                                     │
│  [📷 Scan Bill] [🎤 Voice Bill]    │
│  [💬 Ask AI]    [📦 Stock]         │
└─────────────────────────────────────┘
```

---

## Step 4 — Tenant Catalog (Items)

### 4a. List items

```
GET /tenant-catalog/items?page=1&limit=20&search=salt
```

**Permission:** `catalog.tenant-product.read`

### 4b. Import from global catalog

**Step 1 — Search:**
```
GET /catalog/global-products/search?q=tata+salt&industryCode=DISTRIBUTOR
```

**Step 2 — Import:**
```
POST /tenant-catalog/items/import
```
```json
{
  "globalProductId": "uuid",
  "code": "TATA-SALT",
  "globalVariantIds": ["variant-uuid-1"]
}
```

### 4c. Barcode scan (billing / stock)

```
GET /tenant-catalog/items/barcode/8901030865099
```

**Response key fields:**
```json
{
  "variant": { "id", "mrp", "sellingPrice", "barcode" },
  "scannedAsCarton": false,
  "effectiveQuantityMultiplier": 1
}
```

### 4d. MRP Update (NEW)

```
PUT /tenant-catalog/items/{productId}/variants/{variantId}
```
```json
{ "mrp": 45, "sellingPrice": 42 }
```

**Permission:** `catalog.tenant-product.update`

```typescript
export function updateVariantMrp(productId: string, variantId: string, mrp: number, sellingPrice: number) {
  return api(`/tenant-catalog/items/${productId}/variants/${variantId}`, {
    method: 'PUT',
    body: { mrp, sellingPrice },
  });
}
```

### 4e. First-time manual item create (RN flow)

Use this when tenant has **no items yet** and user taps **Add Item** (not import).

#### Screen flow

```
Login → Home → Catalog → [+ Add Item]
  → Step 1: Load dropdowns (one API)
  → Step 2: Pick category → load extra fields (Agri only)
  → Step 3: Fill item + variant + MRP
  → Step 4: POST create
```

#### Step 1 — Load all dropdowns (single call)

```
GET /tenant-catalog/lookups
```

**Permission:** `catalog.tenant-product.read` (+ master read perms in TENANT_ADMIN)

**Response:**
```json
{
  "brands": [{ "id": "uuid", "code": "UPL", "name": "UPL" }],
  "gstRates": [{ "id": "uuid", "code": "GST18", "percentage": 18 }],
  "uoms": [{ "id": "uuid", "code": "ML", "name": "Millilitre", "symbol": "ml", "type": "VOLUME" }],
  "categories": [
    {
      "id": "uuid",
      "code": "AGRI_INPUTS",
      "name": "Agri Inputs",
      "children": [
        { "id": "uuid", "code": "PESTICIDES", "name": "Pesticides", "children": [] }
      ]
    }
  ]
}
```

**Or call masters separately:**

| Dropdown | API |
|----------|-----|
| Brand | `GET /master/brands?page=1&limit=50` |
| GST | `GET /master/gst?page=1&limit=50` |
| Base UOM | `GET /master/uom?page=1&limit=50` |
| Category tree | `GET /master/categories/tree` |

#### Step 2 — Category extra fields (Agri: seeds / pesticides / fertilizers)

When user picks a category (e.g. Pesticides), fetch dynamic form schema:

```
GET /master/categories/{categoryId}/attribute-fields
```

**Example response (Pesticides):**
```json
{
  "categoryId": "uuid",
  "categoryCode": "PESTICIDES",
  "categoryName": "Pesticides",
  "fields": [
    { "code": "technicalName", "name": "Technical Name", "fieldType": "TEXT", "isRequired": true },
    { "code": "chemicalComposition", "name": "Chemical Composition", "fieldType": "TEXT" },
    { "code": "targetCrop", "name": "Target Crop", "fieldType": "TEXT" }
  ]
}
```

Render these fields dynamically in RN. Store values in `attributes` on create.

#### Step 3 — Create item + first variant

```
POST /tenant-catalog/items
```

**Agri example (Coragen pesticide):**
```json
{
  "code": "CORAGEN-60ML",
  "name": "Coragen 60ml",
  "brandId": "upl-brand-uuid",
  "categoryId": "pesticides-category-uuid",
  "gstRateId": "gst18-uuid",
  "hsnId": "hsn-38089199-uuid",
  "searchAliases": ["Chlorantraniliprole 18.5% SC"],
  "attributes": {
    "technicalName": "Chlorantraniliprole 18.5% SC",
    "chemicalComposition": "Chlorantraniliprole 18.5%",
    "targetCrop": "Cotton, Rice"
  },
  "variants": [
    {
      "variantName": "60ml",
      "barcode": "8901234567890",
      "baseUomId": "ml-uom-uuid",
      "netQuantity": 60,
      "mrp": 850,
      "sellingPrice": 780
    }
  ]
}
```

**Distributor example (Tata Salt):**
```json
{
  "code": "TATA-SALT-1KG",
  "name": "Tata Salt 1kg",
  "brandId": "tata-brand-uuid",
  "categoryId": "salt-category-uuid",
  "gstRateId": "gst5-uuid",
  "variants": [
    {
      "variantName": "1kg",
      "barcode": "8901030865099",
      "baseUomId": "kg-uom-uuid",
      "netQuantity": 1,
      "mrp": 28,
      "sellingPrice": 26
    }
  ]
}
```

**Permission:** `catalog.tenant-product.create`

```typescript
// RN helper
export async function loadItemCreateLookups() {
  return api('/tenant-catalog/lookups');
}

export async function loadCategoryFields(categoryId: string) {
  return api(`/master/categories/${categoryId}/attribute-fields`);
}

export async function createTenantItem(body: object) {
  return api('/tenant-catalog/items', { method: 'POST', body });
}
```

#### Search by technical name

After create, billing search finds items by name, code, barcode, `searchAliases`, or `attributes.technicalName`:

```
GET /tenant-catalog/items?search=Chlorantraniliprole
```

### 4f. Boutique customer measurements (on partner, NOT item)

For boutique tenants, store body measurements on the **customer** (`BusinessPartner`), not on items.

```
POST /partners
```
```json
{
  "legalName": "Priya Sharma",
  "displayName": "Priya",
  "mobile": "9876543210",
  "roles": ["CUSTOMER"],
  "customProfile": {
    "measurements": {
      "chest": 38,
      "waist": 32,
      "hip": 36,
      "shoulder": 16,
      "neck": 14,
      "sleeve": 24
    }
  }
}
```

On repeat visit, search by mobile loads measurements automatically:

```
GET /partners?search=9876543210
```

---

## Step 5 — Inventory / Stock

### 5a. Opening stock

```
POST /inventory/opening-stock
```
```json
{
  "warehouseId": "uuid",
  "entryDate": "2026-04-01",
  "lines": [
    {
      "tenantProductVariantId": "uuid",
      "quantity": 5,
      "quantityUom": "CARTON",
      "unitCost": 120
    }
  ]
}
```

`quantityUom: "CARTON"` → backend multiplies by `unitsPerCarton`.

### 5b. Stock list (warehouse detail)

```
GET /inventory/stock?warehouseId={uuid}&page=1&limit=50&search=salt
```

**Response item:**
```json
{
  "quantityOnHand": 500,
  "cartonQuantity": 5,
  "tenantProductVariant": {
    "variantName": "1kg",
    "mrp": 28,
    "sellingPrice": 25,
    "tenantProduct": { "name": "Tata Salt" }
  }
}
```

### 5c. Stock ledger

```
GET /inventory/stock-ledger?warehouseId={uuid}&fromDate=2026-04-01&toDate=2026-04-30
```

---

## Step 6 — AI: Invoice OCR → Purchase Draft

### Screen flow

```
Camera/Gallery → Upload → Loading → Draft screen → Edit → Save (future)
```

### API

```
POST /ai/purchase/scan-invoice
Content-Type: multipart/form-data
Field: file (image/jpeg or image/png)
```

**Permission:** `ai.ocr.use`

### React Native code

```typescript
import * as ImagePicker from 'expo-image-picker';

export async function scanPurchaseInvoice(imageUri: string) {
  const form = new FormData();
  form.append('file', {
    uri: imageUri,
    name: 'invoice.jpg',
    type: 'image/jpeg',
  } as any);

  return api('/ai/purchase/scan-invoice', {
    method: 'POST',
    body: form,
    isFormData: true,
  });
}

// Usage
const pick = await ImagePicker.launchCameraAsync({ quality: 0.8 });
if (!pick.canceled) {
  const draft = await scanPurchaseInvoice(pick.assets[0].uri);
  navigation.navigate('PurchaseDraft', { draft });
}
```

### Response (show in editable form)

```json
{
  "vendorName": "ABC Distributors",
  "vendorGstin": "37AAAAA0000A1Z5",
  "invoiceNo": "INV-4521",
  "invoiceDate": "2026-04-01",
  "lines": [
    {
      "productName": "Tata Salt 1kg",
      "qty": 10,
      "rate": 22,
      "matchedVariantId": "uuid",
      "matchedProductName": "Tata Salt 1kg",
      "matchConfidence": 0.7
    }
  ],
  "grandTotal": 5200,
  "confidence": 0.85,
  "matchedVendorId": "uuid",
  "ocrEngine": "paddleocr"
}
```

**Note:** `POST /purchases` confirm API — **not built yet**. Save draft locally for now.

---

## Step 7 — AI: Voice → Sales Bill

### Screen flow

```
Mic button → Record → Stop → Loading → Draft bill → Edit → Confirm (future)
```

### API

```
POST /ai/sales/voice-invoice
Content-Type: multipart/form-data
Field: file (audio/m4a, audio/wav, audio/mp4)
```

**Permission:** `ai.voice.use`

### React Native code

```typescript
import { Audio } from 'expo-av';

let recording: Audio.Recording;

export async function startRecording() {
  await Audio.requestPermissionsAsync();
  await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
  recording = new Audio.Recording();
  await recording.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
  await recording.startAsync();
}

export async function stopAndGetSalesDraft() {
  await recording.stopAndUnloadAsync();
  const uri = recording.getURI()!;

  const form = new FormData();
  form.append('file', { uri, name: 'order.m4a', type: 'audio/m4a' } as any);

  return api('/ai/sales/voice-invoice', {
    method: 'POST',
    body: form,
    isFormData: true,
  });
}
```

### Example spoken order

> "రాము కిరాణా కి టాటా సాల్ట్ రెండు కిలో, సుగర్ ఒక్క కిలో"

### Response

```json
{
  "customerName": "రాము కిరాణా",
  "lines": [
    { "productName": "Tata Salt", "qty": 2, "uom": "KG", "matchedVariantId": "uuid", "sellingPrice": 25 }
  ],
  "transcript": "రాము కిరాణా కి టాటా సాల్ట్...",
  "confidence": 0.82
}
```

---

## Step 8 — AI Business Assistant

### Text question

```
POST /ai/assistant/ask
```
```json
{
  "question": "ఈరోజు business ఎంత? ఎవరికి due ఉంది?",
  "language": "auto"
}
```

**Permission:** `ai.assistant.use`

### Voice question

```
POST /ai/assistant/ask-voice?language=te
Content-Type: multipart/form-data
Field: file (audio)
```

### Response

```json
{
  "answer": "మీ బిజినెస్ లో ₹45,200 outstanding dues ఉన్నాయి. Ramu Kirana ₹12,000...",
  "language": "te",
  "suggestedActions": ["View dues list", "Call Ramu Kirana"],
  "confidence": 0.9
}
```

### Chat UI code

```typescript
export async function askAi(question: string) {
  return api('/ai/assistant/ask', {
    method: 'POST',
    body: { question, language: 'auto' },
  });
}

// Chat screen
const [messages, setMessages] = useState<{ role: 'user' | 'ai'; text: string }[]>([]);

async function sendQuestion(text: string) {
  setMessages((m) => [...m, { role: 'user', text }]);
  const res = await askAi(text);
  setMessages((m) => [...m, { role: 'ai', text: res.answer }]);
}
```

### Sample questions

| Telugu | English |
|--------|---------|
| ఈరోజు business ఎంత? | What is today's business? |
| ఎవరికి due ఉంది? | Who has outstanding dues? |
| stock ఎంత ఉంది? | How much stock do we have? |
| credit limit cross అయిన వాళ్ళు? | Who is over credit limit? |

---

## Step 9 — Partners (Customers / Vendors)

```
GET /partners?page=1&limit=20&filter=over_credit
GET /partners/search?q=ramu
GET /partners/{id}
```

**Dues fields on partner:**
```json
{
  "displayName": "Ramu Kirana",
  "currentOutstanding": 12000,
  "creditLimit": 50000,
  "availableCredit": 38000,
  "isOverCreditLimit": false
}
```

---

## Step 10 — Warehouses & Branches

Get `tenantId` from login profile, then:

```
GET /tenants/{tenantId}/branches
GET /tenants/{tenantId}/warehouses?branchId={branchId}
```

Use `warehouseId` in opening stock and stock list filters.

---

## Permissions Checklist (enable buttons in UI)

```typescript
function can(user: { permissions: string[] }, code: string) {
  return user.permissions.includes(code);
}

// Examples
can(user, 'catalog.tenant-product.read')   // Items tab
can(user, 'inventory.stock.read')          // Stock screens
can(user, 'inventory.opening-stock.create') // Opening stock
can(user, 'ai.ocr.use')                    // Scan bill button
can(user, 'ai.voice.use')                  // Voice bill button
can(user, 'ai.assistant.use')              // Ask AI button
```

---

## Error Handling

| HTTP | Meaning | UI action |
|------|---------|-----------|
| 401 | Token expired | Call `POST /auth/refresh` or re-login |
| 403 | No permission | Hide button / show "No access" |
| 503 | AI service down | "AI offline — start ai-service on port 8000" |
| 400 | Validation error | Show `message` from response |

### Token refresh

```
POST /auth/refresh
{ "refreshToken": "..." }
```

---

## Full Screen → API Map

| # | Screen | APIs (in order) |
|---|--------|-----------------|
| 1 | Splash | `GET /health/live` |
| 2 | Login | `POST /auth/login/mobile` |
| 3 | Home | `GET /auth/profile`, `GET /inventory/stock/summary` |
| 4 | Items list | `GET /tenant-catalog/items` |
| 4b | **First create lookups** | `GET /tenant-catalog/lookups` |
| 4c | **Category fields (Agri)** | `GET /master/categories/:id/attribute-fields` |
| 4d | **Manual create item** | `POST /tenant-catalog/items` |
| 5 | Item detail | `GET /tenant-catalog/items/:id` |
| 6 | Import item | `GET /catalog/global-products/search` → `POST /tenant-catalog/items/import` |
| 7 | MRP edit | `PUT /tenant-catalog/items/:id/variants/:variantId` |
| 8 | Barcode scan | `GET /tenant-catalog/items/barcode/:code` |
| 9 | Opening stock | `GET /tenants/:id/warehouses` → `POST /inventory/opening-stock` |
| 10 | Stock list | `GET /inventory/stock?warehouseId=` |
| 11 | Branch summary | `GET /inventory/stock/summary` |
| 12 | Stock ledger | `GET /inventory/stock-ledger` |
| 13 | Partners | `GET /partners` |
| 14 | Scan bill | `POST /ai/purchase/scan-invoice` |
| 15 | Voice bill | `POST /ai/sales/voice-invoice` |
| 16 | Ask AI (text) | `POST /ai/assistant/ask` |
| 17 | Ask AI (voice) | `POST /ai/assistant/ask-voice` |

---

## What's NOT built yet (don't wire Save button)

| Feature | Status |
|---------|--------|
| Confirm purchase from OCR draft | ❌ `POST /purchases` |
| Confirm sales from voice draft | ❌ `POST /sales/invoices` |
| WhatsApp OTP login | ❌ Use MPIN |
| Media/image upload to CDN | ❌ |
| Stock adjustment | ❌ |

---

## Build Order for RN Team

```
Sprint 1: Login → Profile → Home (stock summary cards)
Sprint 2: Items list → Import → Barcode scan
Sprint 3: Stock list → Opening stock → Branch summary
Sprint 4: MRP update screen
Sprint 5: OCR scan bill → Purchase draft UI
Sprint 6: Voice bill → Sales draft UI
Sprint 7: AI chat assistant (text + voice)
Sprint 8: Partners list + dues display
```
