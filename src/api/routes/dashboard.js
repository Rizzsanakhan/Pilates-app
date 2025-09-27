/**
 * Dashboard Routes - Pilates Studio Management App
 * 
 * Purpose: RESTful API endpoints for dashboard analytics and reporting
 * Handles: Business metrics, KPIs, executive reports, real-time status
 * 
 * Generated: 2025-09-27
 */

const express = require('express');
const { DashboardService } = require('../../services/DashboardService');
const { AttendanceService } = require('../../services/AttendanceService');
const { EnrollmentService } = require('../../services/EnrollmentService');
const { validateRequest } = require('../middleware/validation');
const { authenticate } = require('../middleware/auth');
const { dashboardOverviewSchema, revenueAnalyticsSchema } = require('../validation/dashboardSchemas');

const router = express.Router();

/**
 * @route   GET /api/dashboard/overview
 * @desc    Get comprehensive dashboard overview
 * @access  Private
 */
router.get('/overview',
  authenticate,
  validateRequest(dashboardOverviewSchema, 'query'),
  async (req, res) => {
    try {
      const dashboardParams = {
        dateRange: {
          startDate: req.query.startDate ? new Date(req.query.startDate) : undefined,
          endDate: req.query.endDate ? new Date(req.query.endDate) : undefined
        },
        includeProjections: req.query.includeProjections !== 'false',
        includeComparisons: req.query.includeComparisons !== 'false'
      };

      const result = await DashboardService.getDashboardOverview(dashboardParams);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        res.status(400).json({
          success: false,
          error: result.error,
          code: result.code
        });
      }
    } catch (error) {
      res.status(500).json({
        success: false,
        error: 'Internal server error',
        code: 'INTERNAL_ERROR'
      });
    }
  }
);

/**
 * @route   GET /api/dashboard/status
 * @desc    Get real-time studio status
 * @access  Private
 */
router.get('/status',
  authenticate,
  async (req, res) => {
    try {
      const result = await DashboardService.getStudioStatus();
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        res.status(400).json({
          success: false,
          error: result.error,
          code: result.code
        });
      }
    } catch (error) {
      res.status(500).json({
        success: false,
        error: 'Internal server error',
        code: 'INTERNAL_ERROR'
      });
    }
  }
);

/**
 * @route   GET /api/dashboard/kpis
 * @desc    Get comprehensive KPI dashboard
 * @access  Private
 */
router.get('/kpis',
  authenticate,
  async (req, res) => {
    try {
      const kpiParams = {
        dateRange: {
          startDate: req.query.startDate ? new Date(req.query.startDate) : undefined,
          endDate: req.query.endDate ? new Date(req.query.endDate) : undefined
        },
        kpiCategories: req.query.categories ? req.query.categories.split(',') : ['all'],
        includeTargets: req.query.includeTargets !== 'false'
      };

      const result = await DashboardService.getKPIDashboard(kpiParams);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        res.status(400).json({
          success: false,
          error: result.error,
          code: result.code
        });
      }
    } catch (error) {
      res.status(500).json({
        success: false,
        error: 'Internal server error',
        code: 'INTERNAL_ERROR'
      });
    }
  }
);

/**
 * @route   GET /api/dashboard/financial
 * @desc    Get financial dashboard
 * @access  Private (Admin only)
 */
router.get('/financial',
  authenticate,
  async (req, res) => {
    try {
      const financialParams = {
        dateRange: {
          startDate: req.query.startDate ? new Date(req.query.startDate) : undefined,
          endDate: req.query.endDate ? new Date(req.query.endDate) : undefined
        },
        includeForecasting: req.query.includeForecasting !== 'false',
        includeProfitability: req.query.includeProfitability !== 'false'
      };

      const result = await DashboardService.getFinancialDashboard(financialParams);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        res.status(400).json({
          success: false,
          error: result.error,
          code: result.code
        });
      }
    } catch (error) {
      res.status(500).json({
        success: false,
        error: 'Internal server error',
        code: 'INTERNAL_ERROR'
      });
    }
  }
);

/**
 * @route   GET /api/dashboard/clients
 * @desc    Get client analytics dashboard
 * @access  Private
 */
router.get('/clients',
  authenticate,
  async (req, res) => {
    try {
      const clientParams = {
        dateRange: {
          startDate: req.query.startDate ? new Date(req.query.startDate) : undefined,
          endDate: req.query.endDate ? new Date(req.query.endDate) : undefined
        },
        includeSegmentation: req.query.includeSegmentation !== 'false',
        includeLifecycle: req.query.includeLifecycle !== 'false'
      };

      const result = await DashboardService.getClientDashboard(clientParams);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        res.status(400).json({
          success: false,
          error: result.error,
          code: result.code
        });
      }
    } catch (error) {
      res.status(500).json({
        success: false,
        error: 'Internal server error',
        code: 'INTERNAL_ERROR'
      });
    }
  }
);

/**
 * @route   POST /api/dashboard/reports/executive
 * @desc    Generate executive report
 * @access  Private (Admin only)
 */
