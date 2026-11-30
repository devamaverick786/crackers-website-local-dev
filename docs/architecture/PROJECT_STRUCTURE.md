# Project Structure

## Runtime flow

`src/server.js` -> `src/app.js` -> `src/routes/*` -> `src/controllers/*` -> `src/services/*` -> local PostgreSQL

The same Express process serves the static pages from `public/` and the API under `/api`.

## Main folders

```text
public/                         Storefront and admin pages
public/js/                      Browser API, cart, auth, and page code
src/config/                     App and local database configuration
src/controllers/                HTTP request handlers
src/infrastructure/database/    Optional incremental SQL migrations
src/middleware/                 Auth and error handling
src/routes/                     Express API routes
src/services/                   Business logic and local file storage
docs/database/                  Local PostgreSQL schema and table reference
uploads/                        Product and hero media stored locally
```

## Authentication and sessions

- Login roles are `admin` and `user` in `src/services/auth.service.js`.
- Admin pages under `/admin` require a valid admin login.
- The browser refreshes the session through `GET /api/auth/session`.
- For first local admin access, register an account and promote it in PostgreSQL as described in `README.md`.
