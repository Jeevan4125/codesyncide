import express from 'express';
import crypto from 'node:crypto';
import rateLimit from 'express-rate-limit';
import { authMiddleware, requireVerified } from '../../middleware/auth.js';
import { C2XRegistryService } from './registryService.js';
import { validateC2xRegistryConfig } from './registryConfig.js';

const publicLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
});
const publishLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
});
const adminLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
});

function requireRegistryAdmin(req, res, next) {
  let config;
  try {
    config = validateC2xRegistryConfig();
  } catch (error) {
    return next(error);
  }
  if (!config.enabled) {
    return res.status(503).json({ message: 'C2X Registry administration is not enabled.' });
  }
  const providedToken = req.get('x-c2x-registry-admin-token');
  const expectedToken = config.adminToken;
  if (typeof providedToken !== 'string' ||
      Buffer.byteLength(providedToken) !== Buffer.byteLength(expectedToken) ||
      !crypto.timingSafeEqual(Buffer.from(providedToken), Buffer.from(expectedToken))) {
    return res.status(403).json({ message: 'A valid C2X Registry admin token is required.' });
  }
  if (!config.adminUserIds.includes(Number(req.user?.id))) {
    return res.status(403).json({ message: 'C2X Registry administrator access is required.' });
  }
  return next();
}

