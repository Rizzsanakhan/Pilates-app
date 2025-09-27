/**
 * Logging Middleware - Pilates Studio Management App
 * 
 * Purpose: Request/response logging and monitoring
 * Provides: Access logging, performance monitoring, audit trails
 * 
 * Generated: 2025-09-27
 */

const fs = require('fs');
const path = require('path');

/**
 * Request logger middleware
 * Logs all incoming requests with details
 */
const requestLogger = (req, res, next) => {
  const start = Date.now();
  const timestamp = new Date().toISOString();

  // Create request ID for tracking
  req.requestId = generateRequestId();

  // Log request start
  const requestData = {
    requestId: req.requestId,
    timestamp,
    method: req.method,
    url: req.originalUrl,
    ip: req.ip || req.connection.remoteAddress,
    userAgent: req.get('User-Agent'),
    contentType: req.get('Content-Type'),
    contentLength: req.get('Content-Length'),
    userId: req.user?.id,
    sessionId: req.sessionID
  };

  console.log(`[${timestamp}] ${req.method} ${req.originalUrl} - ${req.ip} - ${req.requestId}`);

  // Override res.json to capture response data
  const originalJson = res.json;
  res.json = function(data) {
    const duration = Date.now() - start;
    
    // Log response
    const responseData = {
      requestId: req.requestId,
      timestamp: new Date().toISOString(),
      statusCode: res.statusCode,
      duration: `${duration}ms`,
      responseSize: JSON.stringify(data).length,
      success: data.success !== false
    };

    console.log(`[${responseData.timestamp}] ${req.method} ${req.originalUrl} - ${res.statusCode} - ${duration}ms - ${req.requestId}`);

    // Write to access log in production
    if (process.env.NODE_ENV === 'production') {
      logAccess({ ...requestData, ...responseData });
    }

    return originalJson.call(this, data);
  };

  next();
};

/**
 * API usage logger for analytics
 */
const apiUsageLogger = (req, res, next) => {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    
    const usageData = {
      timestamp: new Date().toISOString(),
      endpoint: req.originalUrl,
      method: req.method,
      statusCode: res.statusCode,
      duration,
      userId: req.user?.id,
      userRole: req.user?.role,
      ip: req.ip
    };

    // Log to analytics (in production would send to analytics service)
    if (process.env.NODE_ENV === 'production') {
      logApiUsage(usageData);
    }
  });

  next();
};

/**
 * Security event logger
 */
const securityLogger = (event, details = {}) => {
  const securityEvent = {
    timestamp: new Date().toISOString(),
    event,
    severity: details.severity || 'info',
    ip: details.ip,
    userId: details.userId,
    userAgent: details.userAgent,
    details: details.details
  };

  console.warn(`[SECURITY] ${event}:`, securityEvent);

  // Log to security log file
  if (process.env.NODE_ENV === 'production') {
    try {
      const logDir = path.join(__dirname, '../../../logs');
      if (!fs.existsSync(logDir)) {
        fs.mkdirSync(logDir, { recursive: true });
      }

      const logFile = path.join(logDir, 'security.log');
      const logEntry = JSON.stringify(securityEvent) + '\n';
      
      fs.appendFileSync(logFile, logEntry);
    } catch (err) {
      console.error('Failed to write security log:', err);
    }
  }
};

/**
 * Performance monitoring middleware
 */
const performanceMonitor = (req, res, next) => {
  const start = process.hrtime.bigint();

  res.on('finish', () => {
    const end = process.hrtime.bigint();
    const duration = Number(end - start) / 1000000; // Convert to milliseconds

    // Log slow requests (> 1 second)
    if (duration > 1000) {
      console.warn(`[SLOW REQUEST] ${req.method} ${req.originalUrl} took ${duration.toFixed(2)}ms`);
      
      const slowRequestData = {
        timestamp: new Date().toISOString(),
        method: req.method,
        url: req.originalUrl,
        duration: duration.toFixed(2),
        userId: req.user?.id,
        statusCode: res.statusCode
      };

      if (process.env.NODE_ENV === 'production') {
        logSlowRequest(slowRequestData);
      }
    }

    // Memory usage monitoring
    const memUsage = process.memoryUsage();
    if (memUsage.heapUsed > 100 * 1024 * 1024) { // > 100MB
      console.warn(`[HIGH MEMORY] Heap usage: ${Math.round(memUsage.heapUsed / 1024 / 1024)}MB`);
    }
  });

  next();
};

