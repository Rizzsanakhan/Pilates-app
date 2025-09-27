/**
 * Client Routes - Pilates Studio Management App
 * 
 * Purpose: RESTful API endpoints for client management
 * Handles: CRUD operations, package assignments, enrollment management, analytics
 * 
 * Generated: 2025-09-27
 */

const express = require('express');
const { ClientService } = require('../../services/ClientService');
const { validateRequest } = require('../middleware/validation');
const { authenticate } = require('../middleware/auth');
const { createClientSchema, updateClientSchema, searchClientsSchema } = require('../validation/clientSchemas');

const router = express.Router();

/**
 * @route   POST /api/clients
 * @desc    Create a new client
 * @access  Private (Trainers only)
 */
router.post('/', 
  authenticate,
  validateRequest(createClientSchema),
  async (req, res) => {
    try {
      const result = await ClientService.createClient(req.body);
      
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
 * @route   GET /api/clients/:id
 * @desc    Get client by ID
 * @access  Private
 */
router.get('/:id', 
  authenticate,
  async (req, res) => {
    try {
      const result = await ClientService.getClientById(req.params.id);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        const statusCode = result.code === 'CLIENT_NOT_FOUND' ? 404 : 400;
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
 * @route   GET /api/clients
 * @desc    Search clients with filters and pagination
 * @access  Private
 */
router.get('/', 
  authenticate,
  validateRequest(searchClientsSchema, 'query'),
  async (req, res) => {
    try {
      const result = await ClientService.searchClients(req.query);
      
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
 * @route   PUT /api/clients/:id
 * @desc    Update client information
 * @access  Private
 */
router.put('/:id',
  authenticate,
  validateRequest(updateClientSchema),
  async (req, res) => {
    try {
      const result = await ClientService.updateClient(req.params.id, req.body);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data,
          message: result.message
        });
      } else {
        const statusCode = result.code === 'CLIENT_NOT_FOUND' ? 404 : 400;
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
 * @route   DELETE /api/clients/:id
 * @desc    Deactivate client (soft delete)
 * @access  Private (Admin only)
 */
router.delete('/:id',
  authenticate,
  async (req, res) => {
    try {
      const result = await ClientService.deactivateClient(req.params.id, req.body.reason);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data,
          message: result.message
        });
      } else {
        const statusCode = result.code === 'CLIENT_NOT_FOUND' ? 404 : 400;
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
 * @route   POST /api/clients/:id/packages
 * @desc    Assign package to client
 * @access  Private
 */
router.post('/:id/packages',
  authenticate,
  async (req, res) => {
    try {
      const result = await ClientService.assignPackage(req.params.id, req.body);
      
      if (result.success) {
        res.status(201).json({
          success: true,
          data: result.data,
          message: result.message
        });
      } else {
        const statusCode = result.code === 'CLIENT_NOT_FOUND' ? 404 : 400;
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
 * @route   GET /api/clients/:id/packages
 * @desc    Get client's package assignments
 * @access  Private
 */
router.get('/:id/packages',
  authenticate,
  async (req, res) => {
    try {
      const result = await ClientService.getClientPackages(req.params.id);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        const statusCode = result.code === 'CLIENT_NOT_FOUND' ? 404 : 400;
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
 * @route   GET /api/clients/:id/enrollment-eligibility/:classId
 * @desc    Check client's enrollment eligibility for a class
 * @access  Private
 */
router.get('/:id/enrollment-eligibility/:classId',
  authenticate,
  async (req, res) => {
    try {
      const result = await ClientService.checkEnrollmentEligibility(
        req.params.id, 
        req.params.classId
      );
      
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
 * @route   GET /api/clients/:id/analytics
 * @desc    Get client analytics and insights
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

      const result = await ClientService.getClientAnalytics(req.params.id, dateRange);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        const statusCode = result.code === 'CLIENT_NOT_FOUND' ? 404 : 400;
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
 * @route   POST /api/clients/bulk-create
 * @desc    Create multiple clients in bulk
 * @access  Private (Admin only)
 */
router.post('/bulk-create',
  authenticate,
  async (req, res) => {
    try {
      const result = await ClientService.bulkCreateClients(req.body);
      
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
 * @route   GET /api/clients/analytics/overview
 * @desc    Get overall client analytics
 * @access  Private
 */
router.get('/analytics/overview',
  authenticate,
  async (req, res) => {
    try {
      const dateRange = {
        startDate: req.query.startDate ? new Date(req.query.startDate) : undefined,
        endDate: req.query.endDate ? new Date(req.query.endDate) : undefined
      };

      const result = await ClientService.getClientAnalyticsOverview(dateRange);
      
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