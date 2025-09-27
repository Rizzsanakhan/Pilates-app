/**
 * Class Validation Schemas - Pilates Studio Management App
 * 
 * Purpose: Joi validation schemas for class-related API endpoints
 * Provides: Class scheduling validation, enrollment management, attendance tracking
 * 
 * Generated: 2025-09-27
 */

const Joi = require('joi');

/**
 * Base class schema with common fields
 */
const baseClassSchema = {
  name: Joi.string().min(2).max(100).trim().required()
    .messages({
      'string.min': 'Class name must be at least 2 characters long',
      'string.max': 'Class name cannot exceed 100 characters',
      'any.required': 'Class name is required'
    }),
  
  description: Joi.string().max(1000).trim().optional()
    .messages({
      'string.max': 'Description cannot exceed 1000 characters'
    }),
  
  type: Joi.string().valid('mat_pilates', 'reformer', 'cadillac', 'chair', 'barrel', 'mixed').required()
    .messages({
      'any.only': 'Invalid class type',
      'any.required': 'Class type is required'
    }),
  
  level: Joi.string().valid('beginner', 'intermediate', 'advanced', 'all_levels', 'mixed').required()
    .messages({
      'any.only': 'Invalid class level',
      'any.required': 'Class level is required'
    }),
  
  duration: Joi.number().integer().min(15).max(180).required()
    .messages({
      'number.min': 'Class duration must be at least 15 minutes',
      'number.max': 'Class duration cannot exceed 180 minutes',
      'any.required': 'Class duration is required'
    }),
  
  maxCapacity: Joi.number().integer().min(1).max(50).required()
    .messages({
      'number.min': 'Class must have at least 1 spot',
      'number.max': 'Class capacity cannot exceed 50',
      'any.required': 'Maximum capacity is required'
    }),
  
  price: Joi.number().precision(2).min(0).max(500).required()
    .messages({
      'number.min': 'Price cannot be negative',
      'number.max': 'Price cannot exceed $500',
      'any.required': 'Price is required'
    }),
  
  trainerId: Joi.string().required()
    .messages({
      'any.required': 'Trainer is required'
    }),
  
  requirements: Joi.array().items(Joi.string().trim()).max(10).optional()
    .messages({
      'array.max': 'Cannot have more than 10 requirements'
    }),
  
  equipment: Joi.array().items(
    Joi.string().valid(
      'mat', 'reformer', 'cadillac', 'chair', 'barrel',
      'magic_circle', 'resistance_bands', 'blocks', 'straps'
    )
  ).max(15).optional()
    .messages({
      'array.max': 'Cannot have more than 15 equipment items'
    }),
  
  tags: Joi.array().items(Joi.string().trim()).max(10).optional()
    .messages({
      'array.max': 'Cannot have more than 10 tags'
    }),
  
  notes: Joi.string().max(500).trim().optional()
    .messages({
      'string.max': 'Notes cannot exceed 500 characters'
    })
};

/**
 * Schema for creating a single class
 */
const createClassSchema = Joi.object({
  ...baseClassSchema,
  
  startTime: Joi.date().min('now').required()
    .messages({
      'date.min': 'Class start time must be in the future',
      'any.required': 'Start time is required'
    }),
  
  recurrence: Joi.object({
    type: Joi.string().valid('none', 'daily', 'weekly', 'monthly').default('none'),
    interval: Joi.number().integer().min(1).max(12).default(1),
    daysOfWeek: Joi.array().items(Joi.number().integer().min(0).max(6)).when('type', {
      is: 'weekly',
      then: Joi.required(),
      otherwise: Joi.optional()
    }),
    endDate: Joi.date().min(Joi.ref('startTime')).optional(),
    occurrences: Joi.number().integer().min(1).max(100).optional()
  }).optional(),
  
  allowWaitlist: Joi.boolean().default(true),
  waitlistCapacity: Joi.number().integer().min(0).max(20).default(10),
  
  cancellationPolicy: Joi.object({
    hoursBeforeClass: Joi.number().integer().min(1).max(168).default(24),
    penaltyType: Joi.string().valid('none', 'partial_refund', 'no_refund', 'credit').default('none'),
    penaltyAmount: Joi.number().precision(2).min(0).optional()
  }).optional()
});

/**
 * Schema for creating recurring classes
 */
