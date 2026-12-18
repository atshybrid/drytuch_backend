# Postman / Insomnia — Gumasta Mobile API

Import these files into **Postman** or **Insomnia** (Postman v2.1 format).

| File | Purpose |
|------|---------|
| [`Gumasta-Mobile-API.postman_collection.json`](./Gumasta-Mobile-API.postman_collection.json) | All industries — Auth, ERP, Store, Salon, SuperAdmin |
| [`Gumasta-Local.postman_environment.json`](./Gumasta-Local.postman_environment.json) | `localhost:3000` |
| [`Gumasta-Production.postman_environment.json`](./Gumasta-Production.postman_environment.json) | `api.gumasta.amoghnya.in` |

## Postman

1. **Import** → collection + environment
2. Select environment (top-right): **Gumasta Local** or **Gumasta Production**
3. Run **1. Auth → Login — Distributor** — saves `accessToken` automatically
4. Run other requests in folders 2–5

## Insomnia

1. **Import** → From File → select the collection JSON
2. Create environment manually with keys: `baseUrl`, `storeBaseUrl`, `accessToken`, `storeSlug`, `salonSlug`

## OpenAPI (alternative)

Download live spec and import as collection:

- Local: http://localhost:3000/swagger-json
- Prod: https://api.gumasta.amoghnya.in/swagger-json

Full guide: [`../mobile-integration-guide.md`](../mobile-integration-guide.md)
