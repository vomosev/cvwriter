'use strict';

const CvService = require('../services/cvService');

const MAX_BODY_BYTES = 1024 * 1024;
const IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

function validationError(message, details) {
  const error = new Error(message);
  error.name = 'ValidationError';
  error.status = 400;
  error.statusCode = 400;
  error.code = 'VALIDATION_ERROR';

  if (details) {
    error.details = details;
  }

  return error;
}

function getServiceMethod(names) {
  for (const name of names) {
    if (typeof CvService[name] === 'function') {
      return CvService[name].bind(CvService);
    }
  }

  const error = new Error(`CV service method is unavailable: ${names[0]}`);
  error.status = 500;
  error.statusCode = 500;
  error.code = 'SERVICE_CONFIGURATION_ERROR';
  throw error;
}

function getSession(req) {
  return req.session || req.identity || req.auth || null;
}

function validateIdentifier(value, label = 'CV identifier') {
  if (
    (typeof value !== 'string' && typeof value !== 'number') ||
    !IDENTIFIER_PATTERN.test(String(value).trim())
  ) {
    throw validationError(`${label} is invalid.`, {
      field: label === 'Version identifier' ? 'versionId' : 'id',
    });
  }

  return String(value).trim();
}

function validateBody(body, options = {}) {
  const { optional = false } = options;

  if (body === undefined || body === null) {
    if (optional) {
      return {};
    }

    throw validationError('A JSON request body is required.');
  }

  if (typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('The request body must be a JSON object.');
  }

  let serialized;

  try {
    serialized = JSON.stringify(body);
  } catch {
    throw validationError('The request body must contain valid JSON values.');
  }

  if (Buffer.byteLength(serialized, 'utf8') > MAX_BODY_BYTES) {
    throw validationError('The request body is too large.');
  }

  const boundedTextFields = {
    title: 200,
    targetRole: 200,
    status: 50,
    label: 200,
    name: 200,
    changeSummary: 500,
  };

  for (const [field, maximum] of Object.entries(boundedTextFields)) {
    if (body[field] === undefined || body[field] === null) {
      continue;
    }

    if (typeof body[field] !== 'string') {
      throw validationError(`${field} must be a string.`, { field });
    }

    if (body[field].trim().length > maximum) {
      throw validationError(`${field} must be ${maximum} characters or fewer.`, {
        field,
        maximum,
      });
    }
  }

  for (const field of ['content', 'cv', 'data']) {
    if (
      body[field] !== undefined &&
      (body[field] === null ||
        typeof body[field] !== 'object' ||
        Array.isArray(body[field]))
    ) {
      throw validationError(`${field} must be a JSON object.`, { field });
    }
  }

  return body;
}

function sendEntity(res, status, key, result) {
  if (
    result &&
    typeof result === 'object' &&
    !Array.isArray(result) &&
    Object.prototype.hasOwnProperty.call(result, key)
  ) {
    return res.status(status).json(result);
  }

  return res.status(status).json({ [key]: result });
}

async function listCvs(req, res, next) {
  try {
    const listDocuments = getServiceMethod([
      'listDocuments',
      'listCvs',
      'list',
    ]);
    const result = await listDocuments(getSession(req));

    if (
      result &&
      typeof result === 'object' &&
      !Array.isArray(result) &&
      Object.prototype.hasOwnProperty.call(result, 'documents')
    ) {
      return res.status(200).json(result);
    }

    return res.status(200).json({
      documents: Array.isArray(result) ? result : [],
    });
  } catch (error) {
    return next(error);
  }
}

async function createCv(req, res, next) {
  try {
    const body = validateBody(req.body);
    const createDocument = getServiceMethod([
      'createDocument',
      'createCv',
      'create',
    ]);
    const result = await createDocument(getSession(req), body);

    return sendEntity(res, 201, 'document', result);
  } catch (error) {
    return next(error);
  }
}

