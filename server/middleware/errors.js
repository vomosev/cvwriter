'use strict';

const isProduction = process.env.NODE_ENV === 'production';

const AUTHENTICATION_CODES = new Set([
  'AUTHENTICATION_REQUIRED',
  'AUTH_REQUIRED',
  'INVALID_CREDENTIALS',
  'INVALID_SESSION',
  'SESSION_EXPIRED',
  'SESSION_REQUIRED',
  'UNAUTHENTICATED'
]);

const AUTHORIZATION_CODES = new Set([
  'ACCESS_DENIED',
  'AUTHORIZATION_FAILED',
  'CSRF_INVALID',
  'CSRF_MISMATCH',
  'FORBIDDEN',
  'NOT_OWNER'
]);

const VALIDATION_CODES = new Set([
  'BAD_REQUEST',
  'INVALID_INPUT',
  'INVALID_REQUEST',
  'VALIDATION_ERROR'
]);

const UNSUPPORTED_DOCUMENT_CODES = new Set([
  'ENCRYPTED_DOCUMENT',
  'INVALID_DOCUMENT',
  'MALFORMED_DOCUMENT',
  'UNSUPPORTED_DOCUMENT',
  'UNSUPPORTED_DOCUMENT_FORMAT',
  'UNSUPPORTED_FILE_TYPE',
  'UNSUPPORTED_MEDIA_TYPE'
]);

const DATABASE_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ETIMEDOUT',
  'ER_ACCESS_DENIED_ERROR',
  'ER_BAD_DB_ERROR',
  'ER_CON_COUNT_ERROR',
  'ER_LOCK_DEADLOCK',
  'ER_LOCK_WAIT_TIMEOUT',
  'PROTOCOL_CONNECTION_LOST',
  'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR',
  'PROTOCOL_SEQUENCE_TIMEOUT'
]);

function normalizeCode(value, fallback) {
  if (typeof value !== 'string' || !value.trim()) {
    return fallback;
  }

  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 80) || fallback;
}

function safeDetails(details) {
  if (details === null || details === undefined) {
    return undefined;
  }

  if (Array.isArray(details)) {
    return details.slice(0, 100);
  }

  if (typeof details === 'object') {
    return details;
  }

  return undefined;
}

function isMulterError(error) {
  return Boolean(
    error &&
      (error.name === 'MulterError' ||
        (typeof error.code === 'string' && error.code.startsWith('LIMIT_')))
  );
}

function isDatabaseError(error) {
  if (!error) {
    return false;
  }

  return (
    DATABASE_CODES.has(error.code) ||
    (typeof error.code === 'string' && error.code.startsWith('ER_')) ||
    typeof error.sqlState === 'string' ||
    typeof error.sqlMessage === 'string'
  );
}

function classifyError(error) {
  const code = normalizeCode(error && error.code, '');
  const name = error && typeof error.name === 'string' ? error.name : '';
  const status = Number(error && (error.statusCode || error.status));

  if (
    error instanceof SyntaxError &&
    status === 400 &&
    Object.prototype.hasOwnProperty.call(error, 'body')
  ) {
    return {
      status: 400,
      code: 'INVALID_JSON',
      message: 'The request body contains invalid JSON.'
    };
  }

  if (code === 'ER_DUP_ENTRY' || code === 'DUPLICATE_RECORD') {
    return {
      status: 409,
      code: 'DUPLICATE_RECORD',
      message: 'A record with these details already exists.'
    };
  }

  if (isMulterError(error)) {
    if (code === 'LIMIT_FILE_SIZE') {
      return {
        status: 413,
        code: 'FILE_TOO_LARGE',
        message: 'The uploaded document exceeds the allowed size.'
      };
    }

    if (code === 'LIMIT_FILE_COUNT') {
      return {
        status: 400,
        code: 'TOO_MANY_FILES',
        message: 'Only one document may be uploaded at a time.'
      };
    }

    if (code === 'LIMIT_UNEXPECTED_FILE') {
      return {
        status: 400,
        code: 'UNEXPECTED_FILE',
        message: 'The uploaded file field is not supported.'
      };
    }

    if (
      code === 'LIMIT_FIELD_KEY' ||
      code === 'LIMIT_FIELD_VALUE' ||
      code === 'LIMIT_FIELD_COUNT' ||
      code === 'LIMIT_PART_COUNT'
    ) {
      return {
        status: 400,
        code: 'INVALID_MULTIPART_REQUEST',
        message: 'The multipart upload is invalid or exceeds the allowed limits.'
      };
    }

    return {
      status: 400,
      code: 'UPLOAD_ERROR',
      message: 'The document could not be uploaded.'
    };
  }

  if (UNSUPPORTED_DOCUMENT_CODES.has(code)) {
    if (code === 'UNSUPPORTED_DOCUMENT' || code === 'UNSUPPORTED_DOCUMENT_FORMAT' ||
        code === 'UNSUPPORTED_FILE_TYPE' || code === 'UNSUPPORTED_MEDIA_TYPE') {
      return {
        status: 415,
        code: 'UNSUPPORTED_DOCUMENT',
        message: 'This document format is not supported.'
      };
    }

    if (code === 'ENCRYPTED_DOCUMENT') {
      return {
        status: 422,
        code: 'ENCRYPTED_DOCUMENT',
        message: 'Encrypted or password-protected documents cannot be imported.'
      };
    }

    return {
      status: 422,
      code: 'INVALID_DOCUMENT',
      message: 'The document is malformed or could not be read.'
    };
  }

  if (isDatabaseError(error)) {
    return {
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: 'The service is temporarily unable to access its data store.'
    };
  }

  if (
    name === 'ValidationError' ||
    VALIDATION_CODES.has(code) ||
    status === 400
  ) {
    return {
      status: 400,
      code: code && VALIDATION_CODES.has(code) ? code : 'VALIDATION_ERROR',
      message:
        error && typeof error.message === 'string' && error.message.trim()
          ? error.message.trim()
          : 'The request contains invalid data.',
      details: safeDetails(error && (error.details || error.errors))
    };
  }

  if (
    AUTHENTICATION_CODES.has(code) ||
    name === 'AuthenticationError' ||
    status === 401
  ) {
    return {
      status: 401,
      code: code && AUTHENTICATION_CODES.has(code)
        ? code
        : 'AUTHENTICATION_REQUIRED',
      message:
        code === 'INVALID_CREDENTIALS'
          ? 'The email address or password is incorrect.'
          : code === 'SESSION_REQUIRED' &&
              error &&
              typeof error.message === 'string' &&
              error.message.trim()
            ? error.message.trim()
            : 'Authentication is required to perform this action.'
    };
  }

  if (
    AUTHORIZATION_CODES.has(code) ||
    name === 'AuthorizationError' ||
    status === 403
  ) {
    return {
      status: 403,
      code: code && AUTHORIZATION_CODES.has(code) ? code : 'FORBIDDEN',
      message:
        code === 'CSRF_INVALID' || code === 'CSRF_MISMATCH'
          ? 'The request security token is missing or invalid.'
          : 'You do not have permission to perform this action.'
    };
  }

  if (status === 404 || code === 'NOT_FOUND') {
    return {
      status: 404,
      code: 'NOT_FOUND',
      message: 'The requested resource was not found.'
    };
  }

  if (status === 409) {
    return {
      status: 409,
      code: code || 'CONFLICT',
      message:
        error && typeof error.message === 'string' && error.message.trim()
          ? error.message.trim()
          : 'The request conflicts with the current resource state.'
    };
  }

  if (status === 413 || code === 'PAYLOAD_TOO_LARGE') {
    return {
      status: 413,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'The request exceeds the allowed size.'
    };
  }

  if (status === 415) {
    return {
      status: 415,
      code: code || 'UNSUPPORTED_MEDIA_TYPE',
      message: 'The request media type is not supported.'
    };
  }

  if (status === 422) {
    return {
      status: 422,
      code: code || 'UNPROCESSABLE_CONTENT',
      message:
        error && typeof error.message === 'string' && error.message.trim()
          ? error.message.trim()
          : 'The request could not be processed.'
    };
  }

  if (Number.isInteger(status) && status >= 400 && status < 500) {
    return {
      status,
      code: code || 'REQUEST_ERROR',
      message:
        error && typeof error.message === 'string' && error.message.trim()
          ? error.message.trim()
          : 'The request could not be completed.'
    };
  }

  if (status === 503 || code === 'SERVICE_UNAVAILABLE') {
    return {
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: 'The service is temporarily unavailable.'
    };
  }

  return {
    status: 500,
    code: 'INTERNAL_SERVER_ERROR',
    message: 'An unexpected error occurred.'
  };
}

function notFound(req, res) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'The requested resource was not found.'
    }
  });
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  const normalized = classifyError(error || new Error('Unknown error'));
  const body = {
    error: {
      code: normalized.code,
      message: normalized.message
    }
  };

  if (normalized.details !== undefined) {
    body.error.details = normalized.details;
  }

  if (!isProduction && error && typeof error.stack === 'string') {
    body.error.stack = error.stack;
  }

  return res.status(normalized.status).json(body);
}

module.exports = {
  notFound,
  errorHandler
};