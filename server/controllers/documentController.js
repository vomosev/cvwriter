'use strict';

const crypto = require('crypto');
const path = require('path');

const documentServiceModule = require('../services/documentService');
const cvServiceModule = require('../services/cvService');

const documentService = documentServiceModule.default || documentServiceModule;
const cvService = cvServiceModule.default || cvServiceModule;

const SUPPORTED_FORMATS = new Set([
  'pdf',
  'doc',
  'docx',
  'odt',
  'rtf',
  'txt',
  'json'
]);

const FORMAT_MIME_TYPES = {
  pdf: new Set(['application/pdf', 'application/octet-stream']),
  doc: new Set([
    'application/msword',
    'application/vnd.ms-office',
    'application/octet-stream'
  ]),
  docx: new Set([
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/zip',
    'application/octet-stream'
  ]),
  odt: new Set([
    'application/vnd.oasis.opendocument.text',
    'application/zip',
    'application/octet-stream'
  ]),
  rtf: new Set([
    'application/rtf',
    'text/rtf',
    'application/x-rtf',
    'text/plain',
    'application/octet-stream'
  ]),
  txt: new Set(['text/plain', 'application/octet-stream']),
  json: new Set([
    'application/json',
    'text/json',
    'text/plain',
    'application/octet-stream'
  ])
};

function createHttpError(status, code, message, details) {
  const error = new Error(message);
  error.status = status;
  error.statusCode = status;
  error.code = code;

  if (details !== undefined) {
    error.details = details;
  }

  return error;
}

function cleanFilename(value) {
  const base = path.basename(String(value || 'document'))
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[\\/]/g, '_')
    .trim();

  return (base || 'document').slice(0, 255);
}

function getFormat(filename) {
  const extension = path.extname(filename).toLowerCase().replace(/^\./, '');
  return SUPPORTED_FORMATS.has(extension) ? extension : null;
}

function startsWith(buffer, signature) {
  if (!Buffer.isBuffer(buffer) || buffer.length < signature.length) {
    return false;
  }

  return signature.every((byte, index) => buffer[index] === byte);
}

function isZip(buffer) {
  return (
    startsWith(buffer, [0x50, 0x4b, 0x03, 0x04]) ||
    startsWith(buffer, [0x50, 0x4b, 0x05, 0x06]) ||
    startsWith(buffer, [0x50, 0x4b, 0x07, 0x08])
  );
}

function isOleCompoundDocument(buffer) {
  return startsWith(buffer, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
}

function trimLeadingAsciiWhitespace(buffer) {
  let offset = 0;

  while (
    offset < buffer.length &&
    (buffer[offset] === 0x20 ||
      buffer[offset] === 0x09 ||
      buffer[offset] === 0x0a ||
      buffer[offset] === 0x0d)
  ) {
    offset += 1;
  }

  return buffer.subarray(offset);
}

function assertTextLike(buffer, format) {
  if (buffer.includes(0x00)) {
    throw createHttpError(
      415,
      'UNSUPPORTED_DOCUMENT',
      `The uploaded ${format.toUpperCase()} file appears to contain binary data.`
    );
  }

  const decoded = buffer.toString('utf8');
  const replacementCharacters = (decoded.match(/\uFFFD/g) || []).length;

  if (replacementCharacters > Math.max(2, Math.floor(decoded.length * 0.01))) {
    throw createHttpError(
      415,
      'UNSUPPORTED_DOCUMENT',
      `The uploaded ${format.toUpperCase()} file is not valid UTF-8 text.`
    );
  }

  return decoded;
}

function assertFileSignature(buffer, format) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw createHttpError(
      400,
      'EMPTY_DOCUMENT',
      'Choose a non-empty document to import.'
    );
  }

  const trimmed = trimLeadingAsciiWhitespace(buffer);

  switch (format) {
    case 'pdf':
      if (!startsWith(trimmed, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
        throw createHttpError(
          415,
          'UNSUPPORTED_DOCUMENT',
          'The file extension indicates PDF, but the file does not have a valid PDF signature.'
        );
      }
      break;

    case 'doc':
      if (!isOleCompoundDocument(buffer)) {
        throw createHttpError(
          415,
          'UNSUPPORTED_DOCUMENT',
          'The file extension indicates a Word DOC file, but its document signature is invalid.'
        );
      }
      break;

    case 'docx':
      if (!isZip(buffer)) {
        throw createHttpError(
          415,
          'UNSUPPORTED_DOCUMENT',
          'The file extension indicates DOCX, but the file is not a valid Office document container.'
        );
      }
      break;

    case 'odt':
      if (!isZip(buffer)) {
        throw createHttpError(
          415,
          'UNSUPPORTED_DOCUMENT',
          'The file extension indicates ODT, but the file is not a valid OpenDocument container.'
        );
      }
      break;

    case 'rtf': {
      const header = trimmed.subarray(0, 6).toString('ascii').toLowerCase();
      if (!header.startsWith('{\\rtf')) {
        throw createHttpError(
          415,
          'UNSUPPORTED_DOCUMENT',
          'The file extension indicates RTF, but the file does not have a valid RTF signature.'
        );
      }
      break;
    }

    case 'json': {
      const text = assertTextLike(buffer, format).replace(/^\uFEFF/, '').trim();
      if (!(text.startsWith('{') || text.startsWith('['))) {
        throw createHttpError(
          415,
          'UNSUPPORTED_DOCUMENT',
          'The JSON document does not have a valid JSON signature.'
        );
      }

      try {
        JSON.parse(text);
      } catch (error) {
        throw createHttpError(
          422,
          'MALFORMED_DOCUMENT',
          'The uploaded JSON document is malformed.'
        );
      }
      break;
    }

    case 'txt':
      assertTextLike(buffer, format);
      break;

    default:
      throw createHttpError(
        415,
        'UNSUPPORTED_DOCUMENT',
        'This document format is not supported.'
      );
  }
}

