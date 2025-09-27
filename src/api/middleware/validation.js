/**
 * Validation Middleware - Pilates Studio Management App
 * 
 * Purpose: Request validation using Joi schemas
 * Provides: Schema validation, error formatting, sanitization
 * 
 * Generated: 2025-09-27
 */

const Joi = require('joi');

/**
 * Generic validation middleware
 * @param {Object} schema - Joi validation schema
 * @param {string} property - Request property to validate ('body', 'query', 'params')
 */
const validateRequest = (schema, property = 'body') => {
  return (req, res, next) => {
    try {
      const { error, value } = schema.validate(req[property], {
        abortEarly: false, // Collect all validation errors
        allowUnknown: false, // Don't allow unknown properties
        stripUnknown: true // Remove unknown properties
      });

      if (error) {
        const errors = error.details.map(detail => ({
          field: detail.path.join('.'),
          message: detail.message,
          type: detail.type,
          value: detail.context?.value
        }));

        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Validation failed',
            details: errors
          }
        });
      }

      // Replace the request property with the validated and sanitized value
      req[property] = value;
      next();
    } catch (err) {
      console.error('Validation middleware error:', err);
      res.status(500).json({
        success: false,
        error: 'Server error during validation',
        code: 'VALIDATION_SERVER_ERROR'
      });
    }
  };
};

/**
 * Validate multiple request properties
 * @param {Object} schemas - Object with property names as keys and schemas as values
 */
const validateMultiple = (schemas) => {
  return (req, res, next) => {
    try {
      const errors = [];

      Object.entries(schemas).forEach(([property, schema]) => {
        const { error, value } = schema.validate(req[property], {
          abortEarly: false,
          allowUnknown: false,
          stripUnknown: true
        });

        if (error) {
          const propertyErrors = error.details.map(detail => ({
            property,
            field: detail.path.join('.'),
            message: detail.message,
            type: detail.type,
            value: detail.context?.value
          }));
          errors.push(...propertyErrors);
        } else {
          req[property] = value;
        }
      });

      if (errors.length > 0) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Validation failed',
            details: errors
          }
        });
      }

      next();
    } catch (err) {
      console.error('Multiple validation middleware error:', err);
      res.status(500).json({
        success: false,
        error: 'Server error during validation',
        code: 'VALIDATION_SERVER_ERROR'
      });
    }
  };
};

/**
 * Validate pagination parameters
 */
const validatePagination = (req, res, next) => {
  const paginationSchema = Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20),
    sortBy: Joi.string().optional(),
    sortOrder: Joi.string().valid('asc', 'desc').default('asc')
  });

  const { error, value } = paginationSchema.validate(req.query, {
    allowUnknown: true,
    stripUnknown: false // Keep other query parameters
  });

  if (error) {
    return res.status(400).json({
      success: false,
      error: 'Invalid pagination parameters',
      code: 'PAGINATION_ERROR',
      data: {
        errors: error.details.map(detail => ({
          field: detail.path.join('.'),
          message: detail.message
        }))
      }
    });
  }

  // Merge validated pagination with existing query
  req.query = { ...req.query, ...value };
  next();
};

/**
 * Validate date range parameters
 */
const validateDateRange = (req, res, next) => {
  const dateRangeSchema = Joi.object({
    startDate: Joi.date().iso().optional(),
    endDate: Joi.date().iso().min(Joi.ref('startDate')).optional()
  });

  const dateParams = {
    startDate: req.query.startDate,
    endDate: req.query.endDate
  };

  const { error, value } = dateRangeSchema.validate(dateParams);

  if (error) {
    return res.status(400).json({
      success: false,
      error: 'Invalid date range parameters',
      code: 'DATE_RANGE_ERROR',
      data: {
        errors: error.details.map(detail => ({
          field: detail.path.join('.'),
          message: detail.message
        }))
      }
    });
  }

  // Update query with validated dates
  if (value.startDate) req.query.startDate = value.startDate.toISOString();
  if (value.endDate) req.query.endDate = value.endDate.toISOString();

  next();
};

/**
 * Sanitize input to prevent XSS and injection attacks
 */
const sanitizeInput = (req, res, next) => {
  try {
    // Basic sanitization - in production would use a proper sanitization library
    const sanitizeString = (str) => {
      if (typeof str !== 'string') return str;
      return str
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '') // Remove script tags
        .replace(/javascript:/gi, '') // Remove javascript: protocols
        .replace(/on\w+\s*=/gi, '') // Remove event handlers
        .trim();
    };

    const sanitizeObject = (obj) => {
      if (obj === null || typeof obj !== 'object') return obj;
      
      if (Array.isArray(obj)) {
        return obj.map(sanitizeObject);
      }

      const sanitized = {};
      Object.keys(obj).forEach(key => {
        const value = obj[key];
        if (typeof value === 'string') {
          sanitized[key] = sanitizeString(value);
        } else if (typeof value === 'object') {
          sanitized[key] = sanitizeObject(value);
        } else {
          sanitized[key] = value;
        }
      });
      return sanitized;
    };

    // Sanitize request body, query, and params
    if (req.body) req.body = sanitizeObject(req.body);
    if (req.query) req.query = sanitizeObject(req.query);
    if (req.params) req.params = sanitizeObject(req.params);

    next();
  } catch (error) {
    console.error('Sanitization middleware error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error during input sanitization',
      code: 'SANITIZATION_ERROR'
    });
  }
};

/**
 * Validate content type for POST/PUT requests
 */
const validateContentType = (req, res, next) => {
  if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
    const contentType = req.get('Content-Type');
    
    if (!contentType) {
      return res.status(400).json({
        success: false,
        error: 'Content-Type header is required',
        code: 'MISSING_CONTENT_TYPE'
      });
    }

    if (!contentType.includes('application/json')) {
      return res.status(400).json({
        success: false,
        error: 'Content-Type must be application/json',
        code: 'INVALID_CONTENT_TYPE',
        data: {
          received: contentType,
          expected: 'application/json'
        }
      });
    }
  }

  next();
};

/**
 * Validate request size
 */
const validateRequestSize = (maxSize = '10mb') => {
  return (req, res, next) => {
    const contentLength = req.get('Content-Length');
    
    if (contentLength) {
      const sizeInMB = parseInt(contentLength) / (1024 * 1024);
      const maxSizeInMB = parseInt(maxSize);
      
      if (sizeInMB > maxSizeInMB) {
        return res.status(413).json({
          success: false,
          error: 'Request entity too large',
          code: 'REQUEST_TOO_LARGE',
          data: {
            maxSize: maxSize,
            received: `${sizeInMB.toFixed(2)}MB`
          }
        });
      }
    }

    next();
  };
};

module.exports = {
  validateRequest,
  validateMultiple,
  validatePagination,
  validateDateRange,
  sanitizeInput,
  validateContentType,
  validateRequestSize
};