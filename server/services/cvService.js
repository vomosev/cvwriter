'use strict';

const crypto = require('crypto');
const { pool } = require('../config/db');

const MAX_CONTENT_BYTES = 1024 * 1024;
const MAX_TITLE_LENGTH = 200;
const MAX_TARGET_ROLE_LENGTH = 200;
const MAX_SUMMARY_LENGTH = 5000;
const MAX_DESCRIPTION_LENGTH = 10000;
const MAX_ITEMS_PER_SECTION = 100;
const ALLOWED_STATUSES = new Set(['draft', 'active', 'archived']);

const SECTION_ORDER = Object.freeze([
  'contact',
  'headline',
  'summary',
  'experience',
  'education',
  'projects',
  'skills',
  'certifications',
  'languages',
  'links'
]);

function serviceError(message, status = 400, code = 'VALIDATION_ERROR', details) {
  const error = new Error(message);
  error.status = status;
  error.statusCode = status;
  error.code = code;
  if (details !== undefined) error.details = details;
  return error;
}

function normalizeWhitespace(value, maxLength = 1000, multiline = false) {
  if (value === null || value === undefined) return '';
  let text = String(value).replace(/\u0000/g, '');

  if (multiline) {
    text = text
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((line) => line.replace(/[^\S\n]+/g, ' ').trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  } else {
    text = text.replace(/\s+/g, ' ').trim();
  }

  return text.slice(0, maxLength);
}

function normalizeEmail(value) {
  return normalizeWhitespace(value, 200).toLowerCase();
}

function normalizeUrl(value) {
  const text = normalizeWhitespace(value, 2048);
  if (!text) return '';

  try {
    const candidate = /^[a-z][a-z0-9+.-]*:/i.test(text)
      ? text
      : `https://${text}`;
    const url = new URL(candidate);
    if (!['http:', 'https:'].includes(url.protocol)) return '';
    return url.toString();
  } catch {
    return '';
  }
}

function normalizeDate(value) {
  const text = normalizeWhitespace(value, 30);
  if (!text) return '';
  if (/^\d{4}(-\d{2})?(-\d{2})?$/.test(text)) return text;
  return text;
}

function normalizeId(value) {
  const text = normalizeWhitespace(value, 100);
  return text || crypto.randomUUID();
}

function asArray(value) {
  return Array.isArray(value) ? value.slice(0, MAX_ITEMS_PER_SECTION) : [];
}

function normalizeStringArray(value, maxLength = 500) {
  const values = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[\n,;]+/)
      : [];

  const seen = new Set();
  const result = [];

  for (const item of values.slice(0, MAX_ITEMS_PER_SECTION)) {
    const text = normalizeWhitespace(
      typeof item === 'object' && item !== null
        ? item.name || item.label || item.value || ''
        : item,
      maxLength
    );
    const key = text.toLowerCase();
    if (text && !seen.has(key)) {
      seen.add(key);
      result.push(text);
    }
  }

  return result;
}

function normalizeSummary(value) {
  let summary = normalizeWhitespace(value, MAX_SUMMARY_LENGTH, true);
  summary = summary
    .replace(/^(professional\s+)?summary\s*[:\-]\s*/i, '')
    .replace(/[ \t]+([,.;:!?])/g, '$1')
    .replace(/([.!?]){2,}/g, '$1')
    .trim();

  return summary;
}

function normalizeContact(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  return {
    fullName: normalizeWhitespace(
      source.fullName || source.name || source.full_name,
      200
    ),
    email: normalizeEmail(source.email),
    phone: normalizeWhitespace(
      source.phone || source.phoneNumber || source.telephone,
      100
    ),
    location: normalizeWhitespace(
      source.location || source.address,
      300
    ),
    website: normalizeUrl(source.website || source.portfolio),
    linkedin: normalizeUrl(
      source.linkedin || source.linkedIn || source.linkedinUrl
    )
  };
}

function normalizeExperienceItem(item = {}) {
  const source = item && typeof item === 'object' ? item : {};
  const highlights = normalizeStringArray(
    source.highlights || source.achievements || source.bullets,
    1000
  );

  return {
    id: normalizeId(source.id),
    company: normalizeWhitespace(
      source.company || source.employer || source.organization,
      250
    ),
    role: normalizeWhitespace(
      source.role || source.title || source.position,
      250
    ),
    location: normalizeWhitespace(source.location, 250),
    startDate: normalizeDate(source.startDate || source.start),
    endDate: normalizeDate(source.endDate || source.end),
    current: Boolean(source.current || source.isCurrent),
    description: normalizeWhitespace(
      source.description || source.details,
      MAX_DESCRIPTION_LENGTH,
      true
    ),
    highlights
  };
}

