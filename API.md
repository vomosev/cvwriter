# CV Writer API

Production base URL:

```text
https://cvwriter-api.arx-app.com:4120
```

All endpoint paths below are relative to this URL. JSON endpoints use UTF-8 and return `application/json` unless otherwise stated.

## Authentication model

The API uses an opaque, database-backed session cookie. It does not accept JWTs, bearer tokens, or account identifiers supplied by the client.

Guests receive a session and may:

- Create a CV.
- Import a document into a CV draft.
- Read and update CVs owned by their guest session.
- Create and restore versions.
- Preview CV data in the browser.

Authenticated users may additionally:

- List their saved CVs.
- Duplicate and delete their CVs.
- Download PDF, DOCX, TXT, and JSON exports.
- Claim CVs created during the current guest session after signup or login.

### Session cookie

The session cookie is named `cv_session`.

In production it is set with security attributes equivalent to:

```text
HttpOnly; Secure; SameSite=Lax; Path=/
```

The cookie contains an opaque random token. Only a SHA-256 hash of that token is stored by the API.

Browser requests must include credentials:

```js
fetch("https://cvwriter-api.arx-app.com:4120/api/auth/session", {
  credentials: "include"
});
```

Cross-origin browser requests are accepted only from approved HTTPS origins under `*.arx-app.com`. Documented localhost origins may be accepted outside production.

## CSRF protection

Every state-changing request requires both:

1. The `cv_session` cookie.
2. The current CSRF token in the `X-CSRF-Token` request header.

Obtain a session and CSRF token first:

```http
GET /api/auth/session
```

Then send the returned token on `POST`, `PUT`, `PATCH`, and `DELETE` requests:

```http
X-CSRF-Token: <csrfToken>
```

CSRF tokens are tied to the current session. Signup, login, logout, and session rotation can replace the token. Clients must use the newest `csrfToken` returned by an authentication response.

Missing or invalid tokens produce `403 Forbidden`.

## Common headers

### JSON request

```http
Content-Type: application/json
Accept: application/json
X-CSRF-Token: <csrfToken>
```

### Multipart import request

Do not manually set the multipart `Content-Type` boundary when using `FormData`.

```js
const data = new FormData();
data.append("file", file);

await fetch(
  "https://cvwriter-api.arx-app.com:4120/api/documents/import",
  {
    method: "POST",
    credentials: "include",
    headers: {
      "X-CSRF-Token": csrfToken
    },
    body: data
  }
);
```

## Identifiers and dates

- CV and version identifiers must be treated as opaque values.
- Clients must not infer authorization or ordering from identifiers.
- Date-time values returned by the API are ISO 8601 UTC strings unless a CV field intentionally contains user-entered partial dates such as `2022-03` or `Present`.

## Canonical CV content

CV content is represented by a JSON object with the following general structure:

```json
{
  "contact": {
    "fullName": "Alex Morgan",
    "email": "alex@example.com",
    "phone": "+44 20 7946 0000",
    "location": "London, United Kingdom",
    "website": "https://alex.example.com",
    "linkedin": "https://www.linkedin.com/in/alexmorgan"
  },
  "headline": "Senior Product Designer",
  "summary": "Product designer with eight years of experience creating accessible digital services.",
  "experience": [
    {
      "id": "experience-item-id",
      "jobTitle": "Senior Product Designer",
      "company": "Example Company",
      "location": "London",
      "startDate": "2022-03",
      "endDate": "",
      "current": true,
      "description": "Led research and design for a recruitment platform.",
      "highlights": [
        "Improved completed applications by 24%."
      ]
    }
  ],
  "education": [
    {
      "id": "education-item-id",
      "institution": "Example University",
      "qualification": "BSc Product Design",
      "field": "Product Design",
      "location": "Manchester",
      "startDate": "2012-09",
      "endDate": "2015-06",
      "description": ""
    }
  ],
  "projects": [
    {
      "id": "project-item-id",
      "name": "Accessible Design System",
      "role": "Lead Designer",
      "url": "https://example.com/project",
      "startDate": "2023-01",
      "endDate": "2023-09",
      "description": "Created reusable accessible patterns for four product teams.",
      "highlights": []
    }
  ],
  "skills": [
    "User research",
    "Interaction design",
    "Accessibility"
  ],
  "certifications": [
    {
      "id": "certification-item-id",
      "name": "Accessibility Professional",
      "issuer": "Example Institute",
      "date": "2024-01",
      "url": ""
    }
  ],
  "languages": [
    {
      "id": "language-item-id",
      "name": "English",
      "proficiency": "Native"
    }
  ],
  "links": [
    {
      "id": "link-item-id",
      "label": "Portfolio",
      "url": "https://alex.example.com"
    }
  ]
}
```

