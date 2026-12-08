# Integration Notes for cvwriter

## Overview

CV Writer is a mobile-first Next.js application for creating, importing, editing, versioning, previewing, and exporting standards-based CVs.

The application consists of:

- A Next.js App Router frontend deployed at `https://cvwriter.arx-app.com`
- An Express API deployed at `https://cvwriter-api.arx-app.com:4120`
- A MySQL database containing the existing `paygizmologins` authentication table and application-owned `cv_` tables
- Opaque, database-backed guest and authenticated sessions
- Direct TLS termination in the Express API
- PDF, DOCX, TXT, and JSON export generation
- PDF, DOC, DOCX, ODT, RTF, TXT, and JSON document importing

Guests can create, import, edit, preview, and save drafts. Registration or login is required before generated files can be downloaded. When a guest registers or signs in, eligible guest drafts are claimed by that account.

The repository is a single root Node package. It does not use npm workspaces or `concurrently`. The root package scripts are:

- `npm run build` — runs `next build`
- `npm start` — runs `node server/index.js`
- `npm run server` — runs `node server/index.js`

The frontend and API are separate runtime processes in production. Running `npm start` starts only the API.

## Prerequisites

Install or provision the following before setup:

- A supported current Node.js LTS release compatible with the pinned versions in `package.json`
- npm
- MySQL 8-compatible server access
- OpenSSL-compatible TLS certificate files for production API hosting
- Git
- Docker and Docker Compose, if using the containerized setup
- A process manager such as PM2, if deploying with `ecosystem.config.js`

Some dependencies, including `bcrypt` and document-processing packages, may require native build support when prebuilt binaries are unavailable. On Debian or Ubuntu, install typical build prerequisites with:

```bash
sudo apt-get update
sudo apt-get install -y build-essential python3
```

Production infrastructure must also provide:

- DNS for `cvwriter.arx-app.com`
- DNS for `cvwriter-api.arx-app.com`
- A valid TLS certificate covering the API hostname
- Network access from the API host to MySQL
- Inbound access to API port `4120`, unless an upstream network layer maps another external port to it
- Persistent storage and backups for MySQL

The browser calls the API directly and sends session cookies with requests. The frontend URL must therefore be allowed by the API CORS configuration, and HTTPS must be used in production so secure cookies can be transmitted.

## Installation

### 1. Install dependencies

From the repository root:

```bash
npm install
```

There are no separate frontend and backend package directories. All Next.js, Express, database, authentication, document-processing, export, and test dependencies are installed from the root `package.json`.

### 2. Configure the environment

Copy the supplied example file:

```bash
cp .env.example .env
```

Edit `.env` and replace all placeholder database credentials and certificate paths. Do not commit `.env`, TLS private keys, or production secrets.

Because `NEXT_PUBLIC_API_BASE_URL` is exposed to browser code, it is not a secret. Its value is incorporated into the Next.js client build and must be set correctly before running `npm run build`.

### 3. Create the MySQL database and account

Connect as a MySQL administrator and create the database and application account. For example:

```sql
CREATE DATABASE cvwriter
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER 'cvwriter_app'@'127.0.0.1'
  IDENTIFIED BY 'replace-with-a-strong-secret';

GRANT SELECT, INSERT, UPDATE, DELETE
  ON cvwriter.*
  TO 'cvwriter_app'@'127.0.0.1';

FLUSH PRIVILEGES;
```

Adjust the account host if the API connects from another server or Docker network. Avoid granting broader global privileges to the application account.

Initialize the schema from the repository root:

```bash
mysql -h 127.0.0.1 -u root -p cvwriter < schema.sql
```

`schema.sql` creates:

- `paygizmologins`
- `cv_sessions`
- `cv_documents`
- `cv_versions`
- `cv_imports`
- `cv_exports`

All application-owned tables use the `cv_` prefix. The schema uses `utf8mb4`, JSON CV content, ownership fields, timestamps, expiry fields, and indexes required by session, ownership, version, import, and export operations.

If `paygizmologins` already exists in the target database, review the supplied schema before applying it. The authentication controllers expect the exact table structure defined by `schema.sql`.

### 4. Configure TLS