function normalizeEducationItem(item = {}) {
  const source = item && typeof item === 'object' ? item : {};
  return {
    id: normalizeId(source.id),
    institution: normalizeWhitespace(
      source.institution || source.school || source.organization,
      250
    ),
    qualification: normalizeWhitespace(
      source.qualification || source.degree || source.course,
      250
    ),
    field: normalizeWhitespace(
      source.field || source.fieldOfStudy || source.subject,
      250
    ),
    location: normalizeWhitespace(source.location, 250),
    startDate: normalizeDate(source.startDate || source.start),
    endDate: normalizeDate(source.endDate || source.end),
    description: normalizeWhitespace(
      source.description || source.details,
      MAX_DESCRIPTION_LENGTH,
      true
    )
  };
}

function normalizeProjectItem(item = {}) {
  const source = item && typeof item === 'object' ? item : {};
  return {
    id: normalizeId(source.id),
    name: normalizeWhitespace(source.name || source.title, 250),
    role: normalizeWhitespace(source.role, 250),
    startDate: normalizeDate(source.startDate || source.start),
    endDate: normalizeDate(source.endDate || source.end),
    description: normalizeWhitespace(
      source.description || source.details,
      MAX_DESCRIPTION_LENGTH,
      true
    ),
    highlights: normalizeStringArray(
      source.highlights || source.achievements || source.bullets,
      1000
    ),
    url: normalizeUrl(source.url || source.link)
  };
}

function normalizeCertificationItem(item = {}) {
  const source = item && typeof item === 'object'
    ? item
    : { name: item };

  return {
    id: normalizeId(source.id),
    name: normalizeWhitespace(source.name || source.title, 250),
    issuer: normalizeWhitespace(
      source.issuer || source.organization,
      250
    ),
    date: normalizeDate(source.date || source.issueDate),
    expiryDate: normalizeDate(source.expiryDate || source.expires),
    credentialId: normalizeWhitespace(source.credentialId, 250),
    url: normalizeUrl(source.url || source.credentialUrl)
  };
}

function normalizeLanguageItem(item = {}) {
  const source = item && typeof item === 'object'
    ? item
    : { name: item };

  return {
    id: normalizeId(source.id),
    name: normalizeWhitespace(
      source.name || source.language,
      150
    ),
    proficiency: normalizeWhitespace(
      source.proficiency || source.level,
      150
    )
  };
}

function normalizeLinkItem(item = {}) {
  const source = item && typeof item === 'object'
    ? item
    : { url: item };

  return {
    id: normalizeId(source.id),
    label: normalizeWhitespace(
      source.label || source.name || source.title,
      150
    ),
    url: normalizeUrl(source.url || source.href)
  };
}

function normalizeSkills(value) {
  if (!Array.isArray(value)) return normalizeStringArray(value, 200);

  const hasGroups = value.some(
    (item) => item && typeof item === 'object' && !Array.isArray(item)
  );

  if (!hasGroups) return normalizeStringArray(value, 200);

  return value
    .slice(0, MAX_ITEMS_PER_SECTION)
    .map((item) => {
      const source = item && typeof item === 'object' ? item : {};
      return {
        id: normalizeId(source.id),
        name: normalizeWhitespace(
          source.name || source.category || source.label,
          150
        ),
        items: normalizeStringArray(
          source.items || source.skills || source.values,
          200
        )
      };
    })
    .filter((group) => group.name || group.items.length);
}

function normalizeCvData(input) {
  if (input === null || input === undefined) input = {};
  if (typeof input === 'string') {
    try {
      input = JSON.parse(input);
    } catch {
      throw serviceError('CV content must be valid JSON.');
    }
  }

  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw serviceError('CV content must be an object.');
  }

  const contactSource =
    input.contact || input.personalDetails || input.personal || {};

  const normalized = {
    contact: normalizeContact(contactSource),
    headline: normalizeWhitespace(
      input.headline || input.targetRole || input.professionalTitle,
      250
    ),
    summary: normalizeSummary(
      input.summary || input.profile || input.objective
    ),
    experience: asArray(
      input.experience || input.employment || input.workExperience
    ).map(normalizeExperienceItem),
    education: asArray(input.education).map(normalizeEducationItem),
    projects: asArray(input.projects).map(normalizeProjectItem),
    skills: normalizeSkills(input.skills),
    certifications: asArray(
      input.certifications || input.certificates
    ).map(normalizeCertificationItem),
    languages: asArray(input.languages).map(normalizeLanguageItem),
    links: asArray(input.links).map(normalizeLinkItem)
  };

  validateCvData(normalized);
  return normalized;
}