const createRecurringClassSchema = Joi.object({
  ...baseClassSchema,
  
  startDate: Joi.date().min('now').required()
    .messages({
      'date.min': 'Start date must be in the future',
      'any.required': 'Start date is required'
    }),
  
  startTime: Joi.string().pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).required()
    .messages({
      'string.pattern.base': 'Start time must be in HH:MM format',
      'any.required': 'Start time is required'
    }),
  
  recurrence: Joi.object({
    type: Joi.string().valid('daily', 'weekly', 'monthly').required(),
    interval: Joi.number().integer().min(1).max(12).default(1),
    daysOfWeek: Joi.array().items(Joi.number().integer().min(0).max(6)).when('type', {
      is: 'weekly',
      then: Joi.required(),
      otherwise: Joi.optional()
    }),
    endDate: Joi.date().min(Joi.ref('startDate')).optional(),
    occurrences: Joi.number().integer().min(1).max(100).optional()
  }).required(),
  
  allowWaitlist: Joi.boolean().default(true),
  waitlistCapacity: Joi.number().integer().min(0).max(20).default(10),
  
  cancellationPolicy: Joi.object({
    hoursBeforeClass: Joi.number().integer().min(1).max(168).default(24),
    penaltyType: Joi.string().valid('none', 'partial_refund', 'no_refund', 'credit').default('none'),
    penaltyAmount: Joi.number().precision(2).min(0).optional()
  }).optional()
});

/**
 * Schema for updating a class
 */
const updateClassSchema = Joi.object({
  name: baseClassSchema.name.optional(),
  description: baseClassSchema.description,
  type: baseClassSchema.type.optional(),
  level: baseClassSchema.level.optional(),
  duration: baseClassSchema.duration.optional(),
  maxCapacity: baseClassSchema.maxCapacity.optional(),
  price: baseClassSchema.price.optional(),
  trainerId: baseClassSchema.trainerId.optional(),
  requirements: baseClassSchema.requirements,
  equipment: baseClassSchema.equipment,
  tags: baseClassSchema.tags,
  notes: baseClassSchema.notes,
  
  startTime: Joi.date().optional(),
  
  allowWaitlist: Joi.boolean().optional(),
  waitlistCapacity: Joi.number().integer().min(0).max(20).optional(),
  
  cancellationPolicy: Joi.object({
    hoursBeforeClass: Joi.number().integer().min(1).max(168).optional(),
    penaltyType: Joi.string().valid('none', 'partial_refund', 'no_refund', 'credit').optional(),
    penaltyAmount: Joi.number().precision(2).min(0).optional()
  }).optional(),
  
  isActive: Joi.boolean().optional()
}).min(1)
  .messages({
    'object.min': 'At least one field must be provided for update'
  });

/**
 * Schema for class search/filtering
 */
const searchClassesSchema = Joi.object({
  // Search filters
  name: Joi.string().min(1).max(100).trim().optional(),
  type: Joi.string().valid('mat_pilates', 'reformer', 'cadillac', 'chair', 'barrel', 'mixed').optional(),
  level: Joi.string().valid('beginner', 'intermediate', 'advanced', 'all_levels', 'mixed').optional(),
  trainerId: Joi.string().optional(),
  isActive: Joi.boolean().optional(),
  hasAvailableSpots: Joi.boolean().optional(),
  
  // Date/time filters
  startDate: Joi.date().iso().optional(),
  endDate: Joi.date().iso().min(Joi.ref('startDate')).optional(),
  dayOfWeek: Joi.number().integer().min(0).max(6).optional(),
  timeOfDay: Joi.string().valid('morning', 'afternoon', 'evening').optional(),
  
  // Price filters
  minPrice: Joi.number().precision(2).min(0).optional(),
  maxPrice: Joi.number().precision(2).min(0).optional(),
  
  // Capacity filters
  minCapacity: Joi.number().integer().min(1).optional(),
  maxCapacity: Joi.number().integer().min(1).optional(),
  
  // Equipment filters
  equipment: Joi.array().items(
    Joi.string().valid(
      'mat', 'reformer', 'cadillac', 'chair', 'barrel',
      'magic_circle', 'resistance_bands', 'blocks', 'straps'
    )
  ).optional(),
  
  // Tags
  tags: Joi.array().items(Joi.string().trim()).optional(),
  
  // Pagination
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  
  // Sorting
  sortBy: Joi.string().valid('name', 'startTime', 'price', 'level', 'maxCapacity', 'createdAt').optional(),
  sortOrder: Joi.string().valid('asc', 'desc').default('asc'),
  
  // Include options
  includeInactive: Joi.boolean().default(false),
  includeEnrollments: Joi.boolean().default(false),
  includeTrainer: Joi.boolean().default(false)
});

/**
 * Schema for class enrollment
 */