export function createRegistryRouter(service = new C2XRegistryService(), middleware = {}) {
  const router = express.Router();
  const authenticate = middleware.authMiddleware || authMiddleware;
  const verifyEmail = middleware.requireVerified || requireVerified;
  router.get('/-/health', publicLimit, async (_req, res, next) => {
    try {
      const health = await service.health();
      res.status(health.status === 'ok' ? 200 : 503).json(health);
    } catch (error) {
      next(error);
    }
  });
  router.get('/-/search', publicLimit, async (req, res, next) => {
    try {
      const result = await service.search({
        query: typeof req.query.query === 'string' ? req.query.query : '',
        offset: req.query.offset,
        size: req.query.size,
        sortBy: req.query.sortBy,
        category: req.query.category,
      }, req);
      res.json(result);
    } catch (error) {
      next(error);
    }
  });
  router.get('/-/public-key/:keyId', publicLimit, async (req, res, next) => {
    try {
      const publicKey = await service.getPublicKey(req.params.keyId);
      if (!publicKey) return res.status(404).json({ message: 'Signing key not found or revoked.' });
      res.set('Cache-Control', 'public, max-age=300');
      res.type('text/plain').send(publicKey);
    } catch (error) {
      next(error);
    }
  });
  router.get('/registry/packages/:namespace/:name/:version', publicLimit, async (req, res, next) => {
    try {
      const isSignature = req.params.version.endsWith('.sigzip');
      const version = isSignature ? req.params.version.slice(0, -7) : req.params.version;
      const result = await service.packageStream(req.params.namespace, req.params.name, version);
      if (!result) return res.status(404).json({ message: 'Extension package not found.' });
      if (isSignature) {
        const archive = await service.signatureArchive(result.row);
        res.set({
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(archive.length),
          'Cache-Control': 'public, max-age=300',
        });
        return res.end(archive);
      }
      await service.recordDownload(req.params.namespace, req.params.name, result.row.version);
      res.set({
        'Content-Type': 'application/octet-stream',
        'Cache-Control': 'public, max-age=300',
        ETag: `"${result.row.sha256}"`,
      });
      return res.sendFile(result.target, {
        acceptRanges: true,
        cacheControl: false,
        dotfiles: 'deny',
      });
    } catch (error) {
      next(error);
    }
  });
  router.post('/registry/publishers', publicLimit, authMiddleware, requireVerified, async (req, res, next) => {
    try {
      const publisher = await service.registerPublisher(req.user.id, req.body);
      res.status(201).json({ publisher });
    } catch (error) {
      next(error);
    }
  });
  router.get('/registry/publishers/:namespace', publicLimit, authMiddleware, requireVerified, async (req, res, next) => {
    try {
      const publisher = await service.getPublisher(req.user.id, req.params.namespace);
      res.json({ publisher });
    } catch (error) {
      next(error);
    }
  });
  router.get('/registry/publishers/:namespace/keys', publicLimit, authMiddleware, requireVerified, async (req, res, next) => {
    try {
      const keys = await service.listSigningKeys(req.user.id, req.params.namespace);
      res.json({ keys });
    } catch (error) {
      next(error);
    }
  });
  router.post('/registry/publishers/:namespace/keys', publicLimit, authMiddleware, requireVerified, async (req, res, next) => {
    try {
      const key = await service.createSigningKey(req.user.id, req.params.namespace);
      res.status(201).json({ key });
    } catch (error) {
      next(error);
    }
  });
  router.post('/registry/publishers/:namespace/keys/:keyId/revoke', publicLimit, authMiddleware, requireVerified, async (req, res, next) => {
    try {
      const result = await service.revokeSigningKey(req.user.id, req.params.namespace, req.params.keyId);
      res.json(result);
    } catch (error) {
      next(error);
    }
  });
  router.get(
    '/registry/admin/approvals',
    publicLimit,
    authenticate,
    verifyEmail,
    requireRegistryAdmin,
    async (_req, res, next) => {
      try {
        res.json(await service.listPendingApprovals());
      } catch (error) {
        next(error);
      }
    },
  );
  router.post(
    '/registry/admin/publishers/:namespace/decision',
    adminLimit,
    authenticate,
    verifyEmail,
    requireRegistryAdmin,
    async (req, res, next) => {
      try {
        const publisher = await service.decidePublisher(
          req.params.namespace,
          req.user.id,
          req.body?.decision,
          req.body?.reason,
        );
        res.json({ publisher });
      } catch (error) {
        next(error);
      }
    },
  );
  router.post(
    '/registry/admin/extensions/:namespace/:name/:version/decision',
    adminLimit,
    authenticate,
    verifyEmail,
    requireRegistryAdmin,
    async (req, res, next) => {
      try {
        const extension = await service.decideRelease(
          req.params.namespace,
          req.params.name,
          req.params.version,
          req.user.id,
          req.body?.decision,
          req.body?.reason,
        );
        res.json({ extension });
      } catch (error) {
        next(error);
      }
    },
  );
  router.get(
    '/registry/publishers/:namespace/extensions/:name/:version',
    publicLimit,
    authenticate,
    verifyEmail,
    async (req, res, next) => {
      try {
        const release = await service.getPublisherRelease(
          req.user.id,
          req.params.namespace,
          req.params.name,
          req.params.version,
        );
        res.json({ release });
      } catch (error) {
        next(error);
      }
    },
  );
  router.post(
    '/registry/admin/publishers/:namespace/verify',
    adminLimit,
    authenticate,
    verifyEmail,
    requireRegistryAdmin,
    async (req, res, next) => {
    try {
      const publisher = await service.decidePublisher(
        req.params.namespace,
        req.user.id,
        'approve',
      );
      res.json({ publisher });
    } catch (error) {
      next(error);
    }
    },
  );
  router.put(
    '/registry/publishers/:namespace/extensions/:name/:version',
    publishLimit,
    authMiddleware,
    requireVerified,
    async (req, res, next) => {
      try {
        if (!req.is('application/vnd.c2x.extension-package')) {
          return res.status(415).json({ message: 'Package must use application/vnd.c2x.extension-package.' });
        }
        const result = await service.publishVersion(
          req.user.id,
          req.params.namespace,
          req.params.name,
          req.params.version,
          req,
        );
        res.status(201).json({ extension: result });
      } catch (error) {
        next(error);
      }
    },
  );
  router.get('/:namespace/:name/:version', publicLimit, async (req, res, next) => {
    try {
      const extension = await service.getLatest(
        req.params.namespace,
        req.params.name,
        req.params.version,
        req,
      );
      if (!extension) return res.status(404).json({ message: 'Extension version not found.' });
      res.json(extension);
    } catch (error) {
      next(error);
    }
  });
  router.get('/:namespace/:name', publicLimit, async (req, res, next) => {
    try {
      const extension = await service.getLatest(req.params.namespace, req.params.name, 'latest', req);
      if (!extension) return res.status(404).json({ message: 'Extension not found.' });
      res.json(extension);
    } catch (error) {
      next(error);
    }
  });
  return router;
}

export default createRegistryRouter();
