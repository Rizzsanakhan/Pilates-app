/**
 * Package Validation Schemas - Pilates Studio Management App
 * 
 * Purpose: Joi validation schemas for package-related API endpoints
 * Provides: Package creation, assignment, usage tracking validation
 * 
 * Generated: 2025-09-27
 */

const Joi = require('joi');

/**
 * Base package schema with common fields
 */
const basePackageSchema = {
  name: Joi.string().min(2).max(100).trim().required()
    .messages({
      'string.min': 'Package name must be at least 2 characters long',
      'string.max': 'Package name cannot exceed 100 characters',
      'any.required': 'Package name is required'
    }),
  
  description: Joi.string().max(1000).trim().optional()
    .messages({
      'string.max': 'Description cannot exceed 1000 characters'
    }),
  
  type: Joi.string().valid('class_pack', 'unlimited_monthly', 'unlimited_weekly', 'membership', 'trial').required()
    .messages({
      'any.only': 'Invalid package type',
      'any.required': 'Package type is required'
    }),
  
  classCount: Joi.number().integer().min(0).when('type', {
    is: 'class_pack',
    then: Joi.min(1).max(100).required(),
    otherwise: Joi.optional()
  })
    .messages({
      'number.min': 'Class pack must include at least 1 class',
      'number.max': 'Class pack cannot exceed 100 classes',
      'any.required': 'Class count is required for class packs'
    }),
  
  validityPeriod: Joi.number().integer().min(1).max(365).required()
    .messages({
      'number.min': 'Validity period must be at least 1 day',
      'number.max': 'Validity period cannot exceed 365 days',
      'any.required': 'Validity period is required'
    }),
  
  price: Joi.number().precision(2).min(0).max(10000).required()
    .messages({
      'number.min': 'Price cannot be negative',
      'number.max': 'Price cannot exceed $10,000',
      'any.required': 'Price is required'
    }),
  
  allowedClassTypes: Joi.array().items(
    Joi.string().valid('mat_pilates', 'reformer', 'cadillac', 'chair', 'barrel', 'mixed', 'all')
  ).min(1).required()
    .messages({
      'array.min': 'At least one class type must be allowed',
      'any.required': 'Allowed class types are required'
    }),
  
  allowedLevels: Joi.array().items(
    Joi.string().valid('beginner', 'intermediate', 'advanced', 'all_levels', 'mixed', 'all')
  ).min(1).required()
    .messages({
      'array.min': 'At least one class level must be allowed',
      'any.required': 'Allowed class levels are required'
    }),
  
  restrictions: Joi.object({
    maxClassesPerDay: Joi.number().integer().min(1).max(10).optional(),
    maxClassesPerWeek: Joi.number().integer().min(1).max(50).optional(),
    blackoutDates: Joi.array().items(Joi.date()).optional(),
    excludeHolidays: Joi.boolean().default(false),
    requireAdvanceBooking: Joi.number().integer().min(0).max(168).optional() // hours
  }).optional(),
  
  benefits: Joi.array().items(Joi.string().trim()).max(10).optional()
    .messages({
      'array.max': 'Cannot have more than 10 benefits listed'
    }),
  
  terms: Joi.string().max(2000).trim().optional()
    .messages({
      'string.max': 'Terms cannot exceed 2000 characters'
    }),
  
  notes: Joi.string().max(500).trim().optional()
    .messages({
      'string.max': 'Notes cannot exceed 500 characters'
    })
};

/**
 * Schema for creating a new package
 */
const createPackageSchema = Joi.object({
  ...basePackageSchema,
  
  isActive: Joi.boolean().default(true),
  
  discountTiers: Joi.array().items(
    Joi.object({
      minQuantity: Joi.number().integer().min(1).required(),
      discountType: Joi.string().valid('percentage', 'fixed').required(),
      discountValue: Joi.number().min(0).required(),
      description: Joi.string().max(200).trim().optional()
    })
  ).max(5).optional()
    .messages({
      'array.max': 'Cannot have more than 5 discount tiers'
    }),
  
  autoRenew: Joi.boolean().when('type', {
    is: Joi.valid('unlimited_monthly', 'unlimited_weekly', 'membership'),
    then: Joi.default(false),
    otherwise: Joi.forbidden()
  }),
  
  prorationPolicy: Joi.string().valid('none', 'daily', 'weekly').when('type', {
    is: Joi.valid('unlimited_monthly', 'unlimited_weekly', 'membership'),
    then: Joi.default('none'),
    otherwise: Joi.forbidden()
  })
});

/**
 * Schema for updating a package
 */