const enrollInClassSchema = Joi.object({
  clientId: Joi.string().required()
    .messages({
      'any.required': 'Client ID is required'
    }),
  
  packageAssignmentId: Joi.string().optional(),
  
  notes: Joi.string().max(200).trim().optional()
    .messages({
      'string.max': 'Notes cannot exceed 200 characters'
    }),
  
  waitlistIfFull: Joi.boolean().default(true)
});

/**
 * Schema for bulk enrollment
 */
const bulkEnrollSchema = Joi.object({
  classId: Joi.string().required(),
  enrollments: Joi.array().items(
    Joi.object({
      clientId: Joi.string().required(),
      packageAssignmentId: Joi.string().optional(),
      notes: Joi.string().max(200).trim().optional()
    })
  ).min(1).max(50).required()
    .messages({
      'array.min': 'At least one enrollment is required',
      'array.max': 'Cannot enroll more than 50 clients at once'
    }),
  
  waitlistIfFull: Joi.boolean().default(true),
  continueOnError: Joi.boolean().default(false)
});

/**
 * Schema for attendance recording
 */
const recordAttendanceSchema = Joi.object({
  attendanceRecords: Joi.array().items(
    Joi.object({
      enrollmentId: Joi.string().required(),
      status: Joi.string().valid('present', 'absent', 'late', 'left_early').required(),
      arrivalTime: Joi.date().when('status', {
        is: Joi.valid('present', 'late'),
        then: Joi.optional(),
        otherwise: Joi.forbidden()
      }),
      departureTime: Joi.date().when('status', {
        is: 'left_early',
        then: Joi.optional(),
        otherwise: Joi.forbidden()
      }),
      notes: Joi.string().max(200).trim().optional()
    })
  ).min(1).required()
    .messages({
      'array.min': 'At least one attendance record is required',
      'any.required': 'Attendance records are required'
    }),
  
  classNotes: Joi.string().max(1000).trim().optional()
    .messages({
      'string.max': 'Class notes cannot exceed 1000 characters'
    })
});

/**
 * Schema for class cancellation
 */
const cancelClassSchema = Joi.object({
  reason: Joi.string().min(5).max(500).trim().required()
    .messages({
      'string.min': 'Cancellation reason must be at least 5 characters',
      'string.max': 'Cancellation reason cannot exceed 500 characters',
      'any.required': 'Cancellation reason is required'
    }),
  
  notifyClients: Joi.boolean().default(true),
  
  refundPolicy: Joi.string().valid('full_refund', 'credit', 'no_refund', 'custom').default('credit'),
  
  customRefundAmount: Joi.number().precision(2).min(0).when('refundPolicy', {
    is: 'custom',
    then: Joi.required(),
    otherwise: Joi.forbidden()
  }),
  
  rescheduleOptions: Joi.array().items(Joi.string()).max(5).optional()
    .messages({
      'array.max': 'Cannot provide more than 5 reschedule options'
    })
});

/**
 * Schema for waitlist management
 */
const waitlistActionSchema = Joi.object({
  action: Joi.string().valid('add', 'remove', 'promote').required()
    .messages({
      'any.required': 'Action is required'
    }),
  
  clientId: Joi.string().when('action', {
    is: Joi.valid('add', 'remove'),
    then: Joi.required(),
    otherwise: Joi.optional()
  }),
  
  enrollmentId: Joi.string().when('action', {
    is: 'promote',
    then: Joi.required(),
    otherwise: Joi.optional()
  }),
  
  priority: Joi.number().integer().min(1).when('action', {
    is: 'add',
    then: Joi.optional(),
    otherwise: Joi.forbidden()
  }),
  
  notes: Joi.string().max(200).trim().optional()
});

/**
 * Schema for class analytics
 */
const classAnalyticsSchema = Joi.object({
  startDate: Joi.date().iso().optional(),
  endDate: Joi.date().iso().min(Joi.ref('startDate')).optional(),
  trainerId: Joi.string().optional(),
  classType: Joi.string().valid('mat_pilates', 'reformer', 'cadillac', 'chair', 'barrel', 'mixed').optional(),
  level: Joi.string().valid('beginner', 'intermediate', 'advanced', 'all_levels', 'mixed').optional(),
  includeAttendance: Joi.boolean().default(true),
  includeRevenue: Joi.boolean().default(true),
  groupBy: Joi.string().valid('day', 'week', 'month', 'quarter').default('month')
});

module.exports = {
  createClassSchema,
  createRecurringClassSchema,
  updateClassSchema,
  searchClassesSchema,
  enrollInClassSchema,
  bulkEnrollSchema,
  recordAttendanceSchema,
  cancelClassSchema,
  waitlistActionSchema,
  classAnalyticsSchema
};