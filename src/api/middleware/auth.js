/**
 * Authentication Middleware - Pilates Studio Management App
 * 
 * Purpose: Handle JWT authentication and authorization
 * Provides: Token validation, user context, role-based access
 * 
 * Generated: 2025-09-27
 */

// Session-based auth middleware (initial TDD implementation)
// Future enhancement: migrate to signed JWT or hybrid session strategy
const { Trainer } = require('../../models/Trainer');

/**
 * Authenticate middleware
 * Validates JWT tokens and sets user context
 */
const authenticate = async (req, res, next) => {
  try {
    if (!req.session || !req.session.trainer) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Authentication required' }
      });
    }

    // Basic user context (extend later)
    req.user = req.session.trainer;
    return next();
  } catch (error) {
    console.error('Authentication middleware error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'AUTH_SERVER_ERROR', message: 'Server error during authentication' }
    });
  }
};

/**
 * Authorization middleware for role-based access
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Not authenticated',
        code: 'NOT_AUTHENTICATED'
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: 'Not authorized for this resource',
        code: 'INSUFFICIENT_PERMISSIONS',
        data: {
          required: roles,
          current: req.user.role
        }
      });
    }

    next();
  };
};

/**
 * Permission-based authorization
 */
const requirePermission = (permission) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Not authenticated',
        code: 'NOT_AUTHENTICATED'
      });
    }

    if (!req.user.permissions || !req.user.permissions.includes(permission)) {
      return res.status(403).json({
        success: false,
        error: `Permission required: ${permission}`,
        code: 'INSUFFICIENT_PERMISSIONS',
        data: {
          required: permission,
          current: req.user.permissions
        }
      });
    }

    next();
  };
};

/**
 * Optional authentication - sets user context if token present
 */
const optionalAuth = async (req, res, next) => {
  if (req.session && req.session.trainer) {
    req.user = req.session.trainer;
  }
  return next();
};

/**
 * Rate limiting middleware
 */
const rateLimit = (maxRequests = 100, windowMs = 15 * 60 * 1000) => {
  const requests = new Map();

  return (req, res, next) => {
    const clientId = req.ip || req.connection.remoteAddress;
    const now = Date.now();
    const windowStart = now - windowMs;

    // Clean old entries
    if (requests.has(clientId)) {
      const clientRequests = requests.get(clientId).filter(time => time > windowStart);
      requests.set(clientId, clientRequests);
    }

    const clientRequests = requests.get(clientId) || [];

    if (clientRequests.length >= maxRequests) {
      return res.status(429).json({
        success: false,
        error: 'Too many requests',
        code: 'RATE_LIMIT_EXCEEDED',
        data: {
          limit: maxRequests,
          windowMs,
          retryAfter: Math.ceil((clientRequests[0] + windowMs - now) / 1000)
        }
      });
    }

    clientRequests.push(now);
    requests.set(clientId, clientRequests);

    next();
  };
};

module.exports = {
  authenticate,
  authorize,
  requirePermission,
  optionalAuth,
  rateLimit
};