async function getCv(req, res, next) {
  try {
    const id = validateIdentifier(req.params.id);
    const getDocument = getServiceMethod([
      'getDocument',
      'getCv',
      'getById',
      'get',
    ]);
    const result = await getDocument(id, getSession(req));

    return sendEntity(res, 200, 'document', result);
  } catch (error) {
    return next(error);
  }
}

async function updateCv(req, res, next) {
  try {
    const id = validateIdentifier(req.params.id);
    const body = validateBody(req.body);
    const updateDocument = getServiceMethod([
      'updateDocument',
      'updateCv',
      'update',
    ]);
    const result = await updateDocument(id, getSession(req), body);

    return sendEntity(res, 200, 'document', result);
  } catch (error) {
    return next(error);
  }
}

async function deleteCv(req, res, next) {
  try {
    const id = validateIdentifier(req.params.id);
    const deleteDocument = getServiceMethod([
      'deleteDocument',
      'deleteCv',
      'remove',
      'delete',
    ]);
    const result = await deleteDocument(id, getSession(req));

    if (
      result &&
      typeof result === 'object' &&
      !Array.isArray(result)
    ) {
      return res.status(200).json({
        success: true,
        ...result,
      });
    }

    return res.status(200).json({ success: true });
  } catch (error) {
    return next(error);
  }
}

async function duplicateCv(req, res, next) {
  try {
    const id = validateIdentifier(req.params.id);
    const body = validateBody(req.body, { optional: true });
    const duplicateDocument = getServiceMethod([
      'duplicateDocument',
      'duplicateCv',
      'duplicate',
    ]);
    const result = await duplicateDocument(
      id,
      getSession(req),
      body
    );

    return sendEntity(res, 201, 'document', result);
  } catch (error) {
    return next(error);
  }
}

async function listVersions(req, res, next) {
  try {
    const id = validateIdentifier(req.params.id);
    const listDocumentVersions = getServiceMethod([
      'listVersions',
      'listDocumentVersions',
      'getVersions',
    ]);
    const result = await listDocumentVersions(id, getSession(req));

    if (
      result &&
      typeof result === 'object' &&
      !Array.isArray(result) &&
      Object.prototype.hasOwnProperty.call(result, 'versions')
    ) {
      return res.status(200).json(result);
    }

    return res.status(200).json({
      versions: Array.isArray(result) ? result : [],
    });
  } catch (error) {
    return next(error);
  }
}

async function createVersion(req, res, next) {
  try {
    const id = validateIdentifier(req.params.id);
    const body = validateBody(req.body, { optional: true });
    const createDocumentVersion = getServiceMethod([
      'createVersion',
      'createDocumentVersion',
      'snapshotVersion',
      'snapshot',
    ]);
    const result = await createDocumentVersion(
      id,
      getSession(req),
      body
    );

    return sendEntity(res, 201, 'version', result);
  } catch (error) {
    return next(error);
  }
}

async function restoreVersion(req, res, next) {
  try {
    const id = validateIdentifier(req.params.id);
    const body = validateBody(req.body, { optional: true });
    const suppliedVersionId =
      req.params.versionId ??
      req.params.version ??
      body.versionId ??
      body.version;

    if (suppliedVersionId === undefined || suppliedVersionId === null) {
      throw validationError('Version identifier is required.', {
        field: 'versionId',
      });
    }

    const versionId = validateIdentifier(
      suppliedVersionId,
      'Version identifier'
    );
    const restoreDocumentVersion = getServiceMethod([
      'restoreVersion',
      'restoreDocumentVersion',
      'restore',
    ]);
    const result = await restoreDocumentVersion(
      id,
      versionId,
      getSession(req)
    );

    return sendEntity(res, 200, 'document', result);
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  listCvs,
  createCv,
  getCv,
  updateCv,
  deleteCv,
  duplicateCv,
  listVersions,
  createVersion,
  restoreVersion,
  listDocuments: listCvs,
  createDocument: createCv,
  getDocument: getCv,
  updateDocument: updateCv,
  deleteDocument: deleteCv,
  duplicateDocument: duplicateCv,
};