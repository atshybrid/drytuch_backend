# Gumasta — Complete API Flow (React Native + Super Admin)

Base URL: `http://localhost:3000/api/v1`  
Swagger: http://localhost:3000/swagger

---

## Login APIs (2 methods)

### 1. Email + Password (Admin / Web)

```
POST /auth/login
```

```json
{
  "email": "admin@gumasta.com",
  "password": "SuperAdmin@123"
}
```

### 2. Mobile + MPIN (React Native — recommended)

```
POST /auth/login/mobile
```

```json
{
  "mobile": "9876543210",
  "mpin": "1234"
}
```

**Response (both):**
```json
{
  "success": true,
  "data": {
    "message": "Login successful",
    "data": {
      "user": { "id", "email", "mobile", "userType", "permissions": [] },
      "tokens": { "accessToken", "refreshToken", "expiresIn": 900 }
    }
  }
}
```

### Other auth APIs

| API | Method | Auth | Purpose |
|-----|--------|------|---------|
| `/auth/profile` | GET | Bearer | Current user |
| `/auth/refresh` | POST | No | Refresh token |
| `/auth/logout` | POST | Bearer | Logout |
| `/auth/register` | POST | Bearer + permission | Create staff |
| `/auth/mpin` | POST | Bearer | Change MPIN |

---

## Super Admin — what they create (step order)

```
PHASE A — Platform setup (one-time)
  1. Industries        (usually seeded)
  2. Subscription plans (usually seeded)
  3. Global masters: Brands, Categories, UOM, GST, HSN
  4. Global products   (catalog approval queue)

PHASE B — Per tenant onboarding
  5. Tenant            (business registration)
  6. Business Unit     (legal entity inside tenant)
  7. Branch            (shop / location)
  8. Warehouse         (stock location)
  9. Subscription      (assign plan to tenant)
  10. Staff users      (register + assign role)
  11. Routes           (sales territory routes — tenant scoped)
  12. Partners         (customers / vendors — tenant scoped)
```

---

## STEP-BY-STEP — Super Admin flow with APIs

### Step 0 — Login

```
POST /auth/login/mobile
{ "mobile": "9876543210", "mpin": "1234" }
```

Save `accessToken` → all next calls need `Authorization: Bearer <token>`

---

### Step 1 — Create staff (platform team)

**1a. List roles (pick role id)**

```
GET /rbac/roles
```

**1b. Create staff user**

```
POST /auth/register
```

```json
{
  "email": "sales@gumasta.com",
  "password": "Sales@12345",
  "firstName": "Sales",
  "lastName": "Executive",
  "mobile": "9876501111",
  "mpin": "5678",
  "roleId": "<SALES_EXECUTIVE_ROLE_UUID>"
}
```

Platform staff: `tenantId` omit cheyandi.  
Tenant staff: `tenantId`, `businessUnitId`, `branchId` add cheyandi.

**1c. Assign role (if not done in register)**

```
POST /rbac/users/assign-role
{ "userId": "...", "roleId": "..." }
```

---

### Step 2 — Create tenant

**2a. Industries dropdown**

```
GET /industries
```

**2b. Create tenant**

```
POST /tenants
```

```json
{
  "industryId": "<uuid>",
  "businessName": "Nishchat Agarbatti",
  "hasGst": false,
  "mobile": "9502337775",
  "email": "shop@gmail.com"
}
```

**2c. Business unit**

```
POST /tenants/{tenantId}/business-units
{ "name": "Main Business", "code": "MAIN" }
```

**2d. Branch**

```
POST /tenants/{tenantId}/branches
{
  "businessUnitId": "<uuid>",
  "name": "Main Shop",
  "code": "SHOP-01",
  "city": "Rajampet",
  "state": "Andhra Pradesh"
}
```

**2e. Warehouse (optional)**

```
POST /tenants/{tenantId}/warehouses
{
  "businessUnitId": "<uuid>",
  "branchId": "<uuid>",
  "name": "Main Godown",
  "code": "WH-01"
}
```

**2f. Assign subscription**

```
GET /subscriptions/plans
POST /subscriptions
{ "tenantId": "...", "planId": "...", "billingCycle": "MONTHLY" }
```

---

### Step 3 — Global masters (platform-wide)

| Item | Create API | List API |
|------|------------|----------|
| Brand | `POST /master/brands` | `GET /master/brands` |
| Category | `POST /master/categories` | `GET /master/categories/tree` |
| UOM | `POST /master/uom` | `GET /master/uom` |
| GST | `POST /master/gst` | `GET /master/gst` |
| HSN | `POST /master/hsn` | `GET /master/hsn` |

**Brand example:**

```
POST /master/brands
{ "code": "TATA", "name": "Tata", "description": "Tata products" }
```

---

