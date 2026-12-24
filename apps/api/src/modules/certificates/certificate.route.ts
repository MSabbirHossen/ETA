import { Router } from 'express';
import { CertificateController } from './certificate.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/rbac.js';
import { Permission } from '@eta/types';
import { lookupRateLimit } from '../../middleware/rate-limit.js';

const router = Router();

// ============================================================================
// Public Unauthenticated Endpoints (PRD §49)
// ============================================================================
router.get(
  '/verify/:code',
  lookupRateLimit,
  CertificateController.verifyCertificate
);

router.get(
  '/artifact/:verificationCode',
  lookupRateLimit,
  CertificateController.getArtifactByCode
);

// ============================================================================
// Authenticated Student Endpoints
// ============================================================================
router.get(
  '/me',
  authenticate,
  requirePermissions(Permission.CERTIFICATE_VIEW_SELF),
  CertificateController.getMyCertificates
);

router.get(
  '/student/:studentId',
  authenticate,
  requirePermissions(Permission.CERTIFICATE_VIEW_SELF),
  CertificateController.getStudentCertificates
);

// ============================================================================
// Authenticated Admin / Faculty Endpoints
// ============================================================================
router.get(
  '/eligibility',
  authenticate,
  requirePermissions(Permission.CERTIFICATE_VIEW_ANY),
  CertificateController.previewEligibility
);

router.post(
  '/issue',
  authenticate,
  requirePermissions(Permission.CERTIFICATE_ISSUE),
  CertificateController.issueCertificate
);

router.post(
  '/bulk-issue',
  authenticate,
  requirePermissions(Permission.CERTIFICATE_ISSUE),
  CertificateController.bulkIssueCertificates
);

router.post(
  '/:id/revoke',
  authenticate,
  requirePermissions(Permission.CERTIFICATE_REVOKE),
  CertificateController.revokeCertificate
);

router.post(
  '/:id/reissue',
  authenticate,
  requirePermissions(Permission.CERTIFICATE_REISSUE),
  CertificateController.reissueCertificate
);

router.get(
  '/',
  authenticate,
  requirePermissions(Permission.CERTIFICATE_VIEW_ANY),
  CertificateController.listCertificates
);

// Parameter routes go last so they do not swallow fixed paths such as /eligibility
router.get(
  '/:id/download',
  authenticate,
  CertificateController.downloadCertificate
);

router.get(
  '/:id',
  authenticate,
  CertificateController.getCertificateById
);

export { router as certificateRouter };
