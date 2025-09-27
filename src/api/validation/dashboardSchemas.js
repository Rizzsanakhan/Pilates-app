/**
 * Dashboard Validation Schemas - Pilates Studio Management App
 * 
 * Purpose: Joi validation schemas for dashboard and analytics API endpoints
 * Provides: Metrics validation, reporting parameters, date range validation
 * 
 * Generated: 2025-09-27
 */

const Joi = require('joi');

/**
 * Common date range schema for analytics
 */
const dateRangeSchema = {
  startDate: Joi.date().iso().optional()
    .messages({
      'date.format': 'Start date must be in ISO format (YYYY-MM-DD)'
    }),
  
  endDate: Joi.date().iso().min(Joi.ref('startDate')).optional()
    .messages({
      'date.format': 'End date must be in ISO format (YYYY-MM-DD)',
      'date.min': 'End date must be after start date'
    }),
  
  period: Joi.string().valid('today', 'yesterday', 'this_week', 'last_week', 'this_month', 'last_month', 'this_quarter', 'last_quarter', 'this_year', 'last_year', 'custom').optional(),
  
  timezone: Joi.string().optional().default('UTC')
};

/**
 * Schema for dashboard overview request
 */
const dashboardOverviewSchema = Joi.object({
  ...dateRangeSchema,
  
  includeRevenue: Joi.boolean().default(true),
  includeClasses: Joi.boolean().default(true),
  includeClients: Joi.boolean().default(true),
  includeAttendance: Joi.boolean().default(true),
  includePackages: Joi.boolean().default(true),
  includeTrainers: Joi.boolean().default(true),
  
  granularity: Joi.string().valid('daily', 'weekly', 'monthly').default('daily')
});

/**
 * Schema for revenue analytics
 */
const revenueAnalyticsSchema = Joi.object({
  ...dateRangeSchema,
  
  // Revenue breakdown options
  groupBy: Joi.string().valid('day', 'week', 'month', 'quarter', 'year', 'package_type', 'trainer', 'class_type').default('month'),
  
  includePackages: Joi.boolean().default(true),
  includeClasses: Joi.boolean().default(true),
  includeRefunds: Joi.boolean().default(true),
  includeDiscounts: Joi.boolean().default(true),
  
  // Filtering options
  trainerId: Joi.string().optional(),
  packageType: Joi.string().valid('class_pack', 'unlimited_monthly', 'unlimited_weekly', 'membership', 'trial').optional(),
  classType: Joi.string().valid('mat_pilates', 'reformer', 'cadillac', 'chair', 'barrel', 'mixed').optional(),
  paymentMethod: Joi.string().valid('cash', 'card', 'bank_transfer', 'online', 'other').optional(),
  
  // Revenue targets/comparisons
  includeTargets: Joi.boolean().default(false),
  includePreviousPeriod: Joi.boolean().default(true),
  
  // Format options
  currency: Joi.string().length(3).uppercase().default('USD'),
  includeProjections: Joi.boolean().default(false)
});

/**
 * Schema for client analytics
 */
const clientAnalyticsSchema = Joi.object({
  ...dateRangeSchema,
  
  // Client metrics
  includeRegistrations: Joi.boolean().default(true),
  includeRetention: Joi.boolean().default(true),
  includeEngagement: Joi.boolean().default(true),
  includeLifetimeValue: Joi.boolean().default(false),
  
  // Segmentation
  segmentBy: Joi.string().valid('fitness_level', 'registration_source', 'package_type', 'class_preference', 'age_group').optional(),
  
  // Cohort analysis
  cohortType: Joi.string().valid('registration_month', 'first_class_month').optional(),
  cohortPeriods: Joi.number().integer().min(1).max(24).default(12),
  
  // Filtering
  fitnessLevel: Joi.string().valid('beginner', 'intermediate', 'advanced').optional(),
  registrationSource: Joi.string().valid('website', 'referral', 'walk_in', 'social_media', 'other').optional(),
  isActive: Joi.boolean().optional(),
  
  // Grouping
  groupBy: Joi.string().valid('day', 'week', 'month', 'quarter').default('month')
});

/**
 * Schema for class analytics
 */