function assertMimeType(format, mimeType) {
  const normalizedMimeType = String(mimeType || 'application/octet-stream')
    .split(';', 1)[0]
    .trim()
    .toLowerCase();

  const acceptedTypes = FORMAT_MIME_TYPES[format];

  if (!acceptedTypes || !acceptedTypes.has(normalizedMimeType)) {
    throw createHttpError(
      415,
      'UNSUPPORTED_DOCUMENT',
      `The supplied content type is not valid for a ${format.toUpperCase()} document.`
    );
  }

  return normalizedMimeType;
}

function getIdentity(req) {
  const session = req.session || null;
  const user = req.user || req.account || null;
  const accountEmail =
    (user && (user.email || user.EMAILADDRESS)) ||
    (session &&
      (session.accountEmail ||
        session.email ||
        session.EMAILADDRESS ||
        session.ownerEmail)) ||
    null;

  const sessionId =
    session &&
    (session.id ||
      session.ID ||
      session.sessionId ||
      session.uuid ||
      session.UUID);

  if (!session) {
    throw createHttpError(
      401,
      'SESSION_REQUIRED',
      'A guest or authenticated session is required to import a document.'
    );
  }

  return {
    session,
    user,
    accountEmail: accountEmail
      ? String(accountEmail).trim().toLowerCase()
      : null,
    sessionId: sessionId || null,
    authenticated: Boolean(accountEmail)
  };
}

function findMethod(service, names) {
  for (const name of names) {
    if (service && typeof service[name] === 'function') {
      return service[name].bind(service);
    }
  }

  return null;
}

async function extractAndStructureDocument(input) {
  const method = findMethod(documentService, [
    'extractAndStructure',
    'processDocument',
    'importDocument',
    'parseDocument'
  ]);

  if (!method) {
    throw createHttpError(
      500,
      'SERVICE_UNAVAILABLE',
      'Document import is not configured correctly.'
    );
  }

  if (method.length >= 2) {
    return method(input.buffer, {
      format: input.format,
      filename: input.filename,
      mimeType: input.mimeType,
      size: input.size
    });
  }

  return method(input);
}

async function normalizeCv(extractedCv) {
  const method = findMethod(cvService, [
    'normalizeCv',
    'normalizeContent',
    'normalizeDocument'
  ]);

  if (!method) {
    return extractedCv;
  }

  return method(extractedCv);
}

