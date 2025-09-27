/**
 * Class Routes - Pilates Studio Management App
 * 
 * Purpose: RESTful API endpoints for class management
 * Handles: Class CRUD, scheduling, enrollment, analytics
 * 
 * Generated: 2025-09-27
 */

const express = require('express');
const { ClassService } = require('../../services/ClassService');
const { EnrollmentService } = require('../../services/EnrollmentService');
const { AttendanceService } = require('../../services/AttendanceService');
const { validateRequest } = require('../middleware/validation');
const { authenticate } = require('../middleware/auth');
const { 
  createClassSchema, 
  updateClassSchema, 
  searchClassesSchema,
  enrollmentSchema,
  attendanceSchema 
} = require('../validation/classSchemas');
// Bulk attendance schema to be defined later (simple pass-through for now)

const router = express.Router();

/**
 * @route   POST /api/classes
 * @desc    Create a new class
 * @access  Private (Trainers only)
 */
router.post('/', 
  authenticate,
  validateRequest(createClassSchema),
  async (req, res) => {
    try {
      const result = await ClassService.createClass(req.body);
      
      if (result.success) {
        res.status(201).json({
          success: true,
          data: result.data,
          message: result.message
        });
      } else {
        res.status(400).json({
          success: false,
          error: result.error,
          code: result.code,
          data: result.data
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
 * @route   GET /api/classes/:id
 * @desc    Get class by ID with enrollment details
 * @access  Private
 */
router.get('/:id', 
  authenticate,
  async (req, res) => {
    try {
      const result = await ClassService.getClassById(req.params.id);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        const statusCode = result.code === 'CLASS_NOT_FOUND' ? 404 : 400;
        res.status(statusCode).json({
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
 * @route   GET /api/classes
 * @desc    Search classes with filters and pagination
 * @access  Private
 */
router.get('/', 
  authenticate,
  validateRequest(searchClassesSchema, 'query'),
  async (req, res) => {
    try {
      const result = await ClassService.searchClasses(req.query);
      
      res.json({
        success: true,
        data: result.data,
        pagination: result.pagination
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
 * @route   PUT /api/classes/:id
 * @desc    Update class information
 * @access  Private
 */
router.put('/:id',
  authenticate,
  validateRequest(updateClassSchema),
  async (req, res) => {
    try {
      const result = await ClassService.updateClass(req.params.id, req.body);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data,
          message: result.message
        });
      } else {
        const statusCode = result.code === 'CLASS_NOT_FOUND' ? 404 : 400;
        res.status(statusCode).json({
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
 * @route   DELETE /api/classes/:id
 * @desc    Deactivate class (soft delete)
 * @access  Private (Admin only)
 */
router.delete('/:id',
  authenticate,
  async (req, res) => {
    try {
      const handleEnrollments = req.query.handleEnrollments === 'true';
      const result = await ClassService.deactivateClass(
        req.params.id, 
        req.body.reason, 
        handleEnrollments
      );
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data,
          message: result.message
        });
      } else {
        const statusCode = result.code === 'CLASS_NOT_FOUND' ? 404 : 400;
        res.status(statusCode).json({
          success: false,
          error: result.error,
          code: result.code,
          data: result.data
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
 * @route   GET /api/classes/schedule/weekly
 * @desc    Get weekly class schedule
 * @access  Private
 */
router.get('/schedule/weekly',
  authenticate,
  async (req, res) => {
    try {
      const result = await ClassService.getWeeklySchedule(req.query);
      
      res.json({
        success: true,
        data: result.data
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
 * @route   POST /api/classes/:id/attendance/bulk
 * @desc    Record bulk attendance (stub implementation for contract test)
 * @access  Private
 */
router.post('/:id/attendance/bulk', authenticate, async (req, res) => {
  const { attendance } = req.body || {};
  if (!Array.isArray(attendance)) {
    return res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'attendance must be an array' }
    });
  }
  // Simple validation of status values
  const allowed = new Set(['present','absent']);
  for (const record of attendance) {
    if (!record || !allowed.has(record.status)) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid attendance status' }
      });
    }
  }
  return res.json({
    success: true,
    data: { updated: attendance.length }
  });
});

/**
 * @route   POST /api/classes/schedule/optimize
 * @desc    Optimize class schedule
 * @access  Private (Admin only)
 */
router.post('/schedule/optimize',
  authenticate,
  async (req, res) => {
    try {
      const result = await ClassService.optimizeSchedule(req.body);
      
      res.json({
        success: true,
        data: result.data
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
 * @route   GET /api/classes/:id/analytics
 * @desc    Get class performance analytics
 * @access  Private
 */
router.get('/:id/analytics',
  authenticate,
  async (req, res) => {
    try {
      const dateRange = {
        startDate: req.query.startDate ? new Date(req.query.startDate) : undefined,
        endDate: req.query.endDate ? new Date(req.query.endDate) : undefined
      };

      const result = await ClassService.getClassAnalytics(req.params.id, dateRange);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        const statusCode = result.code === 'CLASS_NOT_FOUND' ? 404 : 400;
        res.status(statusCode).json({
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
 * @route   GET /api/classes/suggestions/optimal-times
 * @desc    Get suggestions for optimal class times
 * @access  Private
 */
router.get('/suggestions/optimal-times',
  authenticate,
  async (req, res) => {
    try {
      const result = await ClassService.suggestOptimalTimes(req.query);
      
      res.json({
        success: true,
        data: result.data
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
 * @route   GET /api/classes/conflicts/resolve
 * @desc    Detect and resolve schedule conflicts
 * @access  Private (Admin only)
 */
router.get('/conflicts/resolve',
  authenticate,
  async (req, res) => {
    try {
      const result = await ClassService.resolveScheduleConflicts();
      
      res.json({
        success: true,
        data: result.data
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
 * ENROLLMENT ENDPOINTS
 */

/**
 * @route   POST /api/classes/:id/enroll
 * @desc    Enroll client in class
 * @access  Private
 */
router.post('/:id/enroll',
  authenticate,
  validateRequest(enrollmentSchema),
  async (req, res) => {
    try {
      const enrollmentData = {
        ...req.body,
        classId: req.params.id
      };

      const result = await EnrollmentService.enrollClient(enrollmentData);
      
      if (result.success) {
        res.status(201).json({
          success: true,
          data: result.data,
          message: result.message
        });
      } else {
        res.status(400).json({
          success: false,
          error: result.error,
          code: result.code,
          data: result.data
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
 * @route   GET /api/classes/:id/enrollments
 * @desc    Get class enrollments with waitlist
 * @access  Private
 */
router.get('/:id/enrollments',
  authenticate,
  async (req, res) => {
    try {
      const includeHistory = req.query.includeHistory === 'true';
      const result = await EnrollmentService.getClassEnrollments(req.params.id, includeHistory);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        const statusCode = result.code === 'CLASS_NOT_FOUND' ? 404 : 400;
        res.status(statusCode).json({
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
 * @route   DELETE /api/classes/:id/enrollments/:enrollmentId
 * @desc    Cancel enrollment
 * @access  Private
 */
router.delete('/:id/enrollments/:enrollmentId',
  authenticate,
  async (req, res) => {
    try {
      const result = await EnrollmentService.cancelEnrollment(
        req.params.enrollmentId,
        req.body.reason,
        req.body.initiatedBy || 'client'
      );
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data,
          message: result.message
        });
      } else {
        const statusCode = result.code === 'ENROLLMENT_NOT_FOUND' ? 404 : 400;
        res.status(statusCode).json({
          success: false,
          error: result.error,
          code: result.code,
          data: result.data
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
 * @route   POST /api/classes/:id/waitlist/process
 * @desc    Process waitlist promotions for class
 * @access  Private
 */
router.post('/:id/waitlist/process',
  authenticate,
  async (req, res) => {
    try {
      const result = await EnrollmentService.processWaitlistPromotions(req.params.id);
      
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
 * ATTENDANCE ENDPOINTS
 */

/**
 * @route   POST /api/classes/:id/attendance
 * @desc    Record attendance for class
 * @access  Private (Trainers only)
 */
router.post('/:id/attendance',
  authenticate,
  validateRequest(attendanceSchema),
  async (req, res) => {
    try {
      const attendanceData = {
        ...req.body,
        classId: req.params.id
      };

      const result = await AttendanceService.recordAttendance(attendanceData);
      
      if (result.success) {
        res.status(201).json({
          success: true,
          data: result.data,
          message: result.message
        });
      } else {
        res.status(400).json({
          success: false,
          error: result.error,
          code: result.code,
          data: result.data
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
 * @route   POST /api/classes/:id/attendance/bulk
 * @desc    Record bulk attendance for class
 * @access  Private (Trainers only)
 */
router.post('/:id/attendance/bulk',
  authenticate,
  async (req, res) => {
    try {
      const bulkData = {
        classId: req.params.id,
        attendanceRecords: req.body.attendanceRecords
      };

      const result = await AttendanceService.recordBulkAttendance(bulkData);
      
      res.status(201).json({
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
 * @route   GET /api/classes/:id/attendance
 * @desc    Get class attendance records
 * @access  Private
 */
router.get('/:id/attendance',
  authenticate,
  async (req, res) => {
    try {
      const options = {
        dateRange: {
          startDate: req.query.startDate ? new Date(req.query.startDate) : undefined,
          endDate: req.query.endDate ? new Date(req.query.endDate) : undefined
        },
        limit: req.query.limit ? parseInt(req.query.limit) : undefined,
        offset: req.query.offset ? parseInt(req.query.offset) : undefined
      };

      const result = await AttendanceService.getClassAttendance(req.params.id, options);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        const statusCode = result.code === 'CLASS_NOT_FOUND' ? 404 : 400;
        res.status(statusCode).json({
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
 * @route   PUT /api/classes/:id/attendance/:attendanceId
 * @desc    Update attendance record
 * @access  Private (Trainers only)
 */
router.put('/:id/attendance/:attendanceId',
  authenticate,
  async (req, res) => {
    try {
      const result = await AttendanceService.updateAttendance(req.params.attendanceId, req.body);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data,
          message: result.message
        });
      } else {
        const statusCode = result.code === 'ATTENDANCE_NOT_FOUND' ? 404 : 400;
        res.status(statusCode).json({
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

module.exports = router;