The API normalizes missing optional strings to empty strings and missing collections to arrays. Unknown properties may be removed. Excessively large, malformed, or unsupported content is rejected.

## Common document response

CV endpoints return a document in this general shape:

```json
{
  "document": {
    "id": "cv-id",
    "title": "Product Designer CV",
    "targetRole": "Senior Product Designer",
    "status": "draft",
    "content": {
      "contact": {},
      "headline": "",
      "summary": "",
      "experience": [],
      "education": [],
      "projects": [],
      "skills": [],
      "certifications": [],
      "languages": [],
      "links": []
    },
    "createdAt": "2026-11-30T12:00:00.000Z",
    "updatedAt": "2026-11-30T12:00:00.000Z"
  }
}
```

Ownership fields, session hashes, internal database IDs, and other security-sensitive values are never returned.

## Error responses

JSON endpoint failures use a normalized error object:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request contains invalid values.",
    "details": {
      "email": "Enter a valid email address."
    }
  }
}
```

`details` is optional. Unexpected production errors do not include stack traces, SQL, file paths, parser internals, or TLS details.

Common status codes:

| Status | Meaning |
|---|---|
| `400 Bad Request` | Invalid JSON, validation failure, malformed identifier, or unsupported request value |
| `401 Unauthorized` | Authentication is required or the session is no longer valid |
| `403 Forbidden` | CSRF failure or the current session does not own the requested resource |
| `404 Not Found` | Route, CV, or version does not exist or is not visible to the current session |
| `409 Conflict` | Duplicate account or conflicting update |
| `413 Content Too Large` | JSON body or uploaded document exceeds the configured limit |
| `415 Unsupported Media Type` | Unsupported upload type, invalid signature, or unsupported content type |
| `422 Unprocessable Content` | A recognized document could not be safely parsed or normalized |
| `429 Too Many Requests` | Rate limit exceeded |
| `500 Internal Server Error` | Unexpected server failure |
| `503 Service Unavailable` | A required service, normally MySQL, is unavailable |

For authorization-sensitive resources, the API may return `404` rather than confirming that another user's CV or version exists.

---

# Health

## `GET /health`

Checks whether the Express process is accepting requests. This endpoint does not require a cookie, CSRF token, or database connection.

### Success

`200 OK`

```json
{
  "status": "ok"
}
```

This is a liveness check, not a guarantee that MySQL or document conversion is available.

---

# Session and authentication

## `GET /api/auth/session`

Creates or resumes a guest or authenticated session and returns the current CSRF token.

No CSRF header is required.

### Success: guest

`200 OK`

```json
{
  "authenticated": false,
  "user": null,
  "csrfToken": "opaque-csrf-token"
}
```

A new `cv_session` cookie is set if no valid session cookie was supplied.

### Success: authenticated

`200 OK`

```json
{
  "authenticated": true,
  "user": {
    "email": "alex@example.com",
    "fullName": "Alex Morgan"
  },
  "csrfToken": "opaque-csrf-token"
}
```

Only safe account fields are returned.

### Authorization

Available to everyone. An expired or unknown session is replaced with a new guest session rather than accepting the old token.

---

## `POST /api/auth/signup`

Creates an account in `paygizmologins`, rotates the current opaque session, attaches it to the new account, and claims CV drafts owned by the current guest session.

### Required headers

```http
Content-Type: application/json
X-CSRF-Token: <current guest csrfToken>
```

### Request body

```json
{
  "email": "alex@example.com",
  "password": "a-long-strong-password",
  "fullName": "Alex Morgan"
}
```

Rules include:

- `email` is required, trimmed, and normalized to lowercase.
- `password` is required and must satisfy the API's strong-password policy.
- `fullName` is required and is trimmed.
- Passwords are stored only as bcrypt hashes.

### Success

`201 Created`

```json
{
  "authenticated": true,
  "user": {
    "email": "alex@example.com",
    "fullName": "Alex Morgan"
  },
  "csrfToken": "new-csrf-token",
  "claimedDocuments": 1
}
```

The response sets a rotated `cv_session` cookie. `claimedDocuments` may be `0`.

### Errors

- `400` for invalid email, weak password, or invalid full name.
- `403` for missing or invalid CSRF protection.
- `409` if the normalized email is already registered.
- `429` after excessive signup attempts.
- `503` if account persistence is unavailable.

---

## `POST /api/auth/login`

Authenticates against `paygizmologins`, rotates the session, updates the account's last-login data, and claims CV drafts owned by the current guest session.

### Required headers

```http
Content-Type: application/json
X-CSRF-Token: <current csrfToken>
```

### Request body

```json
{
  "email": "alex@example.com",
  "password": "a-long-strong-password"
}
```

### Success

`200 OK`

```json
{
  "authenticated": true,
  "user": {
    "email": "alex@example.com",
    "fullName": "Alex Morgan"
  },
  "csrfToken": "new-csrf-token",
  "claimedDocuments": 1
}
```

The response sets a rotated `cv_session` cookie.

### Errors

- `400` for malformed input.
- `401` for an unknown account or incorrect password.
- `403` for missing or invalid CSRF protection.
- `429` after excessive login attempts.
- `503` if authentication storage is unavailable.

Unknown accounts and incorrect passwords use the same public error response.

---

## `POST /api/auth/logout`

Invalidates the current authenticated session, clears its cookie, and establishes or permits creation of a fresh guest session.

### Required headers

```http
X-CSRF-Token: <current csrfToken>
```

An empty request body is allowed.

### Success

`200 OK`

```json
{
  "authenticated": false,
  "user": null,
  "csrfToken": "new-guest-csrf-token"
}
```

The old session token is no longer valid. The response clears or replaces the `cv_session` cookie.

### Errors

- `403` for missing or invalid CSRF protection.
- `429` if the endpoint is being abused.

Logout is safe to call when the UI believes the user is signed in. Clients should discard cached account data regardless of whether the request succeeds.

---

# CV documents

## `GET /api/cvs`

Lists CVs owned by the authenticated account.

### Authorization

Authentication is required. Guest sessions cannot list an account library.

### Success

`200 OK`

```json
{
  "documents": [
    {
      "id": "cv-id",
      "title": "Product Designer CV",
      "targetRole": "Senior Product Designer",
      "status": "draft",
      "createdAt": "2026-11-29T10:00:00.000Z",
      "updatedAt": "2026-11-30T12:00:00.000Z"
    }
  ]
}
```

The list is ordered with recently updated documents first. Full CV content may be omitted from list rows and should be loaded through `GET /api/cvs/:id`.

### Errors

- `401` if no authenticated account is attached to the session.
- `503` if the CV store is unavailable.

---

## `POST /api/cvs`

Creates a CV owned by the current guest session or authenticated account.

### Required headers

```http
Content-Type: application/json
X-CSRF-Token: <csrfToken>
```

### Request body

```json
{
  "title": "Product Designer CV",
  "targetRole": "Senior Product Designer",
  "status": "draft",
  "content": {
    "contact": {
      "fullName": "Alex Morgan",
      "email": "alex@example.com"
    },
    "headline": "Senior Product Designer",
    "summary": "",
    "experience": [],
    "education": [],
    "projects": [],
    "skills": [],
    "certifications": [],
    "languages": [],
    "links": []
  }
}
```

`title`, `targetRole`, and `content` may be omitted when creating a new blank draft. The API supplies a normalized empty CV structure.

### Success

`201 Created`

```json
{
  "document": {
    "id": "cv-id",
    "title": "Product Designer CV",
    "targetRole": "Senior Product Designer",
    "status": "draft",
    "content": {
      "contact": {
        "fullName": "Alex Morgan",
        "email": "alex@example.com"
      },
      "headline": "Senior Product Designer",
      "summary": "",
      "experience": [],
      "education": [],
      "projects": [],
      "skills": [],
      "certifications": [],
      "languages": [],
      "links": []
    },
    "createdAt": "2026-11-30T12:00:00.000Z",
    "updatedAt": "2026-11-30T12:00:00.000Z"
  }
}
```

### Authorization

Guests and authenticated users may create CVs. A guest CV remains accessible only through the guest session that created it until it is claimed during signup or login.

### Errors

- `400` for invalid or oversized CV content.
- `403` for an invalid CSRF token.
- `413` when the JSON body exceeds the API limit.
- `503` if persistence is unavailable.

---

## `GET /api/cvs/:id`

Returns a CV owned by the current guest session or authenticated account.

### Path parameters

| Parameter | Description |
|---|---|
| `id` | Opaque CV identifier |

### Success

`200 OK`

```json
{
  "document": {
    "id": "cv-id",
    "title": "Product Designer CV",
    "targetRole": "Senior Product Designer",
    "status": "draft",
    "content": {
      "contact": {},
      "headline": "",
      "summary": "",
      "experience": [],
      "education": [],
      "projects": [],
      "skills": [],
      "certifications": [],
      "languages": [],
      "links": []
    },
    "createdAt": "2026-11-30T12:00:00.000Z",
    "updatedAt": "2026-11-30T12:00:00.000Z"
  }
}
```

### Authorization

- A guest may retrieve only CVs owned by the current guest session.
- An authenticated user may retrieve only CVs owned by their normalized account email.
- Possession of an ID alone does not grant access.

### Errors

- `400` for an invalid identifier.
- `404` if the CV does not exist or is not owned by the current identity.
- `503` if persistence is unavailable.

---

## `PUT /api/cvs/:id`

Replaces the editable metadata and canonical content of an owned CV.

### Required headers

```http
Content-Type: application/json
X-CSRF-Token: <csrfToken>
```

### Request body

```json
{
  "title": "Product Designer CV — Fintech",
  "targetRole": "Lead Product Designer",
  "status": "draft",
  "content": {
    "contact": {
      "fullName": "Alex Morgan",
      "email": "alex@example.com",
      "phone": "",
      "location": "London, United Kingdom",
      "website": "",
      "linkedin": ""
    },
    "headline": "Lead Product Designer",
    "summary": "Product designer focused on accessible financial services.",
    "experience": [],
    "education": [],
    "projects": [],
    "skills": [
      "Product strategy",
      "Accessibility"
    ],
    "certifications": [],
    "languages": [],
    "links": []
  }
}
```

The API validates and normalizes the complete supplied CV. Clients should send the current complete document state rather than a JSON Patch document.

### Success

`200 OK`

```json
{
  "document": {
    "id": "cv-id",
    "title": "Product Designer CV — Fintech",
    "targetRole": "Lead Product Designer",
    "status": "draft",
    "content": {
      "contact": {
        "fullName": "Alex Morgan",
        "email": "alex@example.com",
        "phone": "",
        "location": "London, United Kingdom",
        "website": "",
        "linkedin": ""
      },
      "headline": "Lead Product Designer",
      "summary": "Product designer focused on accessible financial services.",
      "experience": [],
      "education": [],
      "projects": [],
      "skills": [
        "Product strategy",
        "Accessibility"
      ],
      "certifications": [],
      "languages": [],
      "links": []
    },
    "createdAt": "2026-11-30T12:00:00.000Z",
    "updatedAt": "2026-11-30T12:10:00.000Z"
  }
}
```

Saving the editable draft does not implicitly create an immutable version. Use the version endpoint when a named recovery point is required.

### Authorization

Guests and authenticated users may update only CVs they own.

### Errors

- `400` for invalid identifiers, fields, status, or CV content.
- `403` for an invalid CSRF token.
- `404` if the CV does not exist or is not owned by the current identity.
- `413` if the request is too large.
- `503` if persistence is unavailable.

---

## `DELETE /api/cvs/:id`

Deletes an owned CV and its application-owned versions, import metadata, and export audit records according to database constraints.

### Required headers

```http
X-CSRF-Token: <csrfToken>
```

No request body is required.

### Success

`200 OK`

```json
{
  "deleted": true,
  "id": "cv-id"
}
```

### Authorization

The current guest session or authenticated account must own the CV. The dashboard exposes this operation only to authenticated users, but ownership is always enforced by the API.

### Errors

- `400` for an invalid identifier.
- `403` for an invalid CSRF token or disallowed operation.
- `404` if the CV does not exist or is not owned by the current identity.
- `503` if persistence is unavailable.

---

## `POST /api/cvs/:id/duplicate`

Creates an independent copy of an owned CV.

### Required headers

```http
Content-Type: application/json
X-CSRF-Token: <csrfToken>
```

### Request body

The body is optional. A custom title may be supplied:

```json
{
  "title": "Product Designer CV — Copy"
}
```

### Success

`201 Created`

```json
{
  "document": {
    "id": "new-cv-id",
    "title": "Product Designer CV — Copy",
    "targetRole": "Senior Product Designer",
    "status": "draft",
    "content": {
      "contact": {},
      "headline": "",
      "summary": "",
      "experience": [],
      "education": [],
      "projects": [],
      "skills": [],
      "certifications": [],
      "languages": [],
      "links": []
    },
    "createdAt": "2026-11-30T12:15:00.000Z",
    "updatedAt": "2026-11-30T12:15:00.000Z"
  }
}
```

The duplicate receives a new identifier and does not overwrite the source document.

### Authorization

The source CV must be owned by the current session or account. Account-library duplication requires an authenticated session.

### Errors

- `400` for an invalid identifier or title.
- `401` if authentication is required for the requested operation.
- `403` for an invalid CSRF token.
- `404` if the source CV does not exist or is not owned by the current identity.
- `503` if persistence is unavailable.

---

# CV versions

Versions are immutable snapshots. Updating a working draft and creating a version are separate operations.

## `GET /api/cvs/:id/versions`

Lists saved versions for an owned CV.

### Success

`200 OK`

```json
{
  "versions": [
    {
      "id": "version-id",
      "documentId": "cv-id",
      "versionNumber": 3,
      "label": "Fintech application",
      "createdAt": "2026-11-30T12:20:00.000Z"
    }
  ]
}
```

Version list responses may omit snapshot content. A restored version is returned through the restoration response and subsequent CV retrieval.

### Authorization

The current guest session or authenticated account must own the parent CV.

### Errors

- `400` for an invalid CV identifier.
- `404` if the CV does not exist or is not owned by the current identity.
- `503` if persistence is unavailable.

---

## `POST /api/cvs/:id/versions`

Creates an immutable snapshot of the CV's current persisted content.

Clients should save pending editor changes with `PUT /api/cvs/:id` before creating a version.

### Required headers

```http
Content-Type: application/json
X-CSRF-Token: <csrfToken>
```

### Request body

```json
{
  "label": "Fintech application"
}
```

`label` is optional. If omitted, the API creates a version using its generated version number or default label.

### Success

`201 Created`

```json
{
  "version": {
    "id": "version-id",
    "documentId": "cv-id",
    "versionNumber": 3,
    "label": "Fintech application",
    "createdAt": "2026-11-30T12:20:00.000Z"
  }
}
```

### Authorization

The current guest session or authenticated account must own the CV.

### Errors

- `400` for invalid identifiers or label values.
- `403` for an invalid CSRF token.
- `404` if the CV does not exist or is not owned by the current identity.
- `503` if the snapshot transaction cannot be completed.

---

## `POST /api/cvs/:id/versions/:versionId/restore`

Restores an immutable snapshot into the CV's current editable state.

Restoration does not change the CV identifier. The selected historical snapshot remains immutable.

### Required headers

```http
X-CSRF-Token: <csrfToken>
```

An empty body is allowed.

### Path parameters

| Parameter | Description |
|---|---|
| `id` | Opaque CV identifier |
| `versionId` | Opaque version identifier belonging to that CV |

### Success

`200 OK`

```json
{
  "document": {
    "id": "cv-id",
    "title": "Product Designer CV",
    "targetRole": "Senior Product Designer",
    "status": "draft",
    "content": {
      "contact": {},
      "headline": "",
      "summary": "",
      "experience": [],
      "education": [],
      "projects": [],
      "skills": [],
      "certifications": [],
      "languages": [],
      "links": []
    },
    "createdAt": "2026-11-30T12:00:00.000Z",
    "updatedAt": "2026-11-30T12:25:00.000Z"
  },
  "restoredVersion": {
    "id": "version-id",
    "versionNumber": 2
  }
}
```

### Authorization

The current session or account must own the parent CV, and the version must belong to that CV.

### Errors

- `400` for an invalid CV or version identifier.
- `403` for an invalid CSRF token.
- `404` if the CV or version does not exist, is not owned, or the version belongs to another CV.
- `503` if the restoration transaction cannot be completed.

---

# Document import

## `POST /api/documents/import`

Uploads one document, extracts bounded text in memory, converts the detected information into canonical CV content, records import metadata, and creates a new draft.

Raw uploaded bytes are not persisted.

### Authorization

Available to guest and authenticated sessions. A guest import creates a CV owned by the current guest session and claimable after signup or login.

### Required headers

```http
X-CSRF-Token: <csrfToken>
```

The request body must be `multipart/form-data`.

### Multipart fields

| Field | Required | Description |
|---|---:|---|
| `file` | Yes | Exactly one supported document |
| `title` | No | Optional title for the resulting CV draft |
| `targetRole` | No | Optional target role used when naming or structuring the draft |

Only one file is accepted. Additional file fields are rejected.

### Supported formats

| Format | Typical extensions |
|---|---|
| PDF | `.pdf` |
| Microsoft Word binary | `.doc` |
| Microsoft Word Open XML | `.docx` |
| OpenDocument Text | `.odt` |
| Rich Text Format | `.rtf` |
| Plain text | `.txt` |
| CV Writer JSON | `.json` |

The importer validates the filename extension, reported MIME type, and file signature or container structure. Renaming an unsupported file to a supported extension does not make it valid.

The upload is memory-backed and subject to the API's strict configured byte limit. The web client should limit imports to 10 MiB or less. Oversized files are rejected before parsing.

Encrypted, password-protected, malformed, executable, archive-bomb-like, or unsupported documents are rejected. Extracted text and collection sizes are bounded to protect the service.

### Success

`201 Created`

```json
{
  "document": {
    "id": "cv-id",
    "title": "Imported Product Designer CV",
    "targetRole": "Product Designer",
    "status": "draft",
    "content": {
      "contact": {
        "fullName": "Alex Morgan",
        "email": "alex@example.com",
        "phone": "",
        "location": "London",
        "website": "",
        "linkedin": ""
      },
      "headline": "Product Designer",
      "summary": "Product designer with experience creating accessible services.",
      "experience": [],
      "education": [],
      "projects": [],
      "skills": [
        "Interaction design"
      ],
      "certifications": [],
      "languages": [],
      "links": []
    },
    "createdAt": "2026-11-30T13:00:00.000Z",
    "updatedAt": "2026-11-30T13:00:00.000Z"
  },
  "import": {
    "fileName": "alex-morgan-cv.pdf",
    "format": "pdf",
    "size": 245321
  },
  "warnings": [
    "Review employment dates because one date range could not be identified confidently."
  ]
}
```

`warnings` is always suitable for display to the user and may be an empty array. A successful import is a draft, not a guarantee that every visual layout element or table in the original file was preserved.

### JSON imports

A JSON file may contain either canonical CV content directly or a CV Writer document export. Imported JSON is treated as untrusted data and is normalized using the same limits as manually entered CV content.

### Errors

- `400` if the `file` field is missing, more than one file is supplied, or multipart fields are invalid.
- `403` for an invalid CSRF token.
- `413` if the upload exceeds the configured byte limit.
- `415` for an unsupported extension, MIME type, signature, or container.
- `422` for encrypted, malformed, empty, or unreadable supported documents.
- `503` if the resulting CV or import metadata cannot be persisted.

Example unsupported-format response:

```json
{
  "error": {
    "code": "UNSUPPORTED_DOCUMENT",
    "message": "This document format is not supported. Upload PDF, DOC, DOCX, ODT, RTF, TXT, or JSON."
  }
}
```

---

# Authenticated exports

## `POST /api/cvs/:id/exports`

Generates and downloads an ATS-friendly representation of an owned CV.

### Authorization

An authenticated account is required. Guest sessions may create, import, edit, save, version, and preview CVs, but cannot download exports. The CV must be owned by the authenticated account.

### Required headers

```http
Content-Type: application/json
X-CSRF-Token: <csrfToken>
```

### Request body

```json
{
  "format": "pdf"
}
```

Supported `format` values are:

- `pdf`
- `docx`
- `txt`
- `json`

Format values are lowercase. Other values are rejected.

### Binary success response

`200 OK`

The response body is the generated file bytes, not a JSON envelope.

The response includes:

```http
Content-Disposition: attachment; filename="<safe-generated-name>"
Content-Length: <byte-count>
```

The content type depends on the requested format:

| Format | Content-Type | Typical filename |
|---|---|---|
| PDF | `application/pdf` | `alex-morgan-cv.pdf` |
| DOCX | `application/vnd.openxmlformats-officedocument.wordprocessingml.document` | `alex-morgan-cv.docx` |
| TXT | `text/plain; charset=utf-8` | `alex-morgan-cv.txt` |
| JSON | `application/json; charset=utf-8` | `alex-morgan-cv.json` |

Generated filenames are sanitized and never include path separators or uncontrolled header characters.

The API records export audit metadata but does not persist the generated binary file.

### Browser download example

```js
const response = await fetch(
  "https://cvwriter-api.arx-app.com:4120/api/cvs/cv-id/exports",
  {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-Token": csrfToken
    },
    body: JSON.stringify({ format: "pdf" })
  }
);