const updatePackageSchema = Joi.object({
  name: basePackageSchema.name.optional(),
  description: basePackageSchema.description,
  validityPeriod: basePackageSchema.validityPeriod.optional(),
  price: basePackageSchema.price.optional(),
  allowedClassTypes: basePackageSchema.allowedClassTypes.optional(),
  allowedLevels: basePackageSchema.allowedLevels.optional(),
  restrictions: basePackageSchema.restrictions,
  benefits: basePackageSchema.benefits,
  terms: basePackageSchema.terms,
  notes: basePackageSchema.notes,
  
  isActive: Joi.boolean().optional(),
  
  discountTiers: Joi.array().items(
    Joi.object({
      minQuantity: Joi.number().integer().min(1).required(),
      discountType: Joi.string().valid('percentage', 'fixed').required(),
      discountValue: Joi.number().min(0).required(),
      description: Joi.string().max(200).trim().optional()
    })
  ).max(5).optional(),
  
  autoRenew: Joi.boolean().optional(),
  prorationPolicy: Joi.string().valid('none', 'daily', 'weekly').optional()
}).min(1)
  .messages({
    'object.min': 'At least one field must be provided for update'
  });

/**
 * Schema for package search/filtering
 */
const searchPackagesSchema = Joi.object({
  // Search filters
  name: Joi.string().min(1).max(100).trim().optional(),
  type: Joi.string().valid('class_pack', 'unlimited_monthly', 'unlimited_weekly', 'membership', 'trial').optional(),
  isActive: Joi.boolean().optional(),
  
  // Price filters
  minPrice: Joi.number().precision(2).min(0).optional(),
  maxPrice: Joi.number().precision(2).min(0).optional(),
  
  // Class filters
  classType: Joi.string().valid('mat_pilates', 'reformer', 'cadillac', 'chair', 'barrel', 'mixed', 'all').optional(),
  level: Joi.string().valid('beginner', 'intermediate', 'advanced', 'all_levels', 'mixed', 'all').optional(),
  
  // Validity filters
  minValidityDays: Joi.number().integer().min(1).optional(),
  maxValidityDays: Joi.number().integer().min(1).optional(),
  
  // Class count filters (for class packs)
  minClassCount: Joi.number().integer().min(1).optional(),
  maxClassCount: Joi.number().integer().min(1).optional(),
  
  // Pagination
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  
  // Sorting
  sortBy: Joi.string().valid('name', 'type', 'price', 'validityPeriod', 'createdAt').optional(),
  sortOrder: Joi.string().valid('asc', 'desc').default('asc'),
  
  // Include options
  includeInactive: Joi.boolean().default(false),
  includeUsageStats: Joi.boolean().default(false)
});

/**
 * Schema for package assignment to client
 */
const assignPackageSchema = Joi.object({
  clientId: Joi.string().required()
    .messages({
      'any.required': 'Client ID is required'
    }),
  
  packageId: Joi.string().required()
    .messages({
      'any.required': 'Package ID is required'
    }),
  
  purchaseDate: Joi.date().max('now').default(() => new Date()),
  
  paymentMethod: Joi.string().valid('cash', 'card', 'bank_transfer', 'online', 'other').required()
    .messages({
      'any.required': 'Payment method is required'
    }),
  
  paymentReference: Joi.string().max(100).trim().optional(),
  
  discount: Joi.object({
    type: Joi.string().valid('percentage', 'fixed').required(),
    value: Joi.number().min(0).required(),
    reason: Joi.string().max(200).trim().optional(),
    approvedBy: Joi.string().optional()
  }).optional(),
  
  finalAmount: Joi.number().precision(2).min(0).optional(),
  
  giftFromClient: Joi.string().optional(), // Client ID who gifted this package
  
  autoRenew: Joi.boolean().default(false),
  
  notes: Joi.string().max(500).trim().optional()
    .messages({
      'string.max': 'Notes cannot exceed 500 characters'
    })
});

/**
 * Schema for bulk package assignments
 */
const bulkAssignPackagesSchema = Joi.object({
  assignments: Joi.array().items(
    Joi.object({
      clientId: Joi.string().required(),
      packageId: Joi.string().required(),
      purchaseDate: Joi.date().max('now').optional(),
      paymentMethod: Joi.string().valid('cash', 'card', 'bank_transfer', 'online', 'other').required(),
      paymentReference: Joi.string().max(100).trim().optional(),
      discount: Joi.object({
        type: Joi.string().valid('percentage', 'fixed').required(),
        value: Joi.number().min(0).required(),
        reason: Joi.string().max(200).trim().optional()
      }).optional(),
      notes: Joi.string().max(500).trim().optional()
    })
  ).min(1).max(100).required()
    .messages({
      'array.min': 'At least one assignment is required',
      'array.max': 'Cannot assign more than 100 packages at once',
      'any.required': 'Assignments array is required'
    }),
  
  validateOnly: Joi.boolean().default(false),
  continueOnError: Joi.boolean().default(false)
});

/**
 * Schema for package usage/consumption
 */
const usePackageSchema = Joi.object({
  assignmentId: Joi.string().required()
    .messages({
      'any.required': 'Package assignment ID is required'
    }),
  
  classId: Joi.string().required()
    .messages({
      'any.required': 'Class ID is required'
    }),
  
  usageDate: Joi.date().max('now').default(() => new Date()),
  
  notes: Joi.string().max(200).trim().optional()
    .messages({
      'string.max': 'Notes cannot exceed 200 characters'
    })
});

/**
 * Schema for package extension/modification
 */
const modifyPackageAssignmentSchema = Joi.object({
  action: Joi.string().valid('extend', 'add_classes', 'freeze', 'unfreeze', 'cancel').required()
    .messages({
      'any.required': 'Action is required'
    }),
  
  // For extend action
  additionalDays: Joi.number().integer().min(1).max(365).when('action', {
    is: 'extend',
    then: Joi.required(),
    otherwise: Joi.forbidden()
  }),
  
  // For add_classes action
  additionalClasses: Joi.number().integer().min(1).max(100).when('action', {
    is: 'add_classes',
    then: Joi.required(),
    otherwise: Joi.forbidden()
  }),
  
  // For freeze action
  freezeReason: Joi.string().min(5).max(500).trim().when('action', {
    is: 'freeze',
    then: Joi.required(),
    otherwise: Joi.forbidden()
  }),
  
  freezeUntil: Joi.date().min('now').when('action', {
    is: 'freeze',
    then: Joi.optional(),
    otherwise: Joi.forbidden()
  }),
  
  // For cancel action
  cancellationReason: Joi.string().min(5).max(500).trim().when('action', {
    is: 'cancel',
    then: Joi.required(),
    otherwise: Joi.forbidden()
  }),
  
  refundAmount: Joi.number().precision(2).min(0).when('action', {
    is: 'cancel',
    then: Joi.optional(),
    otherwise: Joi.forbidden()
  }),
  
  // Additional payment for extensions/additions
  additionalPayment: Joi.object({
    amount: Joi.number().precision(2).min(0).required(),
    paymentMethod: Joi.string().valid('cash', 'card', 'bank_transfer', 'online', 'other').required(),
    paymentReference: Joi.string().max(100).trim().optional()
  }).when('action', {
    is: Joi.valid('extend', 'add_classes'),
    then: Joi.optional(),
    otherwise: Joi.forbidden()
  }),
  
  notes: Joi.string().max(500).trim().optional()
    .messages({
      'string.max': 'Notes cannot exceed 500 characters'
    }),
  
  approvedBy: Joi.string().optional() // For administrative actions
});

/**
 * Schema for package transfer between clients
 */
const transferPackageSchema = Joi.object({
  fromClientId: Joi.string().required()
    .messages({
      'any.required': 'Source client ID is required'
    }),
  
  toClientId: Joi.string().required()
    .messages({
      'any.required': 'Destination client ID is required'
    }),
  
  assignmentId: Joi.string().required()
    .messages({
      'any.required': 'Package assignment ID is required'
    }),
  
  transferFee: Joi.number().precision(2).min(0).optional(),
  
  reason: Joi.string().min(10).max(500).trim().required()
    .messages({
      'string.min': 'Transfer reason must be at least 10 characters',
      'string.max': 'Transfer reason cannot exceed 500 characters',
      'any.required': 'Transfer reason is required'
    }),
  
  approvedBy: Joi.string().required()
    .messages({
      'any.required': 'Approval by staff member is required'
    }),
  
  notes: Joi.string().max(500).trim().optional()
});

/**
 * Schema for package analytics
 */
const packageAnalyticsSchema = Joi.object({
  startDate: Joi.date().iso().optional(),
  endDate: Joi.date().iso().min(Joi.ref('startDate')).optional(),
  packageId: Joi.string().optional(),
  packageType: Joi.string().valid('class_pack', 'unlimited_monthly', 'unlimited_weekly', 'membership', 'trial').optional(),
  includeUsage: Joi.boolean().default(true),
  includeRevenue: Joi.boolean().default(true),
  includeExpiration: Joi.boolean().default(true),
  groupBy: Joi.string().valid('day', 'week', 'month', 'quarter').default('month')
});

module.exports = {
  createPackageSchema,
  updatePackageSchema,
  searchPackagesSchema,
  assignPackageSchema,
  bulkAssignPackagesSchema,
  usePackageSchema,
  modifyPackageAssignmentSchema,
  transferPackageSchema,
  packageAnalyticsSchema
};