### Step 4 — Global products

| Action | API |
|--------|-----|
| Search | `GET /catalog/global-products/search?q=salt` |
| Create | `POST /catalog/global-products` |
| List | `GET /catalog/global-products` |
| Pending approval | `GET /catalog/global-products/pending` |
| Approve | `POST /catalog/global-products/{id}/approve` |
| Add variants | `POST /catalog/global-products/{id}/variants` |
| Add aliases (Telugu) | `POST /catalog/global-products/{id}/aliases` |

---

### Step 5 — Routes (tenant scoped)

Header: `x-tenant-id: <tenantId>`

```
POST /routes
{
  "code": "RJP-ROUTE-A",
  "name": "Rajampet Route A",
  "districtId": "<district-uuid>"
}

GET /routes
```

---

### Step 6 — Partners (tenant scoped)

Header: `x-tenant-id: <tenantId>`

```
POST /partners
GET /partners
GET /partners/search?q=lakshmi
```

Territory masters:

```
GET /territories/states
GET /territories/districts?stateId=...
GET /territories/mandals?districtId=...
```

---

## React Native — screen map + UI suggestions

### App entry

| Screen | UI suggestion | API |
|--------|---------------|-----|
| **Splash** | Logo + loader | `GET /health/live` |
| **Login** | Tab: Mobile / Email | see login APIs |
| **Mobile login** | 10-digit phone input + 4–6 dot MPIN pad | `POST /auth/login/mobile` |
| **Email login** | Email + password fields | `POST /auth/login` |

**Login screen UI:**
```
┌─────────────────────────┐
│      [Gumasta Logo]     │
│                         │
│  ┌───────────────────┐  │
│  │ Mobile │ Email    │  │  ← segmented control
│  └───────────────────┘  │
│                         │
│  📱 9876543210          │
│  ● ● ● ●  (MPIN pad)    │
│                         │
│  [      Login      ]    │
└─────────────────────────┘
```

---

### Platform admin (userType = PLATFORM)

| Screen | UI | APIs |
|--------|-----|------|
| **Dashboard** | Cards: Tenants, Products, Pending approvals | multiple GETs |
| **Tenant list** | Search bar + cards | `GET /tenants` |
| **Create tenant** | Multi-step wizard (3 steps) | industries → tenant → BU → branch |
| **Staff list** | (future) | `GET /rbac/users` |
| **Create staff** | Form: name, email, mobile, mpin, role picker | `GET /rbac/roles` + `POST /auth/register` |
| **Global products** | Search + list + FAB create | catalog APIs |
| **Approve queue** | List PENDING items + swipe approve | `GET .../pending` |
| **Brands** | Simple list + add | master/brands |
| **Routes** | Select tenant first → list routes | `x-tenant-id` + `/routes` |

**Tenant wizard UI:**
```
Step 1/3  Business Info
  Industry [dropdown ▼]
  Business name [________]
  Has GST?  ( ) Yes  (•) No
  Mobile, Email

Step 2/3  Business Unit
  Name [Main Business]
  Code [MAIN]

Step 3/3  Branch
  Name, Address, City, State, Pincode
  [Finish ✓]
```

---

### Tenant user (userType = TENANT) — later

| Screen | API |
|--------|-----|
| Home | profile |
| Partners | `/partners` + `x-tenant-id` |
| Products | tenant catalog (Phase 4) |
| Orders | future |

---

## RN code — mobile login

```typescript
async function loginMobile(mobile: string, mpin: string) {
  const res = await fetch(`${API_BASE_URL}/auth/login/mobile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mobile, mpin }),
  });
  const json = await res.json();
  const { user, tokens } = unwrapData(json.data);
  await SecureStore.setItemAsync('access_token', tokens.accessToken);
  await SecureStore.setItemAsync('refresh_token', tokens.refreshToken);
  return user;
}
```

---

## RN code — create staff

```typescript
async function createStaff(token: string, payload: RegisterPayload) {
  const res = await fetch(`${API_BASE_URL}/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  return res.json();
}
```

---

## Headers reminder

| Header | When |
|--------|------|
| `Authorization: Bearer <token>` | All protected APIs |
| `x-tenant-id` | Partners, routes, tags (platform user) |

---

## Dev credentials

| Method | Credentials |
|--------|-------------|
| Email | `admin@gumasta.com` / `SuperAdmin@123` |
| Mobile | `8282868389` / MPIN `1947` |

After schema update run:

```bash
make db-setup-local   # or make db-setup
```

---

## Build order for RN app

```
Sprint 1: Splash → Mobile login → Profile → Dashboard shell
Sprint 2: Tenant list + create wizard
Sprint 3: Staff create + role picker
Sprint 4: Global products search + brands
Sprint 5: Routes + partners (tenant context)
```
