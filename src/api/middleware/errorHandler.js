/**
 * Error Handling Middleware - Pilates Studio Management App
 * 
 * Purpose: Centralized error handling and logging
 * Provides: Error formatting, logging, status code mapping
 * 
 * Generated: 2025-09-27
 */

const fs = require('fs');
const path = require('path');

/**
 * Global error handler middleware
 * Should be the last middleware in the chain
 */
const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;

  // Log error
  logError(err, req);

  // Mongoose bad ObjectId
  if (err.name === 'CastError') {
    const message = 'Resource not found';
    error = {
      message,
      statusCode: 404,
      code: 'RESOURCE_NOT_FOUND'
    };
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    const message = 'Duplicate field value entered';
    error = {
      message,
      statusCode: 400,
      code: 'DUPLICATE_FIELD'
    };
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const message = Object.values(err.errors).map(val => val.message).join(', ');
    error = {
      message,
      statusCode: 400,
      code: 'VALIDATION_ERROR'
    };
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    const message = 'Invalid token';
    error = {
      message,
      statusCode: 401,
      code: 'INVALID_TOKEN'
    };
  }

  if (err.name === 'TokenExpiredError') {
    const message = 'Token expired';
    error = {
      message,
      statusCode: 401,
      code: 'TOKEN_EXPIRED'
    };
  }

  // SQLite specific errors
  if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    const message = 'Duplicate entry detected';
    error = {
      message,
      statusCode: 400,
      code: 'DUPLICATE_ENTRY'
    };
  }

  if (err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
    const message = 'Foreign key constraint violation';
    error = {
      message,
      statusCode: 400,
      code: 'FOREIGN_KEY_VIOLATION'
    };
  }

  res.status(error.statusCode || 500).json({
    success: false,
    error: error.message || 'Server Error',
    code: error.code || 'INTERNAL_ERROR',
    ...(process.env.NODE_ENV === 'development' && { 
      stack: err.stack,
      original: err 
    })
  });
};

/**
 * Handle 404 errors for routes that don't exist
 */
const notFound = (req, res, next) => {
  const message = `Route ${req.originalUrl} not found`;
  
  logError(new Error(message), req);
  
  res.status(404).json({
    success: false,
    error: message,
    code: 'ROUTE_NOT_FOUND',
    data: {
      method: req.method,
      url: req.originalUrl
    }
  });
};

/**
 * Log errors to file and console
 */
const logError = (err, req = null) => {
  const timestamp = new Date().toISOString();
  const errorData = {
    timestamp,
    message: err.message,
    stack: err.stack,
    code: err.code,
    statusCode: err.statusCode,
    request: req ? {
      method: req.method,
      url: req.originalUrl,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      userId: req.user?.id
    } : null
  };

  // Console logging
  console.error('Error occurred:', {
    timestamp,
    message: err.message,
    code: err.code,
    url: req?.originalUrl,
    method: req?.method,
    userId: req?.user?.id
  });

  // File logging (in production)
  if (process.env.NODE_ENV === 'production') {
    try {
      const logDir = path.join(__dirname, '../../../logs');
      if (!fs.existsSync(logDir)) {
        fs.mkdirSync(logDir, { recursive: true });
      }

      const logFile = path.join(logDir, 'error.log');
      const logEntry = JSON.stringify(errorData) + '\n';
      
      fs.appendFileSync(logFile, logEntry);
    } catch (logErr) {
      console.error('Failed to write error log:', logErr);
    }
  }
};

/**
 * Async error wrapper for route handlers
 * Catches async errors and passes them to error handler
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

/**
 * Business logic error handler
 * Formats service layer errors for API responses
 */
const handleServiceError = (result, res) => {
  if (!result.success) {
    const statusCodeMap = {
      'NOT_FOUND': 404,
      'CLIENT_NOT_FOUND': 404,
      'TRAINER_NOT_FOUND': 404,
      'CLASS_NOT_FOUND': 404,
      'ENROLLMENT_NOT_FOUND': 404,
      'ATTENDANCE_NOT_FOUND': 404,
      'UNAUTHORIZED': 401,
      'FORBIDDEN': 403,
      'VALIDATION_ERROR': 400,
      'DUPLICATE_ENTRY': 409,
      'CONFLICT': 409,
      'RATE_LIMIT_EXCEEDED': 429
    };

    const statusCode = statusCodeMap[result.code] || 400;

    return res.status(statusCode).json({
      success: false,
      error: result.error,
      code: result.code,
      data: result.data
    });
  }

  return null; // No error to handle
};

/**
 * Validation error formatter
 */
const formatValidationError = (error) => {
  const errors = [];

  if (error.details) {
    error.details.forEach(detail => {
      errors.push({
        field: detail.path.join('.'),
        message: detail.message.replace(/"/g, ''),
        type: detail.type,
        value: detail.context?.value
      });
    });
  }

  return {
    success: false,
    error: 'Validation failed',
    code: 'VALIDATION_ERROR',
    data: { errors }
  };
};

/**
 * Request timeout handler
 */
const timeoutHandler = (timeout = 30000) => {
  return (req, res, next) => {
    req.setTimeout(timeout, () => {
      const err = new Error('Request timeout');
      err.statusCode = 408;
      err.code = 'REQUEST_TIMEOUT';
      next(err);
    });
    next();
  };
};

/**
 * Database error handler
 */
const handleDatabaseError = (err) => {
  const errorMap = {
    'SQLITE_CONSTRAINT': {
      message: 'Database constraint violation',
      statusCode: 400,
      code: 'CONSTRAINT_VIOLATION'
    },
    'SQLITE_BUSY': {
      message: 'Database is busy, please try again',
      statusCode: 503,
      code: 'DATABASE_BUSY'
    },
    'SQLITE_LOCKED': {
      message: 'Database is locked',
      statusCode: 503,
      code: 'DATABASE_LOCKED'
    },
    'SQLITE_CORRUPT': {
      message: 'Database corruption detected',
      statusCode: 500,
      code: 'DATABASE_CORRUPT'
    }
  };

  const errorInfo = errorMap[err.code] || {
    message: err.message || 'Database error',
    statusCode: 500,
    code: 'DATABASE_ERROR'
  };

  const error = new Error(errorInfo.message);
  error.statusCode = errorInfo.statusCode;
  error.code = errorInfo.code;
  error.originalError = err;

  return error;
};

module.exports = {
  errorHandler,
  notFound,
  logError,
  asyncHandler,
  handleServiceError,
  formatValidationError,
  timeoutHandler,
  handleDatabaseError
};