Production requires direct TLS termination by `server/index.js`. Install the administrator-provided certificate files outside the repository, for example:

```text
/home/arx-app/backends/certs/certificate.crt
/home/arx-app/backends/certs/private.key
/home/arx-app/backends/certs/ca.crt
```

Restrict access to the private key:

```bash
sudo chown arx-app:arx-app /home/arx-app/backends/certs/private.key
sudo chmod 600 /home/arx-app/backends/certs/private.key
```

Set `SSL_ENABLED=true` and configure the absolute paths in `.env`. `SSL_CA_PATH` is optional and should be omitted or left empty if no CA chain file is required.

The API validates production TLS settings during startup. It reads the certificate, private key, and optional CA chain before creating the HTTPS server.

### 5. Build the frontend

Set the production public API URL, then run:

```bash
npm run build
```

The Next.js configuration uses standalone output. The production frontend can be started from the generated standalone server:

```bash
HOSTNAME=0.0.0.0 PORT=3000 node .next/standalone/server.js
```

When deploying the standalone output manually, ensure the generated server can access the required static assets. Depending on the artifact packaging process, copy `.next/static` and `public` into the standalone deployment layout or deploy them alongside the generated standalone directory.

### 6. Run tests

Run the Vitest suite with:

```bash
npx vitest run
```

The service tests are designed to validate CV normalization, validation, ownership decisions, deterministic text export, section ordering, and malformed imported data without requiring a live production database.

## Environment Variables

### `NODE_ENV`

Runtime environment used to enable production security and error-handling behavior.

Example:

```dotenv
NODE_ENV=production
```

Use `production` for deployed services. Outside production, the API may permit documented localhost CORS origins and TLS-disabled local development. Production errors do not expose stack traces.

### `NEXT_PUBLIC_API_BASE_URL`

Public HTTPS base URL used by browser-side code to call the CV Writer API.

Example:

```dotenv
NEXT_PUBLIC_API_BASE_URL=https://cvwriter-api.arx-app.com:4120
```

This variable is public and is embedded into the frontend build. Set it before `npm run build`. Do not include a trailing `/api` unless the client implementation explicitly expects one; the configured base URL represents the API server origin.

### `PORT`

Port assigned to the Express API process. Production uses port `4120`.

Example:

```dotenv
PORT=4120
```

`server/index.js` listens on `0.0.0.0` using this value. In the generated PM2 configuration, `PORT` is set to `4120`.

When starting the standalone Next.js frontend manually, pass its frontend port as an inline process value, such as `PORT=3000`, rather than reusing the API process environment.

### `SSL_ENABLED`

Enables direct TLS termination by the Express API.

Example:

```dotenv
SSL_ENABLED=true
```

Set this to `true` in production. A TLS-disabled HTTP fallback is intended only for local development or the explicitly documented local Docker workflow.

### `SSL_CERT_PATH`

Absolute path to the administrator-provided TLS certificate.

Example:

```dotenv
SSL_CERT_PATH=/home/arx-app/backends/certs/certificate.crt
```

The API process user must have read access to this file.

### `SSL_KEY_PATH`

Absolute path to the administrator-provided TLS private key.

Example:

```dotenv
SSL_KEY_PATH=/home/arx-app/backends/certs/private.key
```

Protect this file with restrictive ownership and permissions. Never commit it to the repository or include it in a container image.

### `SSL_CA_PATH`

Optional absolute path to a TLS certificate authority chain.

Example:

```dotenv
SSL_CA_PATH=/home/arx-app/backends/certs/ca.crt
```

Configure this when the certificate issuer requires an intermediate or CA chain. It may be omitted when the certificate file already contains the required chain or no separate CA file is needed.

### `DB_HOST`

Direct hostname or IP address of the MySQL server.

Example:

```dotenv
DB_HOST=127.0.0.1
```

For Docker Compose, this is typically the MySQL service name rather than `127.0.0.1`.

### `DB_USER`

MySQL account used by the API.

Example:

```dotenv
DB_USER=cvwriter_app
```

Grant this account access only to the required `cvwriter` database and operations.

### `DB_PASSWORD`

Password for the MySQL application account.

Example:

```dotenv
DB_PASSWORD=replace-with-a-strong-secret
```

