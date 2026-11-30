const express = require('express');
const ExportController = require('../controllers/exportController');
const {
  loadSession,
  requireAuthenticated,
  requireCsrf,
} = require('../middleware/auth');

const router = express.Router();
const SUPPORTED_FORMATS = new Set(['pdf', 'docx', 'txt', 'json']);

function validateExportFormat(req, res, next) {
  const format =
    typeof req.body?.format === 'string'
      ? req.body.format.trim().toLowerCase()
      : '';

  if (!SUPPORTED_FORMATS.has(format)) {
    const error = new Error(
      'A supported export format is required: pdf, docx, txt, or json.'
    );
    error.status = 400;
    error.statusCode = 400;
    error.code = 'VALIDATION_ERROR';
    return next(error);
  }

  req.body.format = format;
  return next();
}

router.post(
  '/cvs/:id/exports',
  loadSession,
  requireAuthenticated,
  requireCsrf,
  validateExportFormat,
  ExportController.exportCv
);

module.exports = router;