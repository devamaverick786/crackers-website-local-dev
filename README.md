# Crackers Website

Local development setup for the storefront, API gateway, Identity/Catalog/Orders microservices, PostgreSQL databases, and local uploads.

## Requirements

- Node.js LTS and npm
- PostgreSQL and pgAdmin
- Git (to clone the repository)

## 1. Install packages and configure PostgreSQL admin access

Open PowerShell in the project folder:

```powershell
npm.cmd install
Copy-Item .env.example .env
notepad .env
```

In `.env`, set `DB_PASSWORD` to the password for your local PostgreSQL admin account. The setup script uses this account once to create three service databases and restricted service logins. Service passwords and the internal service token are generated automatically and saved only in `.env`.

Keep `.env` private. Git ignores it. Do not copy `node_modules` between computers; `npm.cmd install` creates it from `package-lock.json`.

## 2. Choose database setup or data migration

### New computer or empty demo database

Run:

```powershell
npm.cmd run db:setup
```

This creates the empty databases `crackers_identity_db`, `crackers_catalog_db`, and `crackers_orders_db`, their service logins, and their existing domain tables. It does not add example users/products.

### Existing monolithic project with data in `crackers_db`

Use this when moving your current populated project to database-per-service:

```powershell
npm.cmd run db:split
```

It copies users/addresses, categories/products/hero slides, and orders/order items into their matching service databases. It preserves IDs and table names, generates service credentials in `.env`, and leaves the original `crackers_db` untouched as a rollback copy. It refuses to overwrite a target database if one already exists. Do not drop the old database until you have checked the new website and data.

## 3. Start the website

Make sure PostgreSQL is running, then:

```powershell
npm.cmd start
```

The launcher starts three API services and the gateway. Open <http://localhost:3000>. Aggregate health is at <http://localhost:3000/api/health>. Stop everything with **Ctrl+C** in that PowerShell window. Use `npm.cmd run dev` for automatic restart while editing server code.

Default ports:

| Process | Port |
| --- | ---: |
| Gateway and website | 3000 |
| Identity service | 3101 |
| Catalog service | 3102 |
| Orders service | 3103 |

Each service database has its own login and only accepts connections to its own database. The gateway and services listen on localhost.

## 4. Create an admin and add catalog data

1. Register an account through the website.
2. In pgAdmin, connect to **`crackers_identity_db`**, open Query Tool, and run this query with the mobile number used during registration:

   ```sql
   UPDATE public.users SET role = 'admin' WHERE mobile = 'YOUR_10_DIGIT_MOBILE';
   ```

3. Log out and log in again, then use the admin page to add categories, products, and hero slides.
4. The Catalog service writes uploaded media to the project's shared local `uploads/` folder. The gateway serves those files.

## Architecture and database ownership

- **Gateway:** serves the unchanged frontend/API URLs and routes requests to the right service.
- **Identity:** owns `users` and `user_addresses` in `crackers_identity_db`.
- **Catalog:** owns `categories`, `products`, and `hero_slides` in `crackers_catalog_db`.
- **Orders:** owns `orders` and `order_items` in `crackers_orders_db`.
- Orders asks Catalog to reserve stock through a private service API. If order saving fails, it asks Catalog to release the reserved stock.

The table names and website behavior are preserved. Cross-service foreign keys are replaced by IDs and service APIs because PostgreSQL foreign keys cannot span separate databases. See [Microservices Architecture](docs/architecture/MICROSERVICES.md) and [Database Ownership](docs/database/SERVICE_DATABASES.md).

## Common problems

- **`node` or `npm` is not recognized:** Install Node.js LTS and reopen PowerShell. Use `npm.cmd` in PowerShell.
- **Database setup reports password authentication failed:** Update admin `DB_PASSWORD` in `.env` and retry.
- **Database setup says a target database already exists:** It will not overwrite it. Check the prior setup and existing database before changing names or removing anything.
- **Startup says a service database setting is missing:** Run `npm.cmd run db:setup` for a new database or `npm.cmd run db:split` for an existing monolithic database.
- **A database connection is refused:** Start the PostgreSQL Windows service; check `DB_HOST=localhost` and `DB_PORT=5432` in `.env`.
- **Gateway health is degraded:** Read the service startup output and confirm its database is available.
- **Port already in use:** Stop the other process or use unique values for `PORT`, `IDENTITY_SERVICE_PORT`, `CATALOG_SERVICE_PORT`, and `ORDER_SERVICE_PORT`.

## Main folders

```text
public/                              Existing storefront and admin pages
src/microservices/gateway/           Frontend host and API gateway
src/microservices/identity/          Authentication, users, and addresses
src/microservices/catalog/           Products, categories, hero slides, uploads, stock API
src/microservices/orders/            Order APIs and stock coordination
src/routes/ src/controllers/ src/services/  Domain HTTP and business logic
docs/database/*_schema.sql           Database-per-service schemas
scripts/database-manager.js          New database setup and safe legacy data copy
uploads/                             Product and hero media
```
