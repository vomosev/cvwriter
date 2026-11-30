# CV Writer 

CV Writer is a mobile-first application for creating, importing, editing, versioning, previewing, and exporting standards-based CVs.

Visitors can create or import a CV without registering. Drafts are associated with an opaque guest session and can be previewed and edited immediately. Registration or sign-in is required before downloading an export. When a guest registers or signs in, eligible guest drafts are claimed by that account.

- Frontend: [https://cvwriter.arx-app.com](https://cvwriter.arx-app.com)
- API: [https://cvwriter-api.arx-app.com:4120](https://cvwriter-api.arx-app.com:4120)
- API documentation: [`API.md`](API.md)

## Features

- Manual, guided CV creation
- Import from PDF, DOC, DOCX, ODT, RTF, TXT, and JSON
- Standards-based normalization of imported content
- Offline-capable browser draft editing
- Guest draft creation and preview
- Account-based CV library
- Automatic and explicit saves
- Immutable CV version snapshots and restoration
- CV duplication and deletion
- ATS-friendly previews
- Authenticated export to PDF, DOCX, TXT, and JSON
- Responsive, accessible interface with contextual help
- Opaque database-backed sessions
- MySQL persistence with `cv_`-prefixed application tables

## Architecture

The repository contains both the Next.js frontend and Express API in one Node package.

### Frontend

The frontend uses the Next.js App Router and React. It lives at the repository root in `app/`, `components/`, `src/`, and `public/`.

Browser-side API requests are made at runtime through `src/lib/apiClient.js`. No API requests are made during the Next.js build. Requests include credentials so the API can maintain guest and authenticated sessions using an HttpOnly cookie.

The frontend supports a local draft when the API is temporarily unavailable. Downloads still require a valid authenticated server session.

### API

The Express API lives in `server/`. It:

- Applies Helmet security headers
- Enforces credential-aware CORS
- Uses request rate limiting
- Parses bounded JSON and multipart requests
- Stores opaque sessions in MySQL
- Uses CSRF tokens on state-changing requests
- Authenticates against `paygizmologins`
- Stores application data in `cv_`-prefixed tables
- Generates exports in memory
- Terminates TLS directly in production
- Does not persist imported source-file bytes or generated export files

`server/app.js` constructs the Express application without opening a network listener. `server/index.js` validates runtime configuration, optionally checks MySQL connectivity, creates the HTTP or HTTPS server, and listens on `0.0.0.0`.

### Database

The application uses MySQL through `mysql2/promise`.

Authentication records use the supplied `paygizmologins` table. Application-owned data uses:

- `cv_sessions`
- `cv_documents`
- `cv_versions`
- `cv_imports`
- `cv_exports`

The authoritative schema is in [`schema.sql`](schema.sql).

## Prerequisites

For a direct installation:

- Node.js supported by the pinned dependencies in `package.json`
- npm
- MySQL 8-compatible server
- OpenSSL-compatible TLS certificate and private key for production
- Network access from the API host to MySQL
- A browser capable of accepting secure SameSite cookies

For container deployment:

- Docker
- Docker Compose

The frontend and API dependencies are declared together in the single root `package.json`. There are no workspaces and no separate frontend or backend package installation.

## Installation

Install all dependencies from the repository root:

```bash
npm install
```

Copy the environment template:

```bash
cp .env.example .env
```

Edit `.env` with the correct local or production values before starting the API.

Do not commit `.env`, database passwords, private keys, certificates, or other deployment secrets.

## MySQL Setup

Create a database and an application user with privileges limited to that database. The following is an example; replace all placeholder values:

```sql
CREATE DATABASE cvwriter
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER 'cvwriter_app'@'%' IDENTIFIED BY 'replace-with-a-strong-password';

GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX
  ON cvwriter.*
  TO 'cvwriter_app'@'%';

FLUSH PRIVILEGES;
```

Apply the schema from the repository root:

```bash
mysql \
  --host=127.0.0.1 \
  --user=cvwriter_app \
  --password \
  cvwriter < schema.sql
```

Alternatively, apply it as an administrative MySQL account and then grant the runtime account only the privileges required by your deployment.

The schema creates the required `paygizmologins` table and all application-owned `cv_` tables. Review existing installations before applying the schema to a database that already contains a `paygizmologins` table.

Set the matching connection values in `.env`:

```dotenv
DB_HOST=127.0.0.1
DB_USER=cvwriter_app
DB_PASSWORD=replace-with-a-strong-password
DB_NAME=cvwriter
```

The API connects directly to MySQL. Ensure the database firewall allows the API host and does not expose MySQL publicly unless protected by appropriate network controls.

## Environment Variables

Use [` .env.example`](.env.example) as the source template. The application recognizes the following deployment settings.

| Variable | Required | Description |
| --- | --- | --- |
| `NODE_ENV` | Yes | Runtime mode. Use `production` for deployed services and `development` for local work. |
| `NEXT_PUBLIC_API_BASE_URL` | Yes for deployed frontend | Browser-visible API base URL. Production uses `https://cvwriter-api.arx-app.com:4120`. This value is embedded into the frontend build where referenced by Next.js. |
| `PORT` | Yes | API listening port. Production uses `4120`. |
| `SSL_ENABLED` | Production | Enables direct TLS termination by the API. Production must use TLS. |
| `SSL_CERT_PATH` | When TLS is enabled | Absolute path to the administrator-provided TLS certificate. |
| `SSL_KEY_PATH` | When TLS is enabled | Absolute path to the administrator-provided TLS private key. |
| `SSL_CA_PATH` | No | Absolute path to an optional certificate authority chain. |
| `DB_HOST` | Yes | MySQL hostname or IP address. |
| `DB_USER` | Yes | MySQL application account. |
| `DB_PASSWORD` | Yes | Password for the MySQL application account. |
| `DB_NAME` | Yes | Database containing `paygizmologins` and the `cv_` tables. |

Do not place a real secret in any variable prefixed with `NEXT_PUBLIC_`; values with that prefix are visible to browser clients.

### Local environment example

Use safe local values and keep TLS disabled only for local development:

```dotenv
NODE_ENV=development
NEXT_PUBLIC_API_BASE_URL=http://localhost:4120
PORT=4120
SSL_ENABLED=false

DB_HOST=127.0.0.1
DB_USER=cvwriter_app
DB_PASSWORD=replace-with-local-password
DB_NAME=cvwriter
```

### Production environment example

```dotenv
NODE_ENV=production
NEXT_PUBLIC_API_BASE_URL=https://cvwriter-api.arx-app.com:4120
PORT=4120
SSL_ENABLED=true
SSL_CERT_PATH=/absolute/path/to/fullchain.pem
SSL_KEY_PATH=/absolute/path/to/privkey.pem
SSL_CA_PATH=/absolute/path/to/chain.pem

DB_HOST=mysql.internal.example
DB_USER=cvwriter_app
DB_PASSWORD=replace-with-secret-from-secure-storage
DB_NAME=cvwriter
```

Omit `SSL_CA_PATH` when the certificate file already contains the necessary chain or no separate CA file is required.

## TLS Setup

Production is designed for direct HTTPS termination by the Express API.

1. Obtain a certificate valid for `cvwriter-api.arx-app.com`.
2. Store the certificate and private key outside the repository.
3. Restrict private-key permissions to the service account.
4. Set absolute paths in `SSL_CERT_PATH` and `SSL_KEY_PATH`.
5. Set `SSL_CA_PATH` if a separate chain file is required.
6. Set `SSL_ENABLED=true`.
7. Set `NODE_ENV=production`.
8. Allow inbound TCP traffic to port `4120` only as required.
9. Start the API and verify its health endpoint.

Example certificate permissions:

```bash
sudo chown cvwriter:cvwriter /etc/ssl/cvwriter/privkey.pem
sudo chmod 600 /etc/ssl/cvwriter/privkey.pem
```

Health check:

```bash
curl https://cvwriter-api.arx-app.com:4120/health
```

Expected response:

```json
{"status":"ok"}
```

Production startup validation rejects invalid port or TLS configuration. HTTP fallback is intended only for local development when TLS is not enabled.

The frontend must be served over HTTPS at `https://cvwriter.arx-app.com` so secure session cookies and credentialed cross-origin requests work correctly.

## Local Development

Run the API and frontend in separate terminals.

### Terminal 1: API

```bash
npm run server
```

The local API listens on the configured `PORT`, normally:

```text
http://localhost:4120
```

### Terminal 2: Next.js frontend

```bash
npx next dev
```

The frontend normally becomes available at:

```text
http://localhost:3000
```

Set `NEXT_PUBLIC_API_BASE_URL=http://localhost:4120` before starting or building the frontend.

The CORS configuration permits documented localhost origins outside production. Production rejects unrelated origins and accepts HTTPS origins under `*.arx-app.com`, including `https://cvwriter.arx-app.com`.

## Build and Production Commands

Build the Next.js frontend:

```bash
npm run build
```

Start the API:

```bash
npm start
```

The root scripts are intentionally:

- `npm run build` — runs `next build`
- `npm start` — runs `node server/index.js`
- `npm run server` — runs `node server/index.js`

`npm start` starts the API, not the Next.js frontend.

For a standalone Next.js production build, deploy the output produced by the configured `output: "standalone"` setting. The container frontend target handles the standalone runtime layout. Outside Docker, ensure the standalone server has the generated static assets available as required by Next.js, then run its generated server process.

The supplied [`START.sh`](START.sh) starts the API as a background process using production environment configuration and records PID and log files. It does not start Next.js.

A PM2 definition is provided in [`ecosystem.config.js`](ecosystem.config.js). It runs:

```text
/home/arx-app/backends/cvwriter/server/index.js
```

as the application named `cvwriter` on port `4120`.

## Docker

The multi-stage [`Dockerfile`](Dockerfile) provides separate frontend and API runtime targets from the same repository and dependency installation.

The supplied [`docker-compose.yml`](docker-compose.yml) defines:

- MySQL with persistent storage and schema initialization
- Express API on port `4120`
- Standalone Next.js frontend on port `8080`
- Service health checks
- Internal database environment wiring
- A TLS-disabled local-development fallback

Start the complete local stack:

```bash
docker compose up --build
```

Run it in the background:

```bash
docker compose up --build -d
```

View service logs:

```bash
docker compose logs -f
```

Stop the services:

```bash
docker compose down
```

Stop services and remove the local database volume:

```bash
docker compose down -v
```

After startup, the local frontend is exposed at:

```text
http://localhost:8080
```

The local API is exposed at:

```text
http://localhost:4120
```

The Compose TLS-disabled mode is for local development only. For production containers:

- Enable TLS for the API
- Mount administrator-provided certificate files into the API container
- Set certificate paths to their in-container absolute paths
- use external secret management for database credentials
- serve the frontend over HTTPS
- use persistent, backed-up MySQL storage
- avoid publishing MySQL to untrusted networks

## Testing

Run the Vitest suite from the repository root:

```bash
npx vitest run
```

The service tests cover:

- Canonical CV normalization
- Invalid and oversized data rejection
- Predictable section ordering
- Summary cleanup
- Ownership decisions
- Deterministic text export
- Malformed imported-data handling

The tests are designed not to require a live production database.

A complete local verification sequence is:

```bash
npm install
npx vitest run
npm run build
```

CI performs the same install, test, and build workflow.

## Production Deployment

### Frontend

Deploy the Next.js standalone application at exactly:

```text
https://cvwriter.arx-app.com
```

Build it with:

```dotenv
NEXT_PUBLIC_API_BASE_URL=https://cvwriter-api.arx-app.com:4120
```

Because `NEXT_PUBLIC_` values can be included in browser bundles, set the production API URL before running `npm run build`.

The frontend deployment must:

- Serve HTTPS
- Preserve Next.js static assets
- Run the standalone Next.js server
- Route all application paths to the Next.js application
- Permit browser connections to the API on port `4120`

### API

Deploy the Express API at exactly:

```text
https://cvwriter-api.arx-app.com:4120
```

Required production behavior:

- `NODE_ENV=production`
- `PORT=4120`
- `SSL_ENABLED=true`
- Valid certificate and private-key paths
- Reachable MySQL database with `schema.sql` applied
- DNS for `cvwriter-api.arx-app.com` pointing to the API host
- Inbound port `4120` allowed
- CORS requests originating from `https://cvwriter.arx-app.com`
- Secure cookies delivered only over HTTPS

Verify deployment:

```bash
curl --fail https://cvwriter-api.arx-app.com:4120/health
```

For endpoint details, request bodies, cookies, CSRF headers, multipart constraints, binary responses, and error formats, see [`API.md`](API.md).

## Supported Formats

### Import

The import endpoint accepts one supported document at a time:

- PDF (`.pdf`)
- Microsoft Word binary document (`.doc`)
- Microsoft Word Open XML document (`.docx`)
- OpenDocument Text (`.odt`)
- Rich Text Format (`.rtf`)
- Plain text (`.txt`)
- JSON (`.json`)

Imports are checked using extension, MIME information, and file signatures where applicable. Unsupported, malformed, encrypted, or oversized documents are rejected safely.

Extracted text is bounded and normalized. The service detects common CV sections and date ranges, maps content into the canonical CV model, and returns actionable warnings when source material is incomplete or ambiguous.

Raw uploaded document bytes are not persisted.

### Export

Authenticated users can export owned CVs as:

- PDF
- DOCX
- TXT
- JSON

Exports are generated in memory with ATS-friendly section ordering and safe filenames. Generated binary files are not stored by the application. Export audit metadata is recorded in `cv_exports`.

Guests may create, import, save, edit, and preview drafts but must register or sign in before downloading.

## Sessions, Authentication, and Security

### Authentication

Authentication uses the existing `paygizmologins` table:

- Email addresses are normalized before lookup
- Passwords are hashed and verified with bcrypt
- Password hashes are never returned to clients
- Login timestamps are updated
- Safe user fields only are included in responses
- Guest CVs can be claimed when authentication succeeds

### Sessions

The application does not use JWT authentication.

Session behavior includes:

- Cryptographically random opaque session tokens
- SHA-256 session-token hashes stored in `cv_sessions`
- HttpOnly cookies
- Secure cookies in production
- SameSite cookie protection
- Guest and authenticated session support
- Session rotation during authentication changes
- Sliding expiry
- Expired-session cleanup
- CSRF tokens bound to the active session

### CSRF protection

State-changing requests require the current CSRF token in the documented request header. Tokens are compared using constant-time checks. Browser API requests also include credentials so the session cookie accompanies the request.

Refer to [`API.md`](API.md) for the exact cookie and CSRF header contract.

### Authorization

The API enforces guest-session or account ownership for CV operations. Authenticated export routes additionally require the requesting account to own the CV. Client-supplied ownership values are not trusted.

### Upload and export safety

- Multipart uploads use memory-backed handling with strict count and byte limits
- File extensions, MIME types, and signatures are validated
- Imported source bytes are not retained
- Extracted text and CV data are bounded
- Export filenames and metadata are sanitized
- Exports are generated without remote assets or temporary files
- Database errors are normalized before being returned
- Production responses do not expose stack traces

### HTTP protections

The API uses:

- Helmet
- Credential-aware CORS
- Rate limiting
- Bounded JSON parsing
- Cookie parsing
- Centralized error handling
- HTTPS in production

Database credentials and TLS private keys must remain outside source control.

## Data and Privacy Notes

CVs contain sensitive personal information. Production operators should:

- Encrypt database storage and backups
- Restrict database and administrative access
- Rotate credentials regularly
- Monitor authentication and export activity
- Apply a suitable retention policy to expired sessions and deleted data
- Protect logs from accidental personal-data disclosure
- Back up MySQL using encrypted, access-controlled storage
- Keep Node.js, MySQL, and package dependencies patched
- Avoid storing uploaded source documents outside the request lifecycle

## Project Structure

```text
.
├── .env.example
├── .github
│   └── workflows
│       └── ci.yml
├── .gitignore
├── API.md
├── Dockerfile
├── README.md
├── START.sh
├── app
│   ├── cv
│   │   └── [id]
│   │       └── page.jsx
│   ├── dashboard
│   │   └── page.jsx
│   ├── error.jsx
│   ├── globals.css
│   ├── help
│   │   └── page.jsx
│   ├── layout.jsx
│   ├── loading.jsx
│   ├── login
│   │   └── page.jsx
│   ├── not-found.jsx
│   ├── page.jsx
│   └── signup
│       └── page.jsx
├── components
│   ├── auth
│   │   ├── AuthForm.jsx
│   │   └── AuthProvider.jsx
│   ├── cv
│   │   ├── CVEditor.jsx
│   │   ├── CVPreview.jsx
│   │   ├── CVWorkspace.jsx
│   │   ├── ExportModal.jsx
│   │   └── ImportPanel.jsx
│   ├── dashboard
│   │   └── DashboardView.jsx
│   ├── help
│   │   └── HelpTip.jsx
│   ├── layout
│   │   ├── AppShell.jsx
│   │   ├── Footer.jsx
│   │   └── Header.jsx
│   └── ui
│       ├── Icons.jsx
│       └── Primitives.jsx
├── docker-compose.yml
├── ecosystem.config.js
├── next.config.js
├── package.json
├── public
│   └── brand-mark.svg
├── schema.sql
├── server
│   ├── app.js
│   ├── config
│   │   ├── cors.js
│   │   └── db.js
│   ├── controllers
│   │   ├── authController.js
│   │   ├── cvController.js
│   │   ├── documentController.js
│   │   └── exportController.js
│   ├── index.js
│   ├── middleware
│   │   ├── auth.js
│   │   └── errors.js
│   ├── routes
│   │   ├── auth.js
│   │   ├── cvs.js
│   │   ├── documents.js
│   │   ├── exports.js
│   │   └── health.js
│   ├── services
│   │   ├── cvService.js
│   │   ├── documentService.js
│   │   ├── exportService.js
│   │   └── sessionService.js
│   └── tests
│       └── cvService.test.js
└── src
    └── lib
        ├── apiClient.js
        └── cvModel.js
```

## Operational Checks

After deployment, verify:

1. `GET /health` returns `{"status":"ok"}`.
2. The frontend loads over HTTPS.
3. Browser requests target `https://cvwriter-api.arx-app.com:4120`.
4. CORS allows `https://cvwriter.arx-app.com`.
5. A guest session can create and retrieve a draft.
6. State-changing requests reject missing or invalid CSRF tokens.
7. Signup claims the current guest draft.
8. Login rotates the session.
9. Guests cannot export.
10. Authenticated owners can export PDF, DOCX, TXT, and JSON.
11. Users cannot read or modify another account's CV.
12. Imported files are not retained after processing.
13. MySQL backups and TLS certificate renewal are scheduled.

## API Reference

The full API contract is documented in [`API.md`](API.md), including:

- Health checks
- Session bootstrap
- Signup, login, and logout
- CV CRUD operations
- Duplication
- Version listing, creation, and restoration
- Multipart document import
- Authenticated exports
- Cookie and CSRF requirements
- Authorization rules
- Request and response bodies
- Binary response headers
- Validation and error shapes
