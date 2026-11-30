# Crackers Website

Local development setup for the crackers storefront, admin pages, API gateway, domain microservices, PostgreSQL database, and local media uploads.

## Requirements

- Node.js LTS and npm
- PostgreSQL and pgAdmin (or PostgreSQL command line tools)
- Git (only needed to clone the repository)

## 1. Install dependencies

Open PowerShell in the project folder and run:

```powershell
npm.cmd install
```

`package-lock.json` pins the dependency versions. Do not copy or commit `node_modules`; npm builds it on each computer.

## 2. Create the local database

In pgAdmin, connect to your local PostgreSQL server and create a database named `crackers_db`. Select that database, open **Tools > Query Tool**, open `docs/database/LOCAL_DATABASE_SETUP.sql`, and execute it.

The database name, `public` schema, table names, and existing website data model are unchanged by the microservice split. The SQL creates the tables but no sample categories or products.

## 3. Configure the local app

Create a local `.env` file from the checked-in template:

```powershell
Copy-Item .env.example .env
notepad .env
```

Set `DB_PASSWORD` to the password for your local PostgreSQL user. The default database settings use `localhost:5432`, database `crackers_db`, and user `postgres`. Keep `.env` private; Git ignores it.

The service ports in `.env.example` are:

| Part | Local port |
| --- | ---: |
| Website and API gateway | 3000 |
| Identity/auth service | 3101 |
| Catalog service | 3102 |
| Orders service | 3103 |

If one of these ports is already in use, change the matching value in `.env`.

## 4. Start the website and services

Make sure PostgreSQL is running, then in PowerShell run:

```powershell
npm.cmd start
```

The launcher starts three API services and the gateway. Open <http://localhost:3000>. The gateway health endpoint reports each service: <http://localhost:3000/api/health>.

Stop all services by pressing **Ctrl+C** in the same PowerShell window. For automatic restart when server files change, use `npm.cmd run dev`.

## 5. Add an admin account and products

1. Register an account through the website.
2. In pgAdmin, run the following query in `crackers_db`, replacing the mobile number with the one used during registration:

   ```sql
   UPDATE users SET role = 'admin' WHERE mobile = 'YOUR_10_DIGIT_MOBILE';
   ```

3. Log out and log in again, then open the admin page from the site navigation.
4. Add categories and products. Uploaded product and hero media is saved in the shared local `uploads/` folder.

## Architecture

- **Gateway** serves the existing frontend and forwards the existing `/api/...` URLs to the correct service.
- **Identity service** handles registration, login, sessions, users, and saved addresses.
- **Catalog service** handles products, categories, hero slides, and uploaded media.
- **Orders service** handles order creation, user order history, and admin order management.
- **PostgreSQL** keeps the existing `crackers_db` database, `public` schema, and table names so current data and SQL setup remain compatible.

Each service runs as its own Node process and has its own health endpoint. For this local demonstration, the services share the existing database and PostgreSQL tables; per-service databases are not configured.

See [Microservices Architecture](docs/architecture/MICROSERVICES.md) for the route map and runtime details.

## Common problems

- **`node` or `npm` is not recognized:** Install Node.js LTS, close and reopen PowerShell, then retry `node --version` and `npm.cmd --version`.
- **Database connection refused:** Start the PostgreSQL Windows service and check `DB_HOST`, `DB_PORT`, and `DB_DATABASE` in `.env`.
- **Password authentication failed:** Set `DB_PASSWORD` in `.env` to your PostgreSQL password.
- **Products API returns a database error:** Run `docs/database/LOCAL_DATABASE_SETUP.sql` against `crackers_db`.
- **A port is already in use:** Change `PORT`, `IDENTITY_SERVICE_PORT`, `CATALOG_SERVICE_PORT`, or `ORDER_SERVICE_PORT` in `.env`; each must be unique.
- **Gateway reports a service unavailable:** Check the startup log for that service and confirm PostgreSQL is running.

## Project layout

```text
public/                              Existing storefront and admin pages
src/microservices/gateway/           Static site host and API gateway
src/microservices/identity/          Authentication, users, and addresses
src/microservices/catalog/           Products, categories, heroes, and uploads
src/microservices/orders/            Order APIs
src/routes/ src/controllers/ src/services/  Existing domain APIs and logic
docs/database/LOCAL_DATABASE_SETUP.sql      Existing local database setup
uploads/                             Product and hero images/videos
```
