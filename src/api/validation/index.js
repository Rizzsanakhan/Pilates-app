/**
 * API Validation Schemas Index - Pilates Studio Management App
 * 
 * Purpose: Central export point for all Joi validation schemas
 * Provides: Single import point for validation schemas across API routes
 * 
 * Generated: 2025-09-27
 */

// Import all schema modules
const clientSchemas = require('./clientSchemas');
const trainerSchemas = require('./trainerSchemas');
const classSchemas = require('./classSchemas');
const packageSchemas = require('./packageSchemas');
const dashboardSchemas = require('./dashboardSchemas');

/**
 * Client-related validation schemas
 */
const client = {
  create: clientSchemas.createClientSchema,
  update: clientSchemas.updateClientSchema,
  search: clientSchemas.searchClientsSchema,
  assignPackage: clientSchemas.assignPackageSchema,
  analytics: clientSchemas.clientAnalyticsSchema,
  bulkCreate: clientSchemas.bulkCreateClientsSchema,
  enrollmentEligibility: clientSchemas.enrollmentEligibilitySchema
};

/**
 * Trainer-related validation schemas
 */
const trainer = {
  create: trainerSchemas.createTrainerSchema,
  login: trainerSchemas.loginSchema,
  changePassword: trainerSchemas.changePasswordSchema,
  resetPasswordRequest: trainerSchemas.resetPasswordRequestSchema,
  resetPassword: trainerSchemas.resetPasswordSchema,
  update: trainerSchemas.updateTrainerSchema,
  adminUpdate: trainerSchemas.adminUpdateTrainerSchema,
  search: trainerSchemas.searchTrainersSchema,
  schedule: trainerSchemas.trainerScheduleSchema,
  analytics: trainerSchemas.trainerAnalyticsSchema
};

/**
 * Class-related validation schemas
 */
const class_ = {
  create: classSchemas.createClassSchema,
  createRecurring: classSchemas.createRecurringClassSchema,
  update: classSchemas.updateClassSchema,
  search: classSchemas.searchClassesSchema,
  enroll: classSchemas.enrollInClassSchema,
  bulkEnroll: classSchemas.bulkEnrollSchema,
  recordAttendance: classSchemas.recordAttendanceSchema,
  cancel: classSchemas.cancelClassSchema,
  waitlistAction: classSchemas.waitlistActionSchema,
  analytics: classSchemas.classAnalyticsSchema
};

/**
 * Package-related validation schemas
 */
const package = {
  create: packageSchemas.createPackageSchema,
  update: packageSchemas.updatePackageSchema,
  search: packageSchemas.searchPackagesSchema,
  assign: packageSchemas.assignPackageSchema,
  bulkAssign: packageSchemas.bulkAssignPackagesSchema,
  use: packageSchemas.usePackageSchema,
  modify: packageSchemas.modifyPackageAssignmentSchema,
  transfer: packageSchemas.transferPackageSchema,
  analytics: packageSchemas.packageAnalyticsSchema
};

/**
 * Dashboard-related validation schemas
 */
const dashboard = {
  overview: dashboardSchemas.dashboardOverviewSchema,
  revenue: dashboardSchemas.revenueAnalyticsSchema,
  clients: dashboardSchemas.clientAnalyticsSchema,
  classes: dashboardSchemas.classAnalyticsSchema,
  trainers: dashboardSchemas.trainerAnalyticsSchema,
  packages: dashboardSchemas.packageUsageAnalyticsSchema,
  attendance: dashboardSchemas.attendanceAnalyticsSchema,
  financial: dashboardSchemas.financialReportSchema,
  custom: dashboardSchemas.customReportSchema,
  realTime: dashboardSchemas.realTimeMetricsSchema,
  kpi: dashboardSchemas.kpiDashboardSchema
};

/**
 * Common validation schemas used across multiple endpoints
 */
const common = {
  // Pagination schema
  pagination: require('joi').object({
    page: require('joi').number().integer().min(1).default(1),
    limit: require('joi').number().integer().min(1).max(100).default(20),
    sortBy: require('joi').string().optional(),
    sortOrder: require('joi').string().valid('asc', 'desc').default('asc')
  }),
  
  // Date range schema
  dateRange: require('joi').object({
    startDate: require('joi').date().iso().optional(),
    endDate: require('joi').date().iso().min(require('joi').ref('startDate')).optional(),
    period: require('joi').string().valid(
      'today', 'yesterday', 'this_week', 'last_week',
      'this_month', 'last_month', 'this_quarter', 'last_quarter',
      'this_year', 'last_year', 'custom'
    ).optional()
  }),
  
  // ID parameter schema
  id: require('joi').string().required()
    .messages({
      'any.required': 'ID is required',
      'string.empty': 'ID cannot be empty'
    }),
  
  // Search query schema
  search: require('joi').object({
    q: require('joi').string().min(1).max(100).trim().optional(),
    fields: require('joi').array().items(require('joi').string()).optional()
  })
};

/**
 * Export all validation schemas organized by domain
 */
module.exports = {
  client,
  trainer,
  class: class_,
  package,
  dashboard,
  common
};

/**
 * Export individual schema modules for direct access if needed
 */
module.exports.schemas = {
  clientSchemas,
  trainerSchemas,
  classSchemas,
  packageSchemas,
  dashboardSchemas
};