Use a long, randomly generated production secret. Do not commit it, expose it through frontend variables, or include it in CI logs.

### `DB_NAME`

MySQL database containing `paygizmologins` and all `cv_` application tables.

Example:

```dotenv
DB_NAME=cvwriter
```

The database must be initialized with `schema.sql` before the API handles persistent sessions, authentication, CVs, imports, versions, or export audits.

## Running the Application

### Local development

Start the API in one terminal:

```bash
npm run server
```

For local HTTP development, configure:

```dotenv
NODE_ENV=development
SSL_ENABLED=false
PORT=4120
NEXT_PUBLIC_API_BASE_URL=http://localhost:4120
```

Start the Next.js development server in another terminal:

```bash
npx next dev
```

The frontend is normally available at:

```text
http://localhost:3000
```

The API is normally available at:

```text
http://localhost:4120
```

Verify API health:

```bash
curl http://localhost:4120/health
```

Expected response:

```json
{"status":"ok"}
```

Local TLS-disabled operation is not suitable for production. It exists so the frontend, API, and database can be exercised without locally managed certificates.

### Production API

With production variables loaded into the environment, start the API with:

```bash
npm start
```

This runs:

```bash
node server/index.js
```

With TLS enabled, verify health using:

```bash
curl https://cvwriter-api.arx-app.com:4120/health
```

The expected response is:

```json
{"status":"ok"}
```

`npm start` does not start the Next.js frontend.

### Production frontend

Build and run the standalone frontend separately:

```bash
npm run build
HOSTNAME=0.0.0.0 PORT=3000 node .next/standalone/server.js
```

Expose this service at:

```text
https://cvwriter.arx-app.com
```

The browser-facing build must contain:

```dotenv
NEXT_PUBLIC_API_BASE_URL=https://cvwriter-api.arx-app.com:4120
```

### Starting the API with `START.sh`

The repository includes `START.sh` for the production API process. Ensure it is executable:

```bash
chmod +x START.sh
./START.sh
```

The script loads the production environment and starts `node server/index.js` as a background task, maintaining PID and log files. It does not start Next.js.

Use the script’s PID file for controlled shutdown rather than launching duplicate API processes. Ensure the directory used for PID and log files is writable by the deployment user and that logs are rotated externally.

### Starting the API with PM2

The supplied `ecosystem.config.js` defines a PM2 application named `cvwriter`, with:

- Working directory: `/home/arx-app/backends/cvwriter`
- Entry point: `server/index.js`
- `NODE_ENV=production`
- `PORT=4120`

Deploy the repository to the configured working directory, then run:

```bash
cd /home/arx-app/backends/cvwriter
pm2 start ecosystem.config.js
pm2 save
```

Inspect status and logs with:

```bash
pm2 status
pm2 logs cvwriter
```

Configure PM2 startup persistence as appropriate for the host:

```bash
pm2 startup
```

Run the command printed by PM2, then run `pm2 save` again.

The Next.js frontend still requires a separate process or container.

### Docker Compose

Build and start MySQL, the API, and the standalone frontend with:

```bash
docker compose up --build
```

The Compose configuration provides:

- Persistent MySQL storage
- Initial schema loading from `schema.sql`
- API exposure on port `4120`
- Frontend exposure on port `8080`
- Service health checks
- Environment wiring between MySQL, the API, and frontend

For local Docker development, the documented fallback disables API TLS and uses an HTTP API URL. Open the frontend at:

```text
http://localhost:8080
```

Check API health at:

```bash
curl http://localhost:4120/health
```

Stop the services without deleting database storage:

```bash
docker compose down
```

To remove containers and the persistent MySQL volume:

```bash
docker compose down -v
```

Deleting the volume permanently removes local database contents.

For production containers:

- Enable TLS with `SSL_ENABLED=true`.
- Mount certificate files read-only into the API container.
- Set `SSL_CERT_PATH`, `SSL_KEY_PATH`, and, if needed, `SSL_CA_PATH` to their in-container paths.
- Use production database secrets from a secret manager or protected environment source.
- Rebuild the frontend with the production `NEXT_PUBLIC_API_BASE_URL`.
- Do not use the TLS-disabled local fallback.

