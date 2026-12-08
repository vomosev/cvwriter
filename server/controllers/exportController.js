'use strict';

const CvService = require('../services/cvService');
const ExportService = require('../services/exportService');

const FORMATS = Object.freeze({
  pdf: {
    extension: 'pdf',
    contentType: 'application/pdf'
  },
  docx: {
    extension: 'docx',
    contentType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  },
  txt: {
    extension: 'txt',
    contentType: 'text/plain; charset=utf-8'
  },
  json: {
    extension: 'json',
    contentType: 'application/json; charset=utf-8'
  }
});

function createHttpError(statusCode, code, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.status = statusCode;
  error.code = code;
  return error;
}

function getAuthenticatedEmail(req) {
  const email =
    req.user?.email ||
    req.user?.EMAILADDRESS ||
    req.auth?.email ||
    req.auth?.accountEmail ||
    req.session?.accountEmail ||
    req.session?.email ||
    req.session?.EMAILADDRESS ||
    null;

  return typeof email === 'string' && email.trim()
    ? email.trim().toLowerCase()
    : null;
}

function getSessionGuestId(req) {
  const guestId =
    req.session?.guestId ||
    req.session?.guest_id ||
    null;

  return typeof guestId === 'string' && guestId.trim()
    ? guestId.trim()
    : null;
}

function getSessionId(req) {
  const sessionId =
    req.session?.id ||
    req.session?.sessionId ||
    null;

  if (typeof sessionId === 'string' && sessionId.trim()) {
    return sessionId.trim();
  }

  return typeof sessionId === 'number' && Number.isFinite(sessionId)
    ? String(sessionId)
    : null;
}

function validateDocumentId(value) {
  const id = String(value || '').trim();

  if (!id || id.length > 64 || !/^[a-zA-Z0-9_-]+$/.test(id)) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'A valid CV identifier is required.');
  }

  return id;
}

function getCvContent(document) {
  let content =
    document.content ??
    document.cvContent ??
    document.cv_content ??
    document.data ??
    document.cv ??
    null;

  if (typeof content === 'string') {
    try {
      content = JSON.parse(content);
    } catch {
      throw createHttpError(
        500,
        'INVALID_CV_DATA',
        'The saved CV could not be prepared for export.'
      );
    }
  }

  if (!content || typeof content !== 'object' || Array.isArray(content)) {
    throw createHttpError(
      500,
      'INVALID_CV_DATA',
      'The saved CV could not be prepared for export.'
    );
  }

  return content;
}

function getSuggestedTitle(document, content) {
  return (
    document.title ||
    content.title ||
    content.personalDetails?.fullName ||
    content.contact?.fullName ||
    content.contactDetails?.fullName ||
    'cv'
  );
}

function createSafeBaseName(value) {
  const normalized = String(value || 'cv')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\r\n\t]/g, ' ')
    .replace(/[^a-zA-Z0-9 _-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-_.]+|[-_.]+$/g, '')
    .slice(0, 80);

  return normalized || 'cv';
}

async function loadOwnedDocument(id, identity) {
  if (typeof CvService.getDocument !== 'function') {
    throw createHttpError(
      500,
      'EXPORT_UNAVAILABLE',
      'CV export is temporarily unavailable.'
    );
  }

  const result = await CvService.getDocument(id, identity);
  const document = result?.document || result;

  if (!document) {
    throw createHttpError(404, 'CV_NOT_FOUND', 'The requested CV was not found.');
  }

  return document;
}

async function generateExport(content, format) {
  let generated;

  if (typeof ExportService.generateExport === 'function') {
    generated = await ExportService.generateExport(content, format);
  } else if (typeof ExportService.generate === 'function') {
    generated = await ExportService.generate(format, content);
  } else {
    const methodName = {
      pdf: 'generatePdf',
      docx: 'generateDocx',
      txt: 'generateText',
      json: 'generateJson'
    }[format];

    if (!methodName || typeof ExportService[methodName] !== 'function') {
      throw createHttpError(
        500,
        'EXPORT_UNAVAILABLE',
        'The requested export format is temporarily unavailable.'
      );
    }

    generated = await ExportService[methodName](content);
  }

  if (generated && !Buffer.isBuffer(generated) && generated.buffer) {
    generated = generated.buffer;
  }

  if (generated instanceof Uint8Array && !Buffer.isBuffer(generated)) {
    generated = Buffer.from(generated);
  }

  if (typeof generated === 'string') {
    generated = Buffer.from(generated, 'utf8');
  }

  if (!Buffer.isBuffer(generated) || generated.length === 0) {
    throw createHttpError(
      500,
      'EXPORT_GENERATION_FAILED',
      'The CV export could not be generated.'
    );
  }

  return generated;
}

async function recordExportAudit(details) {
  if (typeof CvService.recordExport !== 'function') {
    throw createHttpError(
      500,
      'EXPORT_AUDIT_FAILED',
      'The CV export could not be recorded.'
    );
  }

  await CvService.recordExport(details);
}

async function createExport(req, res, next) {
  try {
    const email = getAuthenticatedEmail(req);
    const guestId = getSessionGuestId(req);
    const sessionId = getSessionId(req);

    if (!email && !guestId) {
      throw createHttpError(
        401,
        'SESSION_REQUIRED',
        'A valid session is required to download your CV.'
      );
    }

    const documentId = validateDocumentId(req.params.id);
    const format = String(req.body?.format || '').trim().toLowerCase();
    const formatDetails = FORMATS[format];

    if (!formatDetails) {
      throw createHttpError(
        400,
        'UNSUPPORTED_EXPORT_FORMAT',
        'Format must be one of: pdf, docx, txt, or json.'
      );
    }

    const identity = email
      ? { accountEmail: email }
      : { guestId };

    const document = await loadOwnedDocument(documentId, identity);
    const content = getCvContent(document);
    const output = await generateExport(content, format);
    const baseName = createSafeBaseName(getSuggestedTitle(document, content));
    const fileName = `${baseName}.${formatDetails.extension}`;

    await recordExportAudit({
      documentId: document.id || document.ID || documentId,
      accountEmail: email,
      guestId: email ? null : guestId,
      format,
      fileName,
      byteSize: output.length,
      sessionId
    });

    res.status(200);
    res.setHeader('Content-Type', formatDetails.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', String(output.length));
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(output);
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  createExport,
  exportCv: createExport
};