# Phase 2 API Examples

Base URL: `http://localhost:3000/api/v1`

All protected endpoints require: `Authorization: Bearer <access_token>`

---

## 1. Login (Super Admin)

```http
POST /auth/login
Content-Type: application/json

{
  "email": "admin@gumasta.com",
  "password": "SuperAdmin@123"
}
```

---

## 2. Create Brand

```http
POST /master/brands
Authorization: Bearer <token>
Content-Type: application/json

{
  "code": "TATA",
  "name": "Tata",
  "description": "Tata Consumer Products"
}
```

---

## 3. Create Category Tree

```http
POST /master/categories
Content-Type: application/json

{
  "code": "SEEDS",
  "name": "Seeds"
}
```

```http
POST /master/categories
Content-Type: application/json

{
  "parentId": "<seeds-category-id>",
  "code": "COTTON_SEEDS",
  "name": "Cotton Seeds"
}
```

```http
GET /master/categories/tree
```

---

## 4. Create UOM + Conversion

```http
POST /master/uom
Content-Type: application/json

{
  "code": "KG",
  "name": "Kilogram",
  "symbol": "kg",
  "type": "WEIGHT"
}
```

```http
POST /master/uom/conversions
Content-Type: application/json

{
  "fromUomId": "<kg-id>",
  "toUomId": "<gm-id>",
  "factor": 1000
}
```

---

## 5. Create GST + HSN

```http
POST /master/gst
Content-Type: application/json

{
  "code": "GST5",
  "percentage": 5,
  "description": "GST 5%"
}
```

```http
POST /master/hsn
Content-Type: application/json

{
  "code": "25010010",
  "description": "Common salt (including iodised salt)",
  "gstRateId": "<gst5-id>"
}
```

---

## 6. Create Global Product (with variants & aliases)

```http
POST /catalog/global-products
Content-Type: application/json

{
  "code": "TATA-SALT",
  "name": "Tata Salt",
  "brandId": "<tata-brand-id>",
  "categoryId": "<salt-category-id>",
  "gstRateId": "<gst5-id>",
  "hsnId": "<hsn-id>",
  "description": "Tata iodised salt",
  "aliases": [
    { "alias": "Tata Uppu", "language": "te" },
    { "alias": "టాటా ఉప్పు", "language": "te" },
    { "alias": "Salt 1kg" }
  ],
  "variants": [
    {
      "variantName": "500gm",
      "sku": "TATA-SALT-500G",
      "baseUomId": "<kg-id>",
      "netQuantity": 0.5
    },
    {
      "variantName": "1kg",
      "sku": "TATA-SALT-1KG",
      "barcode": "8901030890123",
      "baseUomId": "<kg-id>",
      "netQuantity": 1
    }
  ]
}
```

---

## 7. Global Product Search (AI-ready)

```http
GET /catalog/global-products/search?q=Tata%20Uppu
```

```http
GET /catalog/global-products/search?q=టాటా%20ఉప్పు
```

```http
GET /catalog/global-products/search?q=TATA-SALT-1KG
```

**Response shape:**

```json
{
  "success": true,
  "message": "Success",
  "data": [
    {
      "product": { "id": "...", "name": "Tata Salt", "slug": "tata-salt" },
      "brand": { "name": "Tata" },
      "category": { "name": "Salt" },
      "variants": [{ "variantName": "1kg", "sku": "TATA-SALT-1KG" }],
      "aliases": [{ "alias": "Tata Uppu" }, { "alias": "టాటా ఉప్పు" }]
    }
  ]
}
```

---

## 8. Product Approval Workflow

```http
GET /catalog/global-products/pending
```

```http
POST /catalog/global-products/<id>/approve
```

```http
POST /catalog/global-products/<id>/reject
Content-Type: application/json

{
  "reason": "Duplicate product already exists in catalog"
}
```

---

## 9. Add Alias Later

```http
POST /catalog/global-products/<id>/aliases
Content-Type: application/json

{
  "alias": "Tata Salt 1000gm",
  "language": "en"
}
```