function validateCvData(content) {
  let serialized;
  try {
    serialized = JSON.stringify(content);
  } catch {
    throw serviceError('CV content could not be serialized.');
  }

  if (Buffer.byteLength(serialized, 'utf8') > MAX_CONTENT_BYTES) {
    throw serviceError(
      'CV content is too large.',
      413,
      'CONTENT_TOO_LARGE'
    );
  }

  const sections = [
    'experience',
    'education',
    'projects',
    'certifications',
    'languages',
    'links'
  ];

  for (const section of sections) {
    if (!Array.isArray(content[section])) {
      throw serviceError(`The ${section} section must be an array.`);
    }
    if (content[section].length > MAX_ITEMS_PER_SECTION) {
      throw serviceError(
        `The ${section} section contains too many items.`
      );
    }
  }

  if (
    content.contact.email &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(content.contact.email)
  ) {
    throw serviceError('The contact email address is invalid.');
  }

  return true;
}

function parseJson(value, fallback = {}) {
  if (value === null || value === undefined) return fallback;
  if (Buffer.isBuffer(value)) value = value.toString('utf8');
  if (typeof value === 'object') return value;

  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function identityEmail(identity = {}) {
  return normalizeEmail(
    identity.email ||
      identity.accountEmail ||
      identity.ownerEmail ||
      identity.user?.email ||
      identity.account?.email ||
      identity.session?.accountEmail ||
      identity.session?.ownerEmail
  );
}

function identitySessionId(identity = {}) {
  return normalizeWhitespace(
    identity.sessionId ||
      identity.guestSessionId ||
      identity.session?.id ||
      identity.session?.sessionId ||
      identity.id,
    200
  );
}

function canAccessDocument(document, identity, options = {}) {
  if (!document || !identity) return false;

  const ownerEmail = normalizeEmail(
    document.owner_email || document.ownerEmail
  );
  const guestSessionId = normalizeWhitespace(
    document.guest_session_id || document.guestSessionId,
    200
  );
  const email = identityEmail(identity);
  const sessionId = identitySessionId(identity);

  if (ownerEmail) return Boolean(email && ownerEmail === email);
  if (guestSessionId) {
    return Boolean(sessionId && guestSessionId === sessionId);
  }

  return Boolean(options.allowUnowned);
}

function assertAccess(document, identity) {
  if (!canAccessDocument(document, identity)) {
    throw serviceError(
      'You do not have permission to access this CV.',
      403,
      'FORBIDDEN'
    );
  }
  return true;
}

function publicDocument(row) {
  if (!row) return null;

  return {
    id: String(row.id),
    title: row.title || 'Untitled CV',
    targetRole: row.target_role || '',
    status: row.status || 'draft',
    content: parseJson(row.content, {}),
    ownerEmail: row.owner_email || null,
    guestOwned: !row.owner_email,
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null
  };
}

function publicVersion(row) {
  return {
    id: String(row.id),
    documentId: String(row.document_id),
    versionNumber: Number(row.version_number),
    label: row.label || '',
    content: parseJson(row.content, {}),
    createdAt: row.created_at || null
  };
}

function normalizeDocumentId(id) {
  const normalized = normalizeWhitespace(id, 100);
  if (!normalized || !/^[A-Za-z0-9_-]{1,100}$/.test(normalized)) {
    throw serviceError('A valid CV identifier is required.');
  }
  return normalized;
}

function normalizeStatus(status) {
  const normalized = normalizeWhitespace(status || 'draft', 30).toLowerCase();
  if (!ALLOWED_STATUSES.has(normalized)) {
    throw serviceError('CV status must be draft, active, or archived.');
  }
  return normalized;
}

function ownerValues(identity) {
  const ownerEmail = identityEmail(identity);
  const guestSessionId = identitySessionId(identity);

  if (!ownerEmail && !guestSessionId) {
    throw serviceError(
      'A valid session is required.',
      401,
      'AUTHENTICATION_REQUIRED'
    );
  }

  return {
    ownerEmail: ownerEmail || null,
    guestSessionId: ownerEmail ? null : guestSessionId
  };
}

async function withTransaction(work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    try {
      await connection.rollback();
    } catch {
      // Preserve the original database or validation error.
    }
    throw error;
  } finally {
    connection.release();
  }
}

