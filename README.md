# Crackers Website

Local development setup for the crackers storefront, admin pages, Express API, PostgreSQL database, and local media uploads.

## Requirements

- Node.js LTS and npm
- PostgreSQL and pgAdmin (or the PostgreSQL command line tools)
- Git is optional if you already have this project folder

## 1. Install Node packages

Open PowerShell in this project folder and run:

```powershell
npm install
```

## 2. Create the local database

In pgAdmin, connect to your local PostgreSQL server and create a database named `crackers_db`. Select that database, open **Tools → Query Tool**, open `docs/database/LOCAL_DATABASE_SETUP.sql`, and execute it.

The setup script creates the tables used by the app. It does not add sample products or categories, so the storefront starts empty until you add them in the admin pages.

## 3. Configure the local app

Create `.env` from the example file:

```powershell
Copy-Item .env.example .env
```

Edit `.env` and set `DB_PASSWORD` to the password you chose for your local PostgreSQL user. The other database defaults use `localhost:5432`, database `crackers_db`, and user `postgres`.

The checked-in `.env.example` is for local development. `.env` is ignored by Git and must not be committed.

## 4. Start the website

```powershell
npm start
```

The server checks PostgreSQL before it starts listening. A successful start prints `PostgreSQL connected` and the local URL.

- Website: <http://localhost:3000>
- API health: <http://localhost:3000/api/health>
- Products API: <http://localhost:3000/api/products>

Stop the server with **Ctrl+C** in the PowerShell window.

For automatic restart while editing backend files, use:

```powershell
npm run dev
```

## 5. Create an admin account and add products

1. Open the website and register a user.
2. In pgAdmin, run the following query in `crackers_db`, replacing the mobile number with the one used at registration:

   ```sql
   UPDATE users SET role = 'admin' WHERE mobile = 'YOUR_10_DIGIT_MOBILE';
   ```

3. Log out and log in again. Open the admin page from the site navigation.
4. Add categories, products, and hero slides. Uploaded media is saved in the local `uploads/` folder.

## Configuration notes

- Local PostgreSQL is configured through `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USER`, and `DB_PASSWORD` in `.env`.
- Uploads always stay in `uploads/`.
- The frontend and API are served by the same Express server, so the browser uses relative `/api` and `/uploads` paths.
- `JWT_SECRET` in `.env` is a development-only value. Use a private random value if the app is exposed beyond your own computer.
- Database setup is manual; the app does not run SQL migrations automatically.

## Common problems

- **`node` or `npm` not recognized:** Install Node.js LTS, close and reopen PowerShell, then retry `node --version` and `npm --version`.
- **Database connection refused:** Make sure the PostgreSQL service is running and that `DB_HOST`, `DB_PORT`, and `DB_DATABASE` match your local setup.
- **Password authentication failed:** Update `DB_PASSWORD` in `.env` to the PostgreSQL password you set during installation.
- **Products API returns a database error:** Run `docs/database/LOCAL_DATABASE_SETUP.sql` against the `crackers_db` database.
- **Port 3000 is busy:** Change `PORT` in `.env` and open the matching localhost port.

## Project layout

```text
public/                         Storefront and admin pages
src/                            Express API, routes, services, and database config
docs/database/LOCAL_DATABASE_SETUP.sql
uploads/                        Local product and hero media
```