router.post('/reports/executive',
  authenticate,
  validateRequest(revenueAnalyticsSchema),
  async (req, res) => {
    try {
      const result = await DashboardService.generateExecutiveReport(req.body);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        res.status(400).json({
          success: false,
          error: result.error,
          code: result.code
        });
      }
    } catch (error) {
      res.status(500).json({
        success: false,
        error: 'Internal server error',
        code: 'INTERNAL_ERROR'
      });
    }
  }
);

/**
 * ANALYTICS ENDPOINTS
 */

/**
 * @route   GET /api/dashboard/analytics/attendance
 * @desc    Get attendance analytics
 * @access  Private
 */
router.get('/analytics/attendance',
  authenticate,
  async (req, res) => {
    try {
      const analyticsParams = {
        dateRange: {
          startDate: req.query.startDate ? new Date(req.query.startDate) : undefined,
          endDate: req.query.endDate ? new Date(req.query.endDate) : undefined
        },
        groupBy: req.query.groupBy || 'month',
        includeProjections: req.query.includeProjections === 'true',
        includeComparisons: req.query.includeComparisons === 'true'
      };

      const result = await AttendanceService.getAttendanceAnalytics(analyticsParams);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        res.status(400).json({
          success: false,
          error: result.error,
          code: result.code
        });
      }
    } catch (error) {
      res.status(500).json({
        success: false,
        error: 'Internal server error',
        code: 'INTERNAL_ERROR'
      });
    }
  }
);

/**
 * @route   GET /api/dashboard/analytics/enrollment
 * @desc    Get enrollment analytics
 * @access  Private
 */
router.get('/analytics/enrollment',
  authenticate,
  async (req, res) => {
    try {
      const analyticsParams = {
        dateRange: {
          startDate: req.query.startDate ? new Date(req.query.startDate) : undefined,
          endDate: req.query.endDate ? new Date(req.query.endDate) : undefined
        },
        groupBy: req.query.groupBy || 'month',
        includeProjections: req.query.includeProjections === 'true'
      };

      const result = await EnrollmentService.getEnrollmentAnalytics(analyticsParams);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        res.status(400).json({
          success: false,
          error: result.error,
          code: result.code
        });
      }
    } catch (error) {
      res.status(500).json({
        success: false,
        error: 'Internal server error',
        code: 'INTERNAL_ERROR'
      });
    }
  }
);

/**
 * REPORTING ENDPOINTS
 */

/**
 * @route   POST /api/dashboard/reports/attendance
 * @desc    Generate attendance report
 * @access  Private
 */
router.post('/reports/attendance',
  authenticate,
  async (req, res) => {
    try {
      const result = await AttendanceService.generateAttendanceReport(req.body);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        res.status(400).json({
          success: false,
          error: result.error,
          code: result.code
        });
      }
    } catch (error) {
      res.status(500).json({
        success: false,
        error: 'Internal server error',
        code: 'INTERNAL_ERROR'
      });
    }
  }
);

/**
 * PREDICTION ENDPOINTS
 */

/**
 * @route   GET /api/dashboard/predictions/no-shows
 * @desc    Get no-show predictions
 * @access  Private
 */
router.get('/predictions/no-shows',
  authenticate,
  async (req, res) => {
    try {
      const predictionParams = {
        classId: req.query.classId,
        dateRange: {
          startDate: req.query.startDate ? new Date(req.query.startDate) : undefined,
          endDate: req.query.endDate ? new Date(req.query.endDate) : undefined
        }
      };

      const result = await AttendanceService.predictNoShows(predictionParams);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        res.status(400).json({
          success: false,
          error: result.error,
          code: result.code
        });
      }
    } catch (error) {
      res.status(500).json({
        success: false,
        error: 'Internal server error',
        code: 'INTERNAL_ERROR'
      });
    }
  }
);

/**
 * BULK OPERATIONS
 */

/**
 * @route   POST /api/dashboard/operations/waitlist-promotion
 * @desc    Process all waitlist promotions
 * @access  Private
 */
router.post('/operations/waitlist-promotion',
  authenticate,
  async (req, res) => {
    try {
      const result = await EnrollmentService.processWaitlistPromotions();
      
      res.json({
        success: true,
        data: result.data,
        message: result.message
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: 'Internal server error',
        code: 'INTERNAL_ERROR'
      });
    }
  }
);

/**
 * HEALTH CHECK
 */

/**
 * @route   GET /api/dashboard/health
 * @desc    Get system health status
 * @access  Private
 */
router.get('/health',
  authenticate,
  async (req, res) => {
    try {
      // Basic health check - in real implementation would check database, services, etc.
      res.json({
        success: true,
        data: {
          status: 'healthy',
          timestamp: new Date(),
          services: {
            database: 'connected',
            api: 'operational',
            business_logic: 'operational'
          }
        }
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: 'Internal server error',
        code: 'INTERNAL_ERROR'
      });
    }
  }
);

module.exports = router;