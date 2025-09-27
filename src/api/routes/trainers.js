/**
 * Trainer Routes - Pilates Studio Management App
 * 
 * Purpose: RESTful API endpoints for trainer management
 * Handles: Authentication, profile management, class assignments, analytics
 * 
 * Generated: 2025-09-27
 */

const express = require('express');
const { TrainerService } = require('../../services/TrainerService');
const { validateRequest } = require('../middleware/validation');
const { authenticate } = require('../middleware/auth');
const { createTrainerSchema, updateTrainerSchema, searchTrainersSchema } = require('../validation/trainerSchemas');

const router = express.Router();

/**
 * @route   POST /api/trainers/auth/login
 * @desc    Trainer authentication login
 * @access  Public
 */
router.post('/auth/login', 
  validateRequest(require('../validation/trainerSchemas').loginSchema),
  async (req, res) => {
    try {
      const result = await TrainerService.authenticateTrainer(req.body);
      
      if (result.success) {
        if (req.session) {
          req.session.trainer = {
            id: result.data.trainer.id,
            email: result.data.trainer.email,
            name: result.data.trainer.name,
            role: result.data.trainer.role || 'trainer'
          };
        }
        res.json({
          success: true,
          data: result.data,
          message: result.message
        });
      } else {
        res.status(401).json({
          success: false,
          error: { code: 'INVALID_CREDENTIALS', message: result.error || 'Invalid email or password' }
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
 * @route   POST /api/trainers/auth/refresh
 * @desc    Refresh authentication token
 * @access  Private
 */
router.post('/auth/refresh',
  authenticate,
  async (req, res) => {
    try {
      const result = await TrainerService.refreshToken(req.user.id, req.body.refreshToken);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        res.status(401).json({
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
 * @route   POST /api/trainers
 * @desc    Create a new trainer
 * @access  Private (Admin only)
 */
router.post('/', 
  authenticate,
  validateRequest(createTrainerSchema),
  async (req, res) => {
    try {
      const result = await TrainerService.createTrainer(req.body);
      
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
 * @route   GET /api/trainers/:id
 * @desc    Get trainer by ID
 * @access  Private
 */
router.get('/:id', 
  authenticate,
  async (req, res) => {
    try {
      const result = await TrainerService.getTrainerById(req.params.id);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        const statusCode = result.code === 'TRAINER_NOT_FOUND' ? 404 : 400;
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
 * @route   GET /api/trainers
 * @desc    Search trainers with filters and pagination
 * @access  Private
 */
router.get('/', 
  authenticate,
  validateRequest(searchTrainersSchema, 'query'),
  async (req, res) => {
    try {
      const result = await TrainerService.searchTrainers(req.query);
      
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
 * @route   PUT /api/trainers/:id
 * @desc    Update trainer information
 * @access  Private
 */
router.put('/:id',
  authenticate,
  validateRequest(updateTrainerSchema),
  async (req, res) => {
    try {
      const result = await TrainerService.updateTrainer(req.params.id, req.body);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data,
          message: result.message
        });
      } else {
        const statusCode = result.code === 'TRAINER_NOT_FOUND' ? 404 : 400;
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
 * @route   DELETE /api/trainers/:id
 * @desc    Deactivate trainer (soft delete)
 * @access  Private (Admin only)
 */
router.delete('/:id',
  authenticate,
  async (req, res) => {
    try {
      const result = await TrainerService.deactivateTrainer(req.params.id, req.body.reason);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data,
          message: result.message
        });
      } else {
        const statusCode = result.code === 'TRAINER_NOT_FOUND' ? 404 : 400;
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
 * @route   GET /api/trainers/:id/schedule
 * @desc    Get trainer's schedule
 * @access  Private
 */
router.get('/:id/schedule',
  authenticate,
  async (req, res) => {
    try {
      const result = await TrainerService.getTrainerSchedule(req.params.id, req.query);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        const statusCode = result.code === 'TRAINER_NOT_FOUND' ? 404 : 400;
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
 * @route   POST /api/trainers/:id/schedule/optimize
 * @desc    Optimize trainer's schedule
 * @access  Private
 */
router.post('/:id/schedule/optimize',
  authenticate,
  async (req, res) => {
    try {
      const result = await TrainerService.optimizeTrainerSchedule(req.params.id, req.body);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data,
          message: result.message
        });
      } else {
        const statusCode = result.code === 'TRAINER_NOT_FOUND' ? 404 : 400;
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
 * @route   GET /api/trainers/:id/performance
 * @desc    Get trainer performance analytics
 * @access  Private
 */
router.get('/:id/performance',
  authenticate,
  async (req, res) => {
    try {
      const dateRange = {
        startDate: req.query.startDate ? new Date(req.query.startDate) : undefined,
        endDate: req.query.endDate ? new Date(req.query.endDate) : undefined
      };

      const result = await TrainerService.getTrainerPerformance(req.params.id, dateRange);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        const statusCode = result.code === 'TRAINER_NOT_FOUND' ? 404 : 400;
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
 * @route   PUT /api/trainers/:id/role
 * @desc    Update trainer role and permissions
 * @access  Private (Admin only)
 */
router.put('/:id/role',
  authenticate,
  async (req, res) => {
    try {
      const result = await TrainerService.updateTrainerRole(req.params.id, req.body);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data,
          message: result.message
        });
      } else {
        const statusCode = result.code === 'TRAINER_NOT_FOUND' ? 404 : 400;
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
 * @route   GET /api/trainers/:id/workload
 * @desc    Get trainer workload analysis
 * @access  Private
 */
router.get('/:id/workload',
  authenticate,
  async (req, res) => {
    try {
      const result = await TrainerService.getTrainerWorkload(req.params.id);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        const statusCode = result.code === 'TRAINER_NOT_FOUND' ? 404 : 400;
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
 * @route   GET /api/trainers/analytics/overview
 * @desc    Get overall trainer analytics
 * @access  Private (Admin only)
 */
router.get('/analytics/overview',
  authenticate,
  async (req, res) => {
    try {
      const dateRange = {
        startDate: req.query.startDate ? new Date(req.query.startDate) : undefined,
        endDate: req.query.endDate ? new Date(req.query.endDate) : undefined
      };

      const result = await TrainerService.getTrainerAnalyticsOverview(dateRange);
      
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

module.exports = router;