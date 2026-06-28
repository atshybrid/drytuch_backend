# Phase 3 API Examples — Business Partners

Base URL: `http://localhost:3000/api/v1`

Headers for tenant-scoped APIs:
```http
Authorization: Bearer <access_token>
x-tenant-id: <tenant-uuid>
```

---

## 1. Create Business Partner (Customer + Vendor)

```http
POST /partners
Content-Type: application/json

{
  "legalName": "Sri Lakshmi Agencies",
  "displayName": "Sri Lakshmi Agencies",
  "mobile": "9876543210",
  "gstin": "37AABCS1234B1Z8",
  "registrationType": "REGISTERED",
  "businessType": "DISTRIBUTOR",
  "customerClass": "A",
  "customerStatus": "ACTIVE",
  "creditLimit": 500000,
  "paymentTermsDays": 30,
  "roles": ["CUSTOMER", "VENDOR"],
  "addresses": [
    {
      "addressType": "BILLING",
      "addressLine1": "Main Road, Rajampet",
      "city": "Rajampet",
      "state": "Andhra Pradesh",
      "pincode": "516115",
      "isDefault": true
    }
  ],
  "contacts": [
    {
      "name": "Ramesh Kumar",
      "designation": "Owner",
      "mobile": "9876543210",
      "isPrimary": true
    }
  ]
}
```

---

## 2. Search Partners

```http
GET /partners/search?search=9876543210
GET /partners/search?search=Sri%20Lakshmi
GET /partners/search?filter=customers
GET /partners/search?filter=vendors
GET /partners/search?filter=over_credit
GET /partners/search?role=CUSTOMER&customerClass=A
GET /partners/search?routeId=<route-uuid>&tagId=<tag-uuid>
```

---

## 3. Update Credit Limit

```http
PUT /partners/<id>/credit
Content-Type: application/json

{
  "creditLimit": 750000
}
```

Response includes computed fields:
```json
{
  "creditLimit": 750000,
  "currentOutstanding": 0,
  "availableCredit": 750000,
  "isOverCreditLimit": false
}
```

---

## 4. Assign Roles

```http
PUT /partners/<id>/roles
Content-Type: application/json

{
  "roles": ["CUSTOMER", "VENDOR", "TRANSPORTER"]
}
```

---

## 5. Create Route

```http
POST /routes
Content-Type: application/json

{
  "code": "RJP-ROUTE-A",
  "name": "Rajampet Route A",
  "stateId": "<state-uuid>",
  "districtId": "<district-uuid>",
  "mandalId": "<mandal-uuid>",
  "assignedSalesmanId": "<salesman-user-uuid>"
}
```

---

## 6. Assign Territory to Partner

```http
POST /partners/<id>/territories
Content-Type: application/json

{
  "stateId": "<state-uuid>",
  "districtId": "<district-uuid>",
  "mandalId": "<mandal-uuid>",
  "routeId": "<route-uuid>"
}
```

---

## 7. Partner Tags

```http
POST /partner-tags
{ "name": "VIP" }

PUT /partners/<id>/tags
{ "tagIds": ["<tag-uuid>"] }
```

---

## 8. Territory Masters

```http
GET /territories/states
GET /territories/districts?stateId=<uuid>
GET /territories/mandals?districtId=<uuid>
```

---

## Demo Seed Data

After `pnpm db:seed`:

| Entity | Value |
|--------|-------|
| Demo Tenant | Ramesh Agro Agencies (`demo@rameshagro.com`) |
| Partner | Sri Lakshmi Agencies — CUSTOMER + VENDOR |
| Vendor | UPL India Limited |
| Route | Rajampet Route A |
| Tags | VIP, Fast Payment, Premium Dealer |