const classAnalyticsSchema = Joi.object({
  ...dateRangeSchema,
  
  // Class metrics
  includeAttendance: Joi.boolean().default(true),
  includeCapacityUtilization: Joi.boolean().default(true),
  includeWaitlistMetrics: Joi.boolean().default(true),
  includeCancellations: Joi.boolean().default(true),
  includeRevenue: Joi.boolean().default(true),
  
  // Filtering
  trainerId: Joi.string().optional(),
  classType: Joi.string().valid('mat_pilates', 'reformer', 'cadillac', 'chair', 'barrel', 'mixed').optional(),
  level: Joi.string().valid('beginner', 'intermediate', 'advanced', 'all_levels', 'mixed').optional(),
  dayOfWeek: Joi.number().integer().min(0).max(6).optional(),
  timeOfDay: Joi.string().valid('morning', 'afternoon', 'evening').optional(),
  
  // Performance metrics
  includePopularityScore: Joi.boolean().default(false),
  includeOptimalCapacity: Joi.boolean().default(false),
  
  // Grouping
  groupBy: Joi.string().valid('day', 'week', 'month', 'class_type', 'trainer', 'time_slot').default('month')
});

/**
 * Schema for trainer performance analytics
 */
const trainerAnalyticsSchema = Joi.object({
  ...dateRangeSchema,
  
  trainerId: Joi.string().optional(),
  
  // Performance metrics
  includeClassMetrics: Joi.boolean().default(true),
  includeAttendanceRates: Joi.boolean().default(true),
  includeClientSatisfaction: Joi.boolean().default(false),
  includeRevenue: Joi.boolean().default(true),
  includeUtilization: Joi.boolean().default(true),
  
  // Comparison options
  compareToAverage: Joi.boolean().default(false),
  includePeerComparison: Joi.boolean().default(false),
  
  // Filtering
  classType: Joi.string().valid('mat_pilates', 'reformer', 'cadillac', 'chair', 'barrel', 'mixed').optional(),
  level: Joi.string().valid('beginner', 'intermediate', 'advanced', 'all_levels', 'mixed').optional(),
  
  // Grouping
  groupBy: Joi.string().valid('day', 'week', 'month', 'quarter').default('month')
});

/**
 * Schema for package usage analytics
 */
const packageUsageAnalyticsSchema = Joi.object({
  ...dateRangeSchema,
  
  // Package metrics
  includeUtilization: Joi.boolean().default(true),
  includeExpiration: Joi.boolean().default(true),
  includeConversion: Joi.boolean().default(true),
  includeRevenue: Joi.boolean().default(true),
  
  // Filtering
  packageId: Joi.string().optional(),
  packageType: Joi.string().valid('class_pack', 'unlimited_monthly', 'unlimited_weekly', 'membership', 'trial').optional(),
  clientId: Joi.string().optional(),
  
  // Analysis type
  analysisType: Joi.string().valid('utilization', 'expiration', 'conversion', 'lifecycle').default('utilization'),
  
  // Grouping
  groupBy: Joi.string().valid('package_type', 'month', 'quarter', 'client_segment').default('package_type')
});

/**
 * Schema for attendance analytics
 */
const attendanceAnalyticsSchema = Joi.object({
  ...dateRangeSchema,
  
  // Attendance metrics
  includeRates: Joi.boolean().default(true),
  includeTrends: Joi.boolean().default(true),
  includeNoShows: Joi.boolean().default(true),
  includeLateArrivals: Joi.boolean().default(true),
  
  // Filtering
  clientId: Joi.string().optional(),
  trainerId: Joi.string().optional(),
  classType: Joi.string().valid('mat_pilates', 'reformer', 'cadillac', 'chair', 'barrel', 'mixed').optional(),
  level: Joi.string().valid('beginner', 'intermediate', 'advanced', 'all_levels', 'mixed').optional(),
  dayOfWeek: Joi.number().integer().min(0).max(6).optional(),
  
  // Analysis options
  includePatterns: Joi.boolean().default(false),
  includeSeasonality: Joi.boolean().default(false),
  
  // Grouping
  groupBy: Joi.string().valid('day', 'week', 'month', 'day_of_week', 'time_of_day', 'class_type').default('month')
});

/**
 * Schema for financial reports
 */