### Authentication and API requests

Authentication uses an opaque session cookie, not a JWT. Browser requests must include credentials. The client in `src/lib/apiClient.js` handles credentialed requests and normalized API errors.

State-changing requests also require the session’s CSRF token in the documented CSRF header. The token is returned by session and authentication responses and is managed by `AuthProvider`.

Detailed endpoint contracts, multipart limits, request bodies, response shapes, authorization rules, cookies, CSRF behavior, and binary export responses are documented in `API.md`.

## Project Structure

### Root configuration and operations

- `package.json` — Single root package containing Next.js, Express, MySQL, authentication, parsing, generation, and test dependencies.
- `next.config.js` — Next.js strict-mode, standalone output, and security-header configuration.
- `.env.example` — Safe environment template for API URLs, TLS, port, and MySQL settings.
- `.gitignore` — Excludes dependencies, builds, coverage, secrets, logs, uploads, exports, and local certificates.
- `schema.sql` — MySQL schema for `paygizmologins` and the `cv_` application tables.
- `Dockerfile` — Multi-stage frontend and API image targets.
- `docker-compose.yml` — Local MySQL, API, and standalone frontend orchestration.
- `START.sh` — Background production API launcher with PID and log handling.
- `ecosystem.config.js` — PM2 configuration for the production API.
- `README.md` — Full architecture, deployment, security, format, and command documentation.
- `API.md` — Complete HTTP API reference.

### Frontend application

- `app/layout.jsx` — Root metadata, canonical URL setup, global stylesheet import, authentication provider, and application shell.
- `app/page.jsx` — Public create-or-import workflow.
- `app/login/page.jsx` and `app/signup/page.jsx` — Authentication pages.
- `app/dashboard/page.jsx` — Authenticated CV library.
- `app/cv/[id]/page.jsx` — Runtime-loaded CV editing, preview, versioning, and export route.
- `app/help/page.jsx` — CV creation, import, ATS, privacy, recovery, and export guidance.
- `app/error.jsx`, `app/loading.jsx`, and `app/not-found.jsx` — Shared route error, loading, and missing-resource states.
- `app/globals.css` — The sole global token and component styling system.
- `public/brand-mark.svg` — Local accessible brand mark without external assets.

### Frontend components

- `components/layout/` — Shared header, footer, and centered application shell.
- `components/ui/Primitives.jsx` — Buttons, inputs, fields, cards, modal, table, badge, spinner, empty state, alerts, and toasts.
- `components/ui/Icons.jsx` — Shared current-color SVG icons.
- `components/auth/` — Client-side session context and login/signup forms.
- `components/cv/` — CV workspace, importer, editor, preview, and export dialog.
- `components/dashboard/DashboardView.jsx` — Runtime CV listing and management.
- `components/help/HelpTip.jsx` — Keyboard-accessible contextual guidance popover.

### Shared client libraries

- `src/lib/apiClient.js` — Runtime-only credentialed API requests, CSRF handling, uploads, downloads, cancellation, and normalized errors.
- `src/lib/cvModel.js` — Canonical CV shape, validation, immutable updates, local storage handling, dates, metadata, and examples.

### Express API

- `server/index.js` — Environment loading, startup validation, TLS creation, database check, and network listener.
- `server/app.js` — Express middleware and route composition without opening a listener.
- `server/config/db.js` — `mysql2/promise` pool and database connection check.
- `server/config/cors.js` — Production `*.arx-app.com` and development localhost origin policy.
- `server/middleware/` — Session loading, authentication, CSRF enforcement, 404 handling, and normalized errors.
- `server/routes/` — Health, authentication, CV, document import, and export routes.
- `server/controllers/` — HTTP validation and response handling for authentication, CVs, imports, and exports.
- `server/services/sessionService.js` — Opaque session hashing, cookies, expiry, rotation, CSRF, and account attachment.
- `server/services/cvService.js` — CV persistence, normalization, ownership, versions, restoration, and auditing.
- `server/services/documentService.js` — Signature-aware document parsing and CV structuring.
- `server/services/exportService.js` — In-memory PDF, DOCX, TXT, and JSON generation.
- `server/tests/cvService.test.js` — Vitest coverage for core CV and export behavior.

