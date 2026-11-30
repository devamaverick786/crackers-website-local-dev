# Local Microservices Architecture

## Services and ports

| Process | Default port | Responsibilities | Existing database tables |
| --- | ---: | --- | --- |
| Gateway | 3000 | Serves `public/`, protects admin pages, forwards API requests, serves `/uploads/` | None directly |
| Identity | 3101 | Registration, login, token/session checks, roles, saved addresses | `users`, `user_addresses` |
| Catalog | 3102 | Products, categories, hero slides, local media uploads | `products`, `categories`, `hero_slides` |
| Orders | 3103 | Checkout orders, order history, order status | `orders`, `order_items` |

All API processes listen on `127.0.0.1`; browsers use the gateway at `http://localhost:3000`.

## Request flow

```text
Browser
  ├── storefront/admin pages ──> Gateway :3000
  └── /api/... ────────────────> Gateway :3000
                                    ├── /api/auth, /api/user ──> Identity :3101
                                    ├── /api/products, /categories, /hero ──> Catalog :3102
                                    └── /api/orders ───────────> Orders :3103

Identity, Catalog, Orders ──> the same local PostgreSQL database: crackers_db
Catalog uploads ────────────> the shared local uploads/ directory
Gateway /uploads/... ───────> serves files from uploads/
```

The gateway streams request bodies to the selected service, so JSON requests and multipart image/video uploads continue to use the same frontend URLs. Admin page access is checked against the Identity service session endpoint.

## Database compatibility

This split preserves the current `crackers_db` database name, `public` schema, table names, columns, and the existing SQL setup file. Existing local data remains in place; do not drop or recreate the database to use the new service layout.

For the local demo, all domain services use the same PostgreSQL database. The Orders service also updates product stock in the existing `products` table during checkout, so the services are process-separated but still share data storage. Moving each domain to a separately owned database would require data migrations and cross-service API/event changes; that is intentionally outside this compatibility-preserving split.

## Starting and health checks

From the project root:

```powershell
npm.cmd start
```

`src/server.js` launches the three API service processes and then the gateway. Startup waits for the gateway's aggregate health check before printing the website URL. Stop the whole group with **Ctrl+C**.

- Gateway and aggregate health: `http://localhost:3000/api/health`
- Identity health (internal): `http://127.0.0.1:3101/health`
- Catalog health (internal): `http://127.0.0.1:3102/health`
- Orders health (internal): `http://127.0.0.1:3103/health`

Ports can be changed in `.env` with `PORT`, `IDENTITY_SERVICE_PORT`, `CATALOG_SERVICE_PORT`, and `ORDER_SERVICE_PORT`. Keep all four values unique.
