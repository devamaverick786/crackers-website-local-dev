# Project Structure

## Runtime flow

`src/server.js` starts the Gateway plus the Identity, Catalog, and Orders API services as separate Node processes. The Gateway serves `public/` and forwards the existing `/api/...` URLs to the owning service. Each domain service uses the existing shared local PostgreSQL database.

## Main folders

```text
public/                         Storefront and admin pages
public/js/                      Browser API, cart, auth, and page code
src/config/                     App and local database configuration
src/controllers/                HTTP request handlers
src/infrastructure/database/    Optional incremental SQL migrations
src/microservices/gateway/      Frontend host, API gateway, and uploads
src/microservices/identity/     Authentication, users, and addresses API
src/microservices/catalog/      Product, category, hero, and upload API
src/microservices/orders/       Order API
src/microservices/shared/       Common service app and startup helpers
src/middleware/                 Auth and error handling
src/routes/                     Express API routes
src/services/                   Business logic and local file storage
docs/database/                  Local PostgreSQL schema and table reference
uploads/                        Product and hero media stored locally
```

## Authentication and sessions

- Login roles are `admin` and `user` in `src/services/auth.service.js`.
- Admin pages under `/admin` require a valid admin login.
- The Gateway asks the Identity service to validate the session before serving admin pages.
- The browser refreshes the session through `GET /api/auth/session`.
- For first local admin access, register an account and promote it in PostgreSQL as described in `README.md`.

For service ownership, ports, and the shared database compatibility decision, see `MICROSERVICES.md`.
