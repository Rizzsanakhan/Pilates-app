/**
 * Client Validation Schemas - Pilates Studio Management App
 * 
 * Purpose: Joi validation schemas for client-related API endpoints
 * Provides: Request validation, data sanitization, type checking
 * 
 * Generated: 2025-09-27
 */

const Joi = require('joi');

/**
 * Base client schema with common fields
 */
const baseClientSchema = {
  name: Joi.string().min(2).max(100).trim().required()
    .messages({
      'string.min': 'Name must be at least 2 characters long',
      'string.max': 'Name cannot exceed 100 characters',
      'any.required': 'Name is required'
    }),
  
  email: Joi.string().email().lowercase().trim().required()
    .messages({
      'string.email': 'Please provide a valid email address',
      'any.required': 'Email is required'
    }),
  
  phone: Joi.string().pattern(/^[\+]?[1-9][\d]{0,15}$/).trim().optional()
    .messages({
      'string.pattern.base': 'Please provide a valid phone number'
    }),
  
  dateOfBirth: Joi.date().max('now').optional()
    .messages({
      'date.max': 'Date of birth cannot be in the future'
    }),
  
  emergencyContact: Joi.object({
    name: Joi.string().min(2).max(100).trim().required(),
    phone: Joi.string().pattern(/^[\+]?[1-9][\d]{0,15}$/).trim().required(),
    relationship: Joi.string().min(2).max(50).trim().required()
  }).optional(),
  
  medicalNotes: Joi.string().max(1000).trim().optional()
    .messages({
      'string.max': 'Medical notes cannot exceed 1000 characters'
    }),
  
  fitnessLevel: Joi.string().valid('beginner', 'intermediate', 'advanced').optional(),
  
  goals: Joi.array().items(Joi.string().trim()).max(10).optional()
    .messages({
      'array.max': 'Cannot have more than 10 goals'
    }),
  
  preferences: Joi.object({
    classTypes: Joi.array().items(Joi.string().valid('mat_pilates', 'reformer', 'cadillac', 'chair')).optional(),
    timeSlots: Joi.array().items(Joi.string().valid('morning', 'afternoon', 'evening')).optional(),
    reminderPreferences: Joi.object({
      email: Joi.boolean().default(true),
      sms: Joi.boolean().default(false),
      hoursBeforeClass: Joi.number().integer().min(1).max(48).default(24)
    }).optional()
  }).optional(),
  
  notes: Joi.string().max(500).trim().optional()
    .messages({
      'string.max': 'Notes cannot exceed 500 characters'
    })
};

/**
 * Schema for creating a new client
 */
const createClientSchema = Joi.object({
  ...baseClientSchema,
  agreementSigned: Joi.boolean().valid(true).required()
    .messages({
      'any.only': 'Client must sign the agreement before registration',
      'any.required': 'Agreement signature is required'
    }),
  
  waiverSigned: Joi.boolean().valid(true).required()
    .messages({
      'any.only': 'Client must sign the waiver before registration',
      'any.required': 'Waiver signature is required'
    }),
  
  registrationSource: Joi.string().valid('website', 'referral', 'walk_in', 'social_media', 'other').optional()
});

/**
 * Schema for updating client information
 */
const updateClientSchema = Joi.object({
  name: baseClientSchema.name.optional(),
  email: baseClientSchema.email.optional(),
  phone: baseClientSchema.phone,
  dateOfBirth: baseClientSchema.dateOfBirth,
  emergencyContact: baseClientSchema.emergencyContact,
  medicalNotes: baseClientSchema.medicalNotes,
  fitnessLevel: baseClientSchema.fitnessLevel,
  goals: baseClientSchema.goals,
  preferences: baseClientSchema.preferences,
  notes: baseClientSchema.notes,
  
  isActive: Joi.boolean().optional()
}).min(1)
  .messages({
    'object.min': 'At least one field must be provided for update'
  });

/**
 * Schema for searching clients
 */
const searchClientsSchema = Joi.object({
  // Search filters
  name: Joi.string().min(1).max(100).trim().optional(),
  email: Joi.string().email().lowercase().trim().optional(),
  phone: Joi.string().trim().optional(),
  fitnessLevel: Joi.string().valid('beginner', 'intermediate', 'advanced').optional(),
  isActive: Joi.boolean().optional(),
  hasActivePackages: Joi.boolean().optional(),
  registrationSource: Joi.string().valid('website', 'referral', 'walk_in', 'social_media', 'other').optional(),
  
  // Date filters
  registeredAfter: Joi.date().iso().optional(),
  registeredBefore: Joi.date().iso().optional(),
  lastActiveAfter: Joi.date().iso().optional(),
  lastActiveBefore: Joi.date().iso().optional(),
  
  // Pagination
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  
  // Sorting
  sortBy: Joi.string().valid('name', 'email', 'createdAt', 'lastActive', 'fitnessLevel').optional(),
  sortOrder: Joi.string().valid('asc', 'desc').default('asc'),
  
  // Include options
  includeInactive: Joi.boolean().default(false),
  includePackages: Joi.boolean().default(false),
  includeEnrollments: Joi.boolean().default(false)
});

/**
 * Schema for package assignment
 */
const assignPackageSchema = Joi.object({
  packageId: Joi.string().required()
    .messages({
      'any.required': 'Package ID is required'
    }),
  
  purchaseDate: Joi.date().max('now').default(() => new Date()),
  
  paymentMethod: Joi.string().valid('cash', 'card', 'bank_transfer', 'other').required()
    .messages({
      'any.required': 'Payment method is required'
    }),
  
  paymentReference: Joi.string().max(100).trim().optional(),
  
  discount: Joi.object({
    type: Joi.string().valid('percentage', 'fixed').required(),
    value: Joi.number().min(0).required(),
    reason: Joi.string().max(200).trim().optional()
  }).optional(),
  
  notes: Joi.string().max(500).trim().optional()
});

/**
 * Schema for client analytics query
 */
const clientAnalyticsSchema = Joi.object({
  startDate: Joi.date().iso().optional(),
  endDate: Joi.date().iso().min(Joi.ref('startDate')).optional(),
  includePackages: Joi.boolean().default(true),
  includeEnrollments: Joi.boolean().default(true),
  includeAttendance: Joi.boolean().default(true),
  groupBy: Joi.string().valid('day', 'week', 'month', 'quarter').default('month')
});

/**
 * Schema for bulk client creation
 */
const bulkCreateClientsSchema = Joi.object({
  clients: Joi.array().items(
    Joi.object({
      ...baseClientSchema,
      agreementSigned: Joi.boolean().valid(true).required(),
      waiverSigned: Joi.boolean().valid(true).required(),
      registrationSource: Joi.string().valid('website', 'referral', 'walk_in', 'social_media', 'other').optional()
    })
  ).min(1).max(50).required()
    .messages({
      'array.min': 'At least one client is required',
      'array.max': 'Cannot create more than 50 clients at once',
      'any.required': 'Clients array is required'
    }),
  
  validateOnly: Joi.boolean().default(false),
  continueOnError: Joi.boolean().default(false)
});

/**
 * Schema for enrollment eligibility check
 */
const enrollmentEligibilitySchema = Joi.object({
  clientId: Joi.string().required(),
  classId: Joi.string().required(),
  checkDate: Joi.date().iso().optional()
});

module.exports = {
  createClientSchema,
  updateClientSchema,
  searchClientsSchema,
  assignPackageSchema,
  clientAnalyticsSchema,
  bulkCreateClientsSchema,
  enrollmentEligibilitySchema
};