/**
 * Audit logger for sensitive operations
 */
const auditLogger = (action, details = {}) => {
  const auditEvent = {
    timestamp: new Date().toISOString(),
    action,
    userId: details.userId,
    userRole: details.userRole,
    targetId: details.targetId,
    targetType: details.targetType,
    changes: details.changes,
    ip: details.ip,
    userAgent: details.userAgent,
    success: details.success !== false
  };

  console.log(`[AUDIT] ${action}:`, auditEvent);

  // Log to audit trail
  if (process.env.NODE_ENV === 'production') {
    try {
      const logDir = path.join(__dirname, '../../../logs');
      if (!fs.existsSync(logDir)) {
        fs.mkdirSync(logDir, { recursive: true });
      }

      const logFile = path.join(logDir, 'audit.log');
      const logEntry = JSON.stringify(auditEvent) + '\n';
      
      fs.appendFileSync(logFile, logEntry);
    } catch (err) {
      console.error('Failed to write audit log:', err);
    }
  }
};

/**
 * Database query logger
 */
const queryLogger = (query, params = [], duration = 0) => {
  const queryData = {
    timestamp: new Date().toISOString(),
    query: query.replace(/\s+/g, ' ').trim(),
    params,
    duration: `${duration}ms`
  };

  // Log slow queries (> 100ms)
  if (duration > 100) {
    console.warn(`[SLOW QUERY] ${duration}ms: ${queryData.query}`);
  } else if (process.env.NODE_ENV === 'development') {
    console.log(`[QUERY] ${duration}ms: ${queryData.query}`);
  }

  if (process.env.NODE_ENV === 'production' && duration > 100) {
    logSlowQuery(queryData);
  }
};

/**
 * Helper Functions
 */
const generateRequestId = () => {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
};

const logAccess = (data) => {
  try {
    const logDir = path.join(__dirname, '../../../logs');
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }

    const logFile = path.join(logDir, 'access.log');
    const logEntry = JSON.stringify(data) + '\n';
    
    fs.appendFileSync(logFile, logEntry);
  } catch (err) {
    console.error('Failed to write access log:', err);
  }
};

const logApiUsage = (data) => {
  try {
    const logDir = path.join(__dirname, '../../../logs');
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }

    const logFile = path.join(logDir, 'api-usage.log');
    const logEntry = JSON.stringify(data) + '\n';
    
    fs.appendFileSync(logFile, logEntry);
  } catch (err) {
    console.error('Failed to write API usage log:', err);
  }
};

const logSlowRequest = (data) => {
  try {
    const logDir = path.join(__dirname, '../../../logs');
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }

    const logFile = path.join(logDir, 'slow-requests.log');
    const logEntry = JSON.stringify(data) + '\n';
    
    fs.appendFileSync(logFile, logEntry);
  } catch (err) {
    console.error('Failed to write slow request log:', err);
  }
};

const logSlowQuery = (data) => {
  try {
    const logDir = path.join(__dirname, '../../../logs');
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }

    const logFile = path.join(logDir, 'slow-queries.log');
    const logEntry = JSON.stringify(data) + '\n';
    
    fs.appendFileSync(logFile, logEntry);
  } catch (err) {
    console.error('Failed to write slow query log:', err);
  }
};

module.exports = {
  requestLogger,
  apiUsageLogger,
  securityLogger,
  performanceMonitor,
  auditLogger,
  queryLogger
};