async function createImportedDraft(identity, cv, metadata) {
  const atomicMethod = findMethod(cvService, [
    'createImportedDraft',
    'createFromImport'
  ]);

  if (atomicMethod) {
    return atomicMethod({
      identity,
      session: identity.session,
      user: identity.user,
      accountEmail: identity.accountEmail,
      sessionId: identity.sessionId,
      cv,
      content: cv,
      importMetadata: metadata,
      metadata,
      title: metadata.suggestedTitle
    });
  }

  const createMethod = findMethod(cvService, [
    'createDocument',
    'createCv',
    'create'
  ]);

  if (!createMethod) {
    throw createHttpError(
      500,
      'SERVICE_UNAVAILABLE',
      'CV draft creation is not configured correctly.'
    );
  }

  const createPayload = {
    title: metadata.suggestedTitle,
    status: 'draft',
    cv,
    content: cv,
    source: 'import'
  };

  const document =
    createMethod.length >= 2
      ? await createMethod(identity, createPayload)
      : await createMethod({
          identity,
          session: identity.session,
          user: identity.user,
          accountEmail: identity.accountEmail,
          sessionId: identity.sessionId,
          ...createPayload
        });

  const documentId =
    document &&
    (document.id ||
      document.ID ||
      document.documentId ||
      document.cvId ||
      (document.document &&
        (document.document.id ||
          document.document.ID ||
          document.document.documentId)));

  if (!documentId) {
    throw createHttpError(
      500,
      'IMPORT_RECORD_FAILED',
      'The imported CV draft was created without a valid identifier.'
    );
  }

  const recordMethod = findMethod(cvService, [
    'recordImport',
    'createImportRecord',
    'saveImportMetadata'
  ]);

  if (!recordMethod) {
    throw createHttpError(
      500,
      'SERVICE_UNAVAILABLE',
      'Import audit recording is not configured correctly.'
    );
  }

  const recordPayload = {
    documentId,
    cvId: documentId,
    identity,
    session: identity.session,
    accountEmail: identity.accountEmail,
    sessionId: identity.sessionId,
    ...metadata
  };

  if (recordMethod.length >= 2) {
    await recordMethod(documentId, metadata, identity);
  } else {
    await recordMethod(recordPayload);
  }

  return document;
}

function deriveTitle(cv, filename) {
  const contact = cv && typeof cv === 'object' ? cv.contact || {} : {};
  const fullName = String(
    contact.fullName ||
      contact.name ||
      cv.fullName ||
      cv.name ||
      ''
  ).trim();
  const headline = String(cv && (cv.headline || cv.targetRole || '')).trim();

  if (fullName && headline) {
    return `${fullName} — ${headline}`.slice(0, 200);
  }

  if (fullName) {
    return `${fullName} CV`.slice(0, 200);
  }

  const base = path.basename(filename, path.extname(filename)).trim();
  return `${base || 'Imported'} CV`.slice(0, 200);
}

function normalizeWarnings(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((warning) => {
      if (typeof warning === 'string') {
        return warning.trim();
      }

      if (warning && typeof warning.message === 'string') {
        return warning.message.trim();
      }

      return '';
    })
    .filter(Boolean)
    .slice(0, 50);
}

async function importDocument(req, res, next) {
  try {
    if (!req.file) {
      throw createHttpError(
        400,
        'DOCUMENT_REQUIRED',
        'Choose a PDF, DOC, DOCX, ODT, RTF, TXT, or JSON file to import.'
      );
    }

    if (!Buffer.isBuffer(req.file.buffer)) {
      throw createHttpError(
        400,
        'INVALID_UPLOAD',
        'The uploaded document could not be read.'
      );
    }

    const identity = getIdentity(req);
    const filename = cleanFilename(req.file.originalname);
    const format = getFormat(filename);

    if (!format) {
      throw createHttpError(
        415,
        'UNSUPPORTED_DOCUMENT',
        'Supported import formats are PDF, DOC, DOCX, ODT, RTF, TXT, and JSON.'
      );
    }

    const mimeType = assertMimeType(format, req.file.mimetype);
    assertFileSignature(req.file.buffer, format);

    const extraction = await extractAndStructureDocument({
      buffer: req.file.buffer,
      format,
      filename,
      mimeType,
      size: req.file.size || req.file.buffer.length
    });

    if (!extraction || typeof extraction !== 'object') {
      throw createHttpError(
        422,
        'DOCUMENT_EXTRACTION_FAILED',
        'No usable CV information could be extracted from this document.'
      );
    }

    const extractedCv =
      extraction.cv ||
      extraction.content ||
      extraction.data ||
      extraction.document;

    if (!extractedCv || typeof extractedCv !== 'object') {
      throw createHttpError(
        422,
        'DOCUMENT_EXTRACTION_FAILED',
        'No usable CV information could be extracted from this document.'
      );
    }

    const normalizedCv = await normalizeCv(extractedCv);
    const warnings = normalizeWarnings(extraction.warnings);
    const size = req.file.size || req.file.buffer.length;
    const checksum = crypto
      .createHash('sha256')
      .update(req.file.buffer)
      .digest('hex');

    const metadata = {
      originalFilename: filename,
      filename,
      format,
      mimeType,
      sizeBytes: size,
      checksumSha256: checksum,
      warnings,
      suggestedTitle: deriveTitle(normalizedCv, filename)
    };

    const created = await createImportedDraft(
      identity,
      normalizedCv,
      metadata
    );

    const document =
      created && created.document ? created.document : created;

    res.status(201).json({
      document,
      cv:
        (document &&
          (document.cv || document.content || document.data)) ||
        normalizedCv,
      warnings,
      import: {
        filename,
        format,
        mimeType,
        sizeBytes: size
      }
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  importDocument,
  handleImport: importDocument
};