if (!response.ok) {
  const error = await response.json();
  throw new Error(error.error?.message || "Export failed.");
}

const blob = await response.blob();
const url = URL.createObjectURL(blob);
const link = document.createElement("a");
link.href = url;
link.download = "cv.pdf";
link.click();
URL.revokeObjectURL(url);
```

Clients should prefer the filename from `Content-Disposition` when it is accessible.

### Errors

Export failures return JSON rather than a partial binary response:

- `400` for an invalid CV identifier or unsupported format.
- `401` if the session is a guest, expired, or unauthenticated.
- `403` for an invalid CSRF token or unauthorized ownership.
- `404` if the CV does not exist or is not owned by the authenticated account.
- `422` if persisted CV content cannot be normalized for export.
- `503` if required persistence or generation services are unavailable.

Example guest response:

```json
{
  "error": {
    "code": "AUTHENTICATION_REQUIRED",
    "message": "Sign up or sign in to download your CV."
  }
}
```

---

# Route summary

| Method | Path | Guest | Authenticated | CSRF |
|---|---|---:|---:|---:|
| `GET` | `/health` | Yes | Yes | No |
| `GET` | `/api/auth/session` | Yes | Yes | No |
| `POST` | `/api/auth/signup` | Yes | Yes | Yes |
| `POST` | `/api/auth/login` | Yes | Yes | Yes |
| `POST` | `/api/auth/logout` | Yes | Yes | Yes |
| `GET` | `/api/cvs` | No | Yes | No |
| `POST` | `/api/cvs` | Yes | Yes | Yes |
| `GET` | `/api/cvs/:id` | Owner only | Owner only | No |
| `PUT` | `/api/cvs/:id` | Owner only | Owner only | Yes |
| `DELETE` | `/api/cvs/:id` | Owner only | Owner only | Yes |
| `POST` | `/api/cvs/:id/duplicate` | Restricted | Owner only | Yes |
| `GET` | `/api/cvs/:id/versions` | Owner only | Owner only | No |
| `POST` | `/api/cvs/:id/versions` | Owner only | Owner only | Yes |
| `POST` | `/api/cvs/:id/versions/:versionId/restore` | Owner only | Owner only | Yes |
| `POST` | `/api/documents/import` | Yes | Yes | Yes |
| `POST` | `/api/cvs/:id/exports` | No | Owner only | Yes |

“Owner only” means ownership is resolved from the database-backed session, never from an email address or owner field supplied in the request.