### Continuous integration

- `.github/workflows/ci.yml` — Runs `npm install`, `npx vitest run`, and `npm run build` for pushes and pull requests using safe test values and no production secrets.

## Next Steps / Production Considerations

1. **Provision production secrets securely**
   - Keep database credentials and TLS private keys outside source control.
   - Prefer a managed secret store, protected service environment, or read-only mounted secret files.
   - Rotate credentials periodically and immediately after suspected exposure.

2. **Validate TLS and network exposure**
   - Use a certificate valid for `cvwriter-api.arx-app.com`.
   - Confirm the certificate chain is complete.
   - Restrict direct access to MySQL.
   - Permit inbound API traffic only on the required port.
   - Keep the local HTTP fallback disabled in production.

3. **Deploy frontend and API independently**
   - Deploy the frontend at `https://cvwriter.arx-app.com`.
   - Deploy the API at `https://cvwriter-api.arx-app.com:4120`.
   - Set `NEXT_PUBLIC_API_BASE_URL` before building the frontend.
   - Restart or redeploy the frontend after changing any `NEXT_PUBLIC_` variable.

4. **Verify CORS, cookies, and CSRF**
   - Confirm the production frontend origin is accepted by `server/config/cors.js`.
   - Test signup, login, logout, guest sessions, and authenticated sessions in a real browser.
   - Verify secure, HttpOnly, SameSite session cookies are stored and sent.
   - Confirm mutations fail without the correct CSRF token.
   - Do not add JWT handling; the application intentionally uses opaque database-backed sessions.

5. **Harden MySQL operations**
   - Use least-privilege grants for `DB_USER`.
   - Enable encrypted MySQL transport when the database is remote.
   - Schedule backups and test restoration.
   - Monitor table growth, especially `cv_sessions`, `cv_versions`, `cv_imports`, and `cv_exports`.
   - Schedule expired-session cleanup using the facilities in `sessionService.js`.

6. **Test imports and exports**
   - Test every supported import format: PDF, DOC, DOCX, ODT, RTF, TXT, and JSON.
   - Test malformed, encrypted, oversized, and incorrectly labeled files.
   - Test PDF, DOCX, TXT, and JSON exports with long CV content and non-ASCII text.
   - Confirm generated downloads use safe filenames and correct content types.
   - Verify raw uploaded documents and generated exports are not retained on disk.

7. **Run release checks**
   - Execute:

     ```bash
     npm install
     npx vitest run
     npm run build
     ```

   - Verify:

     ```bash
     curl https://cvwriter-api.arx-app.com:4120/health
     ```

   - Exercise guest creation, import, autosave, explicit save, signup, draft claiming, version restoration, and authenticated export.

8. **Add monitoring and log management**
   - Monitor process health, API latency, database connectivity, authentication failures, rate-limit events, import failures, and export errors.
   - Configure log rotation for `START.sh`, PM2, or container logs.
   - Avoid logging passwords, cookies, CSRF tokens, uploaded document contents, or generated CV binaries.
   - Add external uptime checks for the frontend and `/health`.

9. **Plan schema changes carefully**
   - Treat `schema.sql` as initial provisioning.
   - Introduce versioned database migrations before changing production table structures.
   - Back up the database before migrations.
   - Preserve the required `paygizmologins` contract and `cv_` table prefix.

10. **Scale safely**
    - Multiple API instances can share sessions when they use the same MySQL database and compatible cookie configuration.
    - Ensure all instances use consistent TLS, CORS, session, and environment settings.
    - Use graceful restarts so active imports and exports are not interrupted.
    - Apply conservative memory and request limits because document parsing and binary generation occur in memory.

11. **Review accessibility and privacy**
    - Test keyboard navigation, focus trapping, reduced-motion behavior, responsive tables, mobile navigation, and screen-reader labels.
    - Establish a privacy policy and retention policy for account, CV, import metadata, version, and export audit data.
    - Provide account and CV deletion procedures appropriate to the deployment’s legal requirements.

## Database Provisioning

⚠️ Automatic mysql provisioning failed: self-signed certificate

You will need to provision this manually and configure the connection details as environment variables.
