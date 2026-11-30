'use strict';

const express = require('express');
const CvController = require('../controllers/cvController');
const {
  loadSession,
  requireAuthenticated,
  requireCsrf,
} = require('../middleware/auth');

const router = express.Router();

router.use(loadSession);

router.get('/', requireAuthenticated, CvController.listCvs);
router.post('/', requireCsrf, CvController.createCv);

router.get('/:id/versions', CvController.listVersions);
router.post('/:id/versions', requireCsrf, CvController.createVersion);
router.post(
  '/:id/versions/:versionId/restore',
  requireCsrf,
  CvController.restoreVersion
);

router.post('/:id/duplicate', requireCsrf, CvController.duplicateCv);

router.get('/:id', CvController.getCv);
router.put('/:id', requireCsrf, CvController.updateCv);
router.patch('/:id', requireCsrf, CvController.updateCv);
router.delete('/:id', requireCsrf, CvController.deleteCv);

module.exports = router;