async function findDocument(connection, id, lock = false) {
  const [rows] = await connection.execute(
    `SELECT id, owner_email, guest_session_id, title, target_role,
            status, content, created_at, updated_at
       FROM cv_documents
      WHERE id = ? AND deleted_at IS NULL
      ${lock ? 'FOR UPDATE' : ''}`,
    [normalizeDocumentId(id)]
  );
  return rows[0] || null;
}

async function insertVersion(connection, document, label, createdByEmail) {
  const [numberRows] = await connection.execute(
    `SELECT COALESCE(MAX(version_number), 0) + 1 AS next_version
       FROM cv_versions
      WHERE document_id = ?
      FOR UPDATE`,
    [document.id]
  );

  const versionNumber = Number(numberRows[0].next_version);
  const versionId = crypto.randomUUID();

  await connection.execute(
    `INSERT INTO cv_versions
       (id, document_id, version_number, label, content,
        created_by_email, created_at)
     VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
    [
      versionId,
      document.id,
      versionNumber,
      normalizeWhitespace(label || `Version ${versionNumber}`, 200),
      JSON.stringify(parseJson(document.content, {})),
      createdByEmail || null
    ]
  );

  return {
    id: versionId,
    documentId: String(document.id),
    versionNumber,
    label: normalizeWhitespace(label || `Version ${versionNumber}`, 200),
    content: parseJson(document.content, {}),
    createdAt: new Date().toISOString()
  };
}

class CvService {
  static normalizeCvData(input) {
    return normalizeCvData(input);
  }

  static validateCvData(input) {
    return validateCvData(input);
  }

  static canAccessDocument(document, identity, options) {
    return canAccessDocument(document, identity, options);
  }

  static async listDocuments(identity, options = {}) {
    const email = identityEmail(identity);
    if (!email) {
      throw serviceError(
        'Sign in to view your CV library.',
        401,
        'AUTHENTICATION_REQUIRED'
      );
    }

    const limit = Math.min(
      Math.max(Number.parseInt(options.limit, 10) || 100, 1),
      200
    );
    const offset = Math.max(Number.parseInt(options.offset, 10) || 0, 0);

    const [rows] = await pool.execute(
      `SELECT id, owner_email, guest_session_id, title, target_role,
              status, content, created_at, updated_at
         FROM cv_documents
        WHERE owner_email = ? AND deleted_at IS NULL
        ORDER BY updated_at DESC, created_at DESC
        LIMIT ? OFFSET ?`,
      [email, limit, offset]
    );

    return rows.map(publicDocument);
  }

  static async createDocument(input = {}, identity = {}) {
    const ownership = ownerValues(identity);
    const content = normalizeCvData(
      input.content || input.cv || input.data || {}
    );
    const id = crypto.randomUUID();
    const title =
      normalizeWhitespace(input.title, MAX_TITLE_LENGTH) ||
      content.headline ||
      'Untitled CV';
    const targetRole =
      normalizeWhitespace(
        input.targetRole || input.target_role,
        MAX_TARGET_ROLE_LENGTH
      ) || content.headline;
    const status = normalizeStatus(input.status);

    await pool.execute(
      `INSERT INTO cv_documents
         (id, owner_email, guest_session_id, title, target_role,
          status, content, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      [
        id,
        ownership.ownerEmail,
        ownership.guestSessionId,
        title,
        targetRole,
        status,
        JSON.stringify(content)
      ]
    );

    return {
      id,
      title,
      targetRole,
      status,
      content,
      ownerEmail: ownership.ownerEmail,
      guestOwned: !ownership.ownerEmail,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  static async getDocument(id, identity) {
    const normalizedId = normalizeDocumentId(id);
    const [rows] = await pool.execute(
      `SELECT id, owner_email, guest_session_id, title, target_role,
              status, content, created_at, updated_at
         FROM cv_documents
        WHERE id = ? AND deleted_at IS NULL
        LIMIT 1`,
      [normalizedId]
    );

    if (!rows[0]) {
      throw serviceError('CV not found.', 404, 'NOT_FOUND');
    }

    assertAccess(rows[0], identity);
    return publicDocument(rows[0]);
  }

  static async updateDocument(id, input = {}, identity = {}) {
    return withTransaction(async (connection) => {
      const document = await findDocument(connection, id, true);
      if (!document) {
        throw serviceError('CV not found.', 404, 'NOT_FOUND');
      }
      assertAccess(document, identity);

      const content = Object.prototype.hasOwnProperty.call(input, 'content')
        ? normalizeCvData(input.content)
        : normalizeCvData(parseJson(document.content, {}));

      const title = Object.prototype.hasOwnProperty.call(input, 'title')
        ? normalizeWhitespace(input.title, MAX_TITLE_LENGTH) || 'Untitled CV'
        : document.title;

      const targetRole =
        Object.prototype.hasOwnProperty.call(input, 'targetRole') ||
        Object.prototype.hasOwnProperty.call(input, 'target_role')
          ? normalizeWhitespace(
              input.targetRole || input.target_role,
              MAX_TARGET_ROLE_LENGTH
            )
          : document.target_role;

      const status = Object.prototype.hasOwnProperty.call(input, 'status')
        ? normalizeStatus(input.status)
        : document.status;

      await connection.execute(
        `UPDATE cv_documents
            SET title = ?, target_role = ?, status = ?, content = ?,
                updated_at = CURRENT_TIMESTAMP
          WHERE id = ? AND deleted_at IS NULL`,
        [
          title,
          targetRole,
          status,
          JSON.stringify(content),
          document.id
        ]
      );

      return publicDocument({
        ...document,
        title,
        target_role: targetRole,
        status,
        content,
        updated_at: new Date().toISOString()
      });
    });
  }

  static async deleteDocument(id, identity) {
    return withTransaction(async (connection) => {
      const document = await findDocument(connection, id, true);
      if (!document) {
        throw serviceError('CV not found.', 404, 'NOT_FOUND');
      }
      assertAccess(document, identity);

      await connection.execute(
        `UPDATE cv_documents
            SET deleted_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP
          WHERE id = ?`,
        [document.id]
      );

      return { id: String(document.id), deleted: true };
    });
  }

  static async duplicateDocument(id, identity, input = {}) {
    return withTransaction(async (connection) => {
      const source = await findDocument(connection, id, true);
      if (!source) {
        throw serviceError('CV not found.', 404, 'NOT_FOUND');
      }
      assertAccess(source, identity);

      const ownership = ownerValues(identity);
      const duplicateId = crypto.randomUUID();
      const sourceContent = normalizeCvData(parseJson(source.content, {}));
      const title =
        normalizeWhitespace(input.title, MAX_TITLE_LENGTH) ||
        `${source.title || 'Untitled CV'} copy`;

      await connection.execute(
        `INSERT INTO cv_documents
           (id, owner_email, guest_session_id, title, target_role,
            status, content, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'draft', ?, CURRENT_TIMESTAMP,
                 CURRENT_TIMESTAMP)`,
        [
          duplicateId,
          ownership.ownerEmail,
          ownership.guestSessionId,
          title,
          source.target_role || '',
          JSON.stringify(sourceContent)
        ]
      );

      return {
        id: duplicateId,
        title,
        targetRole: source.target_role || '',
        status: 'draft',
        content: sourceContent,
        ownerEmail: ownership.ownerEmail,
        guestOwned: !ownership.ownerEmail,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
    });
  }

  static async listVersions(documentId, identity) {
    const document = await this.getDocument(documentId, identity);

    const [rows] = await pool.execute(
      `SELECT id, document_id, version_number, label, content, created_at
         FROM cv_versions
        WHERE document_id = ?
        ORDER BY version_number DESC`,
      [document.id]
    );

    return rows.map(publicVersion);
  }

  static async createVersion(documentId, identity, input = {}) {
    return withTransaction(async (connection) => {
      const document = await findDocument(connection, documentId, true);
      if (!document) {
        throw serviceError('CV not found.', 404, 'NOT_FOUND');
      }
      assertAccess(document, identity);

      return insertVersion(
        connection,
        document,
        input.label,
        identityEmail(identity)
      );
    });
  }

  static async restoreVersion(documentId, versionId, identity) {
    const normalizedVersionId = normalizeDocumentId(versionId);

    return withTransaction(async (connection) => {
      const document = await findDocument(connection, documentId, true);
      if (!document) {
        throw serviceError('CV not found.', 404, 'NOT_FOUND');
      }
      assertAccess(document, identity);

      const [versionRows] = await connection.execute(
        `SELECT id, document_id, version_number, label, content, created_at
           FROM cv_versions
          WHERE id = ? AND document_id = ?
          LIMIT 1
          FOR UPDATE`,
        [normalizedVersionId, document.id]
      );

      const version = versionRows[0];
      if (!version) {
        throw serviceError('CV version not found.', 404, 'NOT_FOUND');
      }

      await insertVersion(
        connection,
        document,
        `Before restoring version ${version.version_number}`,
        identityEmail(identity)
      );

      const restoredContent = normalizeCvData(parseJson(version.content, {}));

      await connection.execute(
        `UPDATE cv_documents
            SET content = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ? AND deleted_at IS NULL`,
        [JSON.stringify(restoredContent), document.id]
      );

      return publicDocument({
        ...document,
        content: restoredContent,
        updated_at: new Date().toISOString()
      });
    });
  }

  static async claimGuestDocuments(guestSessionId, email) {
    const normalizedSessionId = normalizeWhitespace(guestSessionId, 200);
    const normalizedEmail = normalizeEmail(email);

    if (!normalizedSessionId || !normalizedEmail) {
      return { claimed: 0 };
    }

    return withTransaction(async (connection) => {
      const [result] = await connection.execute(
        `UPDATE cv_documents
            SET owner_email = ?, guest_session_id = NULL,
                updated_at = CURRENT_TIMESTAMP
          WHERE guest_session_id = ?
            AND owner_email IS NULL
            AND deleted_at IS NULL`,
        [normalizedEmail, normalizedSessionId]
      );

      await connection.execute(
        `UPDATE cv_imports
            SET owner_email = ?, guest_session_id = NULL
          WHERE guest_session_id = ? AND owner_email IS NULL`,
        [normalizedEmail, normalizedSessionId]
      );

      return { claimed: Number(result.affectedRows || 0) };
    });
  }

  static async recordImport(input = {}, identity = {}, connection = null) {
    const documentId = normalizeDocumentId(input.documentId || input.document_id);
    const ownership = ownerValues(identity);
    const importId = crypto.randomUUID();
    const warnings = Array.isArray(input.warnings)
      ? input.warnings
          .slice(0, 100)
          .map((warning) => normalizeWhitespace(warning, 1000))
          .filter(Boolean)
      : [];

    const values = [
      importId,
      documentId,
      ownership.ownerEmail,
      ownership.guestSessionId,
      normalizeWhitespace(input.originalFilename || input.filename, 255),
      normalizeWhitespace(input.format, 30).toLowerCase(),
      normalizeWhitespace(input.mimeType || input.mime_type, 150),
      Math.max(0, Number.parseInt(input.sizeBytes || input.size_bytes, 10) || 0),
      JSON.stringify(warnings)
    ];

    const executor = connection || pool;
    await executor.execute(
      `INSERT INTO cv_imports
         (id, document_id, owner_email, guest_session_id,
          original_filename, format, mime_type, size_bytes,
          warnings, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      values
    );

    return {
      id: importId,
      documentId,
      warnings,
      createdAt: new Date().toISOString()
    };
  }

  static async recordExport(input = {}, identity = {}, connection = null) {
    const email = identityEmail(identity);
    if (!email) {
      throw serviceError(
        'Sign in to export a CV.',
        401,
        'AUTHENTICATION_REQUIRED'
      );
    }

    const documentId = normalizeDocumentId(input.documentId || input.document_id);
    const format = normalizeWhitespace(input.format, 10).toLowerCase();
    if (!['pdf', 'docx', 'txt', 'json'].includes(format)) {
      throw serviceError('Unsupported export format.');
    }

    const exportId = crypto.randomUUID();
    const executor = connection || pool;

    await executor.execute(
      `INSERT INTO cv_exports
         (id, document_id, owner_email, format, file_name,
          byte_size, created_at)
       VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [
        exportId,
        documentId,
        email,
        format,
        normalizeWhitespace(input.fileName || input.file_name, 255),
        Math.max(
          0,
          Number.parseInt(input.byteSize || input.byte_size, 10) || 0
        )
      ]
    );

    return {
      id: exportId,
      documentId,
      format,
      createdAt: new Date().toISOString()
    };
  }

  static async assertDocumentOwnership(documentId, identity) {
    return this.getDocument(documentId, identity);
  }
}

module.exports = CvService;
module.exports.CvService = CvService;
module.exports.SECTION_ORDER = SECTION_ORDER;
module.exports.normalizeCvData = normalizeCvData;
module.exports.validateCvData = validateCvData;
module.exports.canAccessDocument = canAccessDocument;
module.exports.assertAccess = assertAccess;
module.exports.serviceError = serviceError;