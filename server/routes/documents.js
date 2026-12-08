const express = require('express');
const multer = require('multer');
const path = require('path');

const DocumentController = require('../controllers/documentController');
const { loadSession, requireCsrf } = require('../middleware/auth');

const router = express.Router();

const MAX_FILE_SIZE = 10 * 1024 * 1024;

const supportedMimeTypes = {
  '.pdf': new Set(['application/pdf']),
  '.doc': new Set(['application/msword', 'application/x-msword']),
  '.docx': new Set([
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]),
  '.odt': new Set(['application/vnd.oasis.opendocument.text']),
  '.rtf': new Set(['application/rtf', 'application/x-rtf', 'text/rtf']),
  '.txt': new Set(['text/plain']),
  '.json': new Set(['application/json', 'text/json'])
};

function unsupportedDocumentError(message) {
  const error = new Error(message);
  error.statusCode = 415;
  error.code = 'UNSUPPORTED_DOCUMENT';
  return error;
}

function fileFilter(req, file, callback) {
  const extension = path.extname(file.originalname || '').toLowerCase();
  const mimeType = String(file.mimetype || '')
    .split(';', 1)[0]
    .trim()
    .toLowerCase();

  const allowedMimeTypes = supportedMimeTypes[extension];

  if (!allowedMimeTypes) {
    callback(
      unsupportedDocumentError(
        'Unsupported file extension. Upload a PDF, DOC, DOCX, ODT, RTF, TXT, or JSON document.'
      )
    );
    return;
  }

  if (!allowedMimeTypes.has(mimeType)) {
    callback(
      unsupportedDocumentError(
        `The uploaded file MIME type does not match the ${extension.slice(1).toUpperCase()} format.`
      )
    );
    return;
  }

  callback(null, true);
}

const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
    fields: 0,
    parts: 1
  }
});

function requireUploadedFile(req, res, next) {
  if (!req.file || !Buffer.isBuffer(req.file.buffer)) {
    const error = new Error(
      'A document file is required in the multipart field named "file".'
    );
    error.statusCode = 400;
    error.code = 'VALIDATION_ERROR';
    next(error);
    return;
  }

  next();
}

router.post(
  '/import',
  loadSession,
  requireCsrf,
  upload.single('file'),
  requireUploadedFile,
  DocumentController.importDocument
);

module.exports = router;