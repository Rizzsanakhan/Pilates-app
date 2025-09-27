/**
 * Authentication Routes - Pilates Studio Management App
 * 
 * Purpose: Centralized authentication endpoints
 * Handles: Login, logout, profile, session management
 * 
 * Generated: 2025-09-27
 */

const express = require('express');
const { TrainerService } = require('../../services/TrainerService');
const { validateRequest } = require('../middleware/validation');
const { authenticate } = require('../middleware/auth');
const { loginSchema } = require('../validation/trainerSchemas');

const router = express.Router();

/**
 * @route   POST /api/auth/login (alias to trainers auth login for contract compatibility)
 * @desc    Authenticate trainer and establish session
 * @access  Public
 */
router.post('/login', validateRequest(loginSchema), async (req, res) => {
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
      return res.json({
        success: true,
        data: result.data,
        message: result.message
      });
    } else {
      return res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_CREDENTIALS',
          message: result.error || 'Invalid email or password'
        }
      });
    }
  } catch (error) {
    if (error.message && error.message.startsWith('Validation error')) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: error.message
        }
      });
    }
    return res.status(401).json({
      success: false,
      error: {
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password'
      }
    });
  }
});

/**
 * @route   POST /api/auth/logout
 * @desc    Logout user and destroy session
 * @access  Public
 */
router.post('/logout', (req, res) => {
  if (req.session) {
    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({
          success: false,
          error: 'Could not log out',
          code: 'LOGOUT_FAILED'
        });
      }
      
      // Clear the session cookie
      res.clearCookie('connect.sid');
      
      return res.json({
        success: true,
        message: 'Logged out successfully'
      });
    });
  } else {
    return res.json({
      success: true,
      message: 'No active session'
    });
  }
});

/**
 * @route   GET /api/auth/profile
 * @desc    Get current user profile
 * @access  Private
 */
router.get('/profile', authenticate, async (req, res) => {
  try {
    // req.user is set by authenticate middleware
    res.json({
      success: true,
      data: {
        trainer: req.user
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve profile',
      code: 'PROFILE_ERROR'
    });
  }
});

module.exports = router;