const financialReportSchema = Joi.object({
  ...dateRangeSchema,
  
  reportType: Joi.string().valid('income_statement', 'cash_flow', 'revenue_breakdown', 'package_performance', 'trainer_commissions').required()
    .messages({
      'any.required': 'Report type is required'
    }),
  
  // Report options
  includeComparisons: Joi.boolean().default(true),
  includeProjections: Joi.boolean().default(false),
  includeBreakdowns: Joi.boolean().default(true),
  
  // Filtering
  trainerId: Joi.string().optional(),
  packageType: Joi.string().valid('class_pack', 'unlimited_monthly', 'unlimited_weekly', 'membership', 'trial').optional(),
  
  // Format options
  format: Joi.string().valid('summary', 'detailed', 'export').default('summary'),
  currency: Joi.string().length(3).uppercase().default('USD'),
  
  // Grouping
  groupBy: Joi.string().valid('month', 'quarter', 'year').default('month')
});

/**
 * Schema for custom reports
 */
const customReportSchema = Joi.object({
  ...dateRangeSchema,
  
  reportName: Joi.string().min(3).max(100).trim().required()
    .messages({
      'string.min': 'Report name must be at least 3 characters',
      'string.max': 'Report name cannot exceed 100 characters',
      'any.required': 'Report name is required'
    }),
  
  metrics: Joi.array().items(
    Joi.string().valid(
      'revenue', 'class_count', 'client_count', 'attendance_rate',
      'package_sales', 'trainer_utilization', 'capacity_utilization',
      'cancellation_rate', 'no_show_rate', 'waitlist_conversion',
      'client_retention', 'average_class_price', 'lifetime_value'
    )
  ).min(1).max(10).required()
    .messages({
      'array.min': 'At least one metric is required',
      'array.max': 'Cannot include more than 10 metrics',
      'any.required': 'Metrics are required'
    }),
  
  dimensions: Joi.array().items(
    Joi.string().valid(
      'time', 'trainer', 'class_type', 'client_segment',
      'package_type', 'day_of_week', 'time_of_day'
    )
  ).max(5).optional()
    .messages({
      'array.max': 'Cannot include more than 5 dimensions'
    }),
  
  filters: Joi.object({
    trainerId: Joi.string().optional(),
    classType: Joi.string().valid('mat_pilates', 'reformer', 'cadillac', 'chair', 'barrel', 'mixed').optional(),
    packageType: Joi.string().valid('class_pack', 'unlimited_monthly', 'unlimited_weekly', 'membership', 'trial').optional(),
    clientSegment: Joi.string().valid('new', 'returning', 'at_risk', 'loyal').optional(),
    isActive: Joi.boolean().optional()
  }).optional(),
  
  groupBy: Joi.string().valid('day', 'week', 'month', 'quarter').default('month'),
  
  saveReport: Joi.boolean().default(false),
  
  description: Joi.string().max(500).trim().optional()
});

/**
 * Schema for real-time metrics
 */
const realTimeMetricsSchema = Joi.object({
  metrics: Joi.array().items(
    Joi.string().valid(
      'active_classes', 'todays_revenue', 'todays_attendance',
      'current_capacity', 'waitlist_size', 'online_bookings',
      'cancellations_today', 'new_registrations_today'
    )
  ).min(1).max(15).optional()
    .messages({
      'array.min': 'At least one metric is required',
      'array.max': 'Cannot request more than 15 metrics'
    }),
  
  refreshInterval: Joi.number().integer().min(30).max(3600).default(300), // seconds
  
  includeAlerts: Joi.boolean().default(false)
});

/**
 * Schema for KPI dashboard
 */
const kpiDashboardSchema = Joi.object({
  ...dateRangeSchema,
  
  kpis: Joi.array().items(
    Joi.string().valid(
      'monthly_revenue', 'client_retention_rate', 'class_utilization',
      'trainer_productivity', 'package_conversion_rate', 'average_class_size',
      'no_show_rate', 'client_lifetime_value', 'cost_per_acquisition'
    )
  ).optional(),
  
  includeTargets: Joi.boolean().default(true),
  includeTrends: Joi.boolean().default(true),
  includeComparisons: Joi.boolean().default(true),
  
  benchmarkPeriod: Joi.string().valid('previous_month', 'previous_quarter', 'previous_year', 'same_period_last_year').default('previous_month')
});

module.exports = {
  dashboardOverviewSchema,
  revenueAnalyticsSchema,
  clientAnalyticsSchema,
  classAnalyticsSchema,
  trainerAnalyticsSchema,
  packageUsageAnalyticsSchema,
  attendanceAnalyticsSchema,
  financialReportSchema,
  customReportSchema,
  realTimeMetricsSchema,
  kpiDashboardSchema
};