/**
 * Trainer Validation Schemas - Pilates Studio Management App
 * 
 * Purpose: Joi validation schemas for trainer-related API endpoints
 * Provides: Authentication validation, profile management, scheduling validation
 * 
 * Generated: 2025-09-27
 */

const Joi = require('joi');

/**
 * Base trainer schema with common fields
 */
const baseTrainerSchema = {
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
  
  bio: Joi.string().max(1000).trim().optional()
    .messages({
      'string.max': 'Bio cannot exceed 1000 characters'
    }),
  
  certifications: Joi.array().items(
    Joi.object({
      name: Joi.string().min(2).max(200).trim().required(),
      issuingOrganization: Joi.string().min(2).max(200).trim().required(),
      issueDate: Joi.date().max('now').required(),
      expiryDate: Joi.date().min(Joi.ref('issueDate')).optional(),
      certificateNumber: Joi.string().max(100).trim().optional()
    })
  ).max(20).optional()
    .messages({
      'array.max': 'Cannot have more than 20 certifications'
    }),
  
  specializations: Joi.array().items(
    Joi.string().valid(
      'mat_pilates',
      'reformer',
      'cadillac',
      'chair',
      'barrel',
      'prenatal',
      'postnatal',
      'seniors',
      'rehabilitation',
      'athletic_conditioning',
      'dance_conditioning'
    )
  ).min(1).max(10).optional()
    .messages({
      'array.min': 'At least one specialization is required',
      'array.max': 'Cannot have more than 10 specializations'
    }),
  
  experience: Joi.object({
    yearsTeaching: Joi.number().integer().min(0).max(50).optional(),
    previousStudios: Joi.array().items(Joi.string().trim()).max(10).optional(),
    teachingPhilosophy: Joi.string().max(1000).trim().optional()
  }).optional(),
  
  availability: Joi.object({
    monday: Joi.array().items(
      Joi.object({
        start: Joi.string().pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).required(),
        end: Joi.string().pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).required()
      })
    ).optional(),
    tuesday: Joi.array().items(
      Joi.object({
        start: Joi.string().pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).required(),
        end: Joi.string().pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).required()
      })
    ).optional(),
    wednesday: Joi.array().items(
      Joi.object({
        start: Joi.string().pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).required(),
        end: Joi.string().pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).required()
      })
    ).optional(),
    thursday: Joi.array().items(
      Joi.object({
        start: Joi.string().pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).required(),
        end: Joi.string().pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).required()
      })
    ).optional(),
    friday: Joi.array().items(
      Joi.object({
        start: Joi.string().pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).required(),
        end: Joi.string().pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).required()
      })
    ).optional(),
    saturday: Joi.array().items(
      Joi.object({
        start: Joi.string().pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).required(),
        end: Joi.string().pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).required()
      })
    ).optional(),
    sunday: Joi.array().items(
      Joi.object({
        start: Joi.string().pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).required(),
        end: Joi.string().pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).required()
      })
    ).optional()
  }).optional(),
  
  hourlyRate: Joi.number().precision(2).min(0).max(1000).optional()
    .messages({
      'number.min': 'Hourly rate cannot be negative',
      'number.max': 'Hourly rate cannot exceed $1000'
    }),
  
  notes: Joi.string().max(500).trim().optional()
    .messages({
      'string.max': 'Notes cannot exceed 500 characters'
    })
};

/**
 * Schema for trainer registration
 */
const createTrainerSchema = Joi.object({
  ...baseTrainerSchema,
  
  password: Joi.string().min(8).max(128).pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/).required()
    .messages({
      'string.min': 'Password must be at least 8 characters long',
      'string.max': 'Password cannot exceed 128 characters',
      'string.pattern.base': 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
      'any.required': 'Password is required'
    }),
  
  confirmPassword: Joi.string().valid(Joi.ref('password')).required()
    .messages({
      'any.only': 'Password confirmation does not match',
      'any.required': 'Password confirmation is required'
    }),
  
  role: Joi.string().valid('trainer', 'senior_trainer', 'manager', 'admin').default('trainer'),
  
  hireDate: Joi.date().max('now').default(() => new Date()),
  
  employmentType: Joi.string().valid('full_time', 'part_time', 'contractor', 'substitute').default('part_time'),
  
  emergencyContact: Joi.object({
    name: Joi.string().min(2).max(100).trim().required(),
    phone: Joi.string().pattern(/^[\+]?[1-9][\d]{0,15}$/).trim().required(),
    relationship: Joi.string().min(2).max(50).trim().required()
  }).required()
    .messages({
      'any.required': 'Emergency contact is required'
    })
});

/**
 * Schema for trainer login
 */
const loginSchema = Joi.object({
  email: Joi.string().email().lowercase().trim().required()
    .messages({
      'string.email': 'Please provide a valid email address',
      'any.required': 'Email is required'
    }),
  
  password: Joi.string().min(1).required()
    .messages({
      'any.required': 'Password is required'
    }),
  
  rememberMe: Joi.boolean().default(false)
});

/**
 * Schema for password change
 */
const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().required()
    .messages({
      'any.required': 'Current password is required'
    }),
  
  newPassword: Joi.string().min(8).max(128).pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/).required()
    .messages({
      'string.min': 'Password must be at least 8 characters long',
      'string.max': 'Password cannot exceed 128 characters',
      'string.pattern.base': 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
      'any.required': 'New password is required'
    }),
  
  confirmNewPassword: Joi.string().valid(Joi.ref('newPassword')).required()
    .messages({
      'any.only': 'Password confirmation does not match',
      'any.required': 'Password confirmation is required'
    })
});

/**
 * Schema for password reset request
 */
const resetPasswordRequestSchema = Joi.object({
  email: Joi.string().email().lowercase().trim().required()
    .messages({
      'string.email': 'Please provide a valid email address',
      'any.required': 'Email is required'
    })
});

/**
 * Schema for password reset
 */
const resetPasswordSchema = Joi.object({
  token: Joi.string().required()
    .messages({
      'any.required': 'Reset token is required'
    }),
  
  newPassword: Joi.string().min(8).max(128).pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/).required()
    .messages({
      'string.min': 'Password must be at least 8 characters long',
      'string.max': 'Password cannot exceed 128 characters',
      'string.pattern.base': 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
      'any.required': 'New password is required'
    }),
  
  confirmNewPassword: Joi.string().valid(Joi.ref('newPassword')).required()
    .messages({
      'any.only': 'Password confirmation does not match',
      'any.required': 'Password confirmation is required'
    })
});

/**
 * Schema for updating trainer profile
 */
const updateTrainerSchema = Joi.object({
  name: baseTrainerSchema.name.optional(),
  phone: baseTrainerSchema.phone,
  bio: baseTrainerSchema.bio,
  certifications: baseTrainerSchema.certifications,
  specializations: baseTrainerSchema.specializations,
  experience: baseTrainerSchema.experience,
  availability: baseTrainerSchema.availability,
  hourlyRate: baseTrainerSchema.hourlyRate,
  notes: baseTrainerSchema.notes,
  
  isActive: Joi.boolean().optional(),
  
  emergencyContact: Joi.object({
    name: Joi.string().min(2).max(100).trim().optional(),
    phone: Joi.string().pattern(/^[\+]?[1-9][\d]{0,15}$/).trim().optional(),
    relationship: Joi.string().min(2).max(50).trim().optional()
  }).optional()
}).min(1)
  .messages({
    'object.min': 'At least one field must be provided for update'
  });

/**
 * Schema for admin updating trainer role/status
 */
const adminUpdateTrainerSchema = Joi.object({
  role: Joi.string().valid('trainer', 'senior_trainer', 'manager', 'admin').optional(),
  employmentType: Joi.string().valid('full_time', 'part_time', 'contractor', 'substitute').optional(),
  isActive: Joi.boolean().optional(),
  hourlyRate: baseTrainerSchema.hourlyRate,
  notes: baseTrainerSchema.notes
}).min(1)
  .messages({
    'object.min': 'At least one field must be provided for update'
  });

/**
 * Schema for searching trainers
 */
const searchTrainersSchema = Joi.object({
  // Search filters
  name: Joi.string().min(1).max(100).trim().optional(),
  email: Joi.string().email().lowercase().trim().optional(),
  role: Joi.string().valid('trainer', 'senior_trainer', 'manager', 'admin').optional(),
  employmentType: Joi.string().valid('full_time', 'part_time', 'contractor', 'substitute').optional(),
  specializations: Joi.array().items(
    Joi.string().valid(
      'mat_pilates', 'reformer', 'cadillac', 'chair', 'barrel',
      'prenatal', 'postnatal', 'seniors', 'rehabilitation',
      'athletic_conditioning', 'dance_conditioning'
    )
  ).optional(),
  isActive: Joi.boolean().optional(),
  
  // Date filters
  hiredAfter: Joi.date().iso().optional(),
  hiredBefore: Joi.date().iso().optional(),
  minExperience: Joi.number().integer().min(0).optional(),
  maxExperience: Joi.number().integer().min(0).optional(),
  
  // Availability filters
  availableDay: Joi.string().valid('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday').optional(),
  availableTime: Joi.string().pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).optional(),
  
  // Pagination
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  
  // Sorting
  sortBy: Joi.string().valid('name', 'email', 'role', 'hireDate', 'hourlyRate').optional(),
  sortOrder: Joi.string().valid('asc', 'desc').default('asc'),
  
  // Include options
  includeInactive: Joi.boolean().default(false),
  includeSchedule: Joi.boolean().default(false)
});

/**
 * Schema for trainer schedule query
 */
const trainerScheduleSchema = Joi.object({
  startDate: Joi.date().iso().required()
    .messages({
      'any.required': 'Start date is required'
    }),
  
  endDate: Joi.date().iso().min(Joi.ref('startDate')).required()
    .messages({
      'date.min': 'End date must be after start date',
      'any.required': 'End date is required'
    }),
  
  includeBookings: Joi.boolean().default(true),
  includeAvailability: Joi.boolean().default(true)
});

/**
 * Schema for trainer analytics
 */
const trainerAnalyticsSchema = Joi.object({
  startDate: Joi.date().iso().optional(),
  endDate: Joi.date().iso().min(Joi.ref('startDate')).optional(),
  includeClasses: Joi.boolean().default(true),
  includeAttendance: Joi.boolean().default(true),
  includeRevenue: Joi.boolean().default(true),
  groupBy: Joi.string().valid('day', 'week', 'month', 'quarter').default('month')
});

module.exports = {
  createTrainerSchema,
  loginSchema,
  changePasswordSchema,
  resetPasswordRequestSchema,
  resetPasswordSchema,
  updateTrainerSchema,
  adminUpdateTrainerSchema,
  searchTrainersSchema,
  trainerScheduleSchema,
  trainerAnalyticsSchema
};