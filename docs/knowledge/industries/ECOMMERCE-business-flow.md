# Ecommerce / HexBee shop — business flow (Gumasta)

Platform RAG. Order status and COD amounts from storefront APIs.

## Flow summary

1. **Tenant shop** — catalog, variants, theme (HexBee), custom domain same-origin API.
2. **Orders** — place, pay (gateway/COD), fulfil, returns.
3. **Store admin** — mobile desk for COD/orders where product enabled.
4. **Isolation** — shop CSS and routes scoped; do not mix with manufacturing ERP global styles.

## Keywords

hexbee shop COD storefront order ecommerce custom domain
