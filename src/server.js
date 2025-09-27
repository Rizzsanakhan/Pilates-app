/**
 * Main Server Application - Pilates Studio Management App
 * 
 * Purpose: Express.js server with comprehensive middleware, routing, and configuration
 * Provides: RESTful API endpoints, authentication, validation, error handling
 * 
 * Generated: 2025-09-27
 */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const session = require('express-session');
const path = require('path');
require('dotenv').config();

// Import middleware
const { authMiddleware, optionalAuth } = require('./api/middleware/auth');
const { validateRequest } = require('./api/middleware/validation');
const { errorHandler, asyncHandler } = require('./api/middleware/errorHandler');
const { requestLogger, auditLogger } = require('./api/middleware/logging');

// Import routes
const authRoutes = require('./api/routes/auth');
const clientRoutes = require('./api/routes/clients');
const trainerRoutes = require('./api/routes/trainers');
const classRoutes = require('./api/routes/classes');
const dashboardRoutes = require('./api/routes/dashboard');
const packageRoutes = require('./api/routes/packages');

// Import database connection
const db = require('./database/connection');
const bcrypt = require('bcryptjs');

// Create Express application
const app = express();

// Unified bootstrap (migrations + seed)
const { init: bootstrapInit } = require('./database/bootstrap');
app.ready = bootstrapInit({ seed: true });

// Environment configuration
const NODE_ENV = process.env.NODE_ENV || 'development';
const PORT = process.env.PORT || 3000;
const API_VERSION = process.env.API_VERSION || 'v1';

// Trust proxy for accurate IP addresses
app.set('trust proxy', 1);

/**
 * Session middleware (simple in-memory store for initial TDD phase)
 * NOTE: For production replace with persistent store (e.g., connect-sqlite3 / Redis)
 */
app.use(session({
  name: 'connect.sid',
  secret: process.env.SESSION_SECRET || 'pilates-session-secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: false, // flipped to true when behind HTTPS / proxy with trust proxy
    maxAge: 60 * 60 * 1000 // 1 hour
  }
}));

/**
 * Security middleware
 */
// Helmet for security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"]
    }
  },
  crossOriginEmbedderPolicy: false
}));

// CORS configuration
const corsOptions = {
  origin: function (origin, callback) {
    // Allow requests with no origin (mobile apps, Postman, etc.)
    if (!origin) return callback(null, true);
    
    const allowedOrigins = [
      'http://localhost:3000',
      'http://localhost:3001',
      'http://localhost:5173', // Vite dev server
      'http://127.0.0.1:5173',
      ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : [])
    ];
    
    if (allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      console.warn(`CORS blocked origin: ${origin}`);
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-API-Key'],
  exposedHeaders: ['X-Total-Count', 'X-Page-Count']
};

app.use(cors(corsOptions));

/**
 * Rate limiting
 */
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // Limit each IP to 1000 requests per windowMs
  message: {
    error: 'Too many requests from this IP, please try again later.',
    code: 'RATE_LIMIT_EXCEEDED'
  },
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    // Skip rate limiting for health checks
    return req.path === '/health' || req.path === '/api/health';
  }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // Limit each IP to 20 authentication attempts per windowMs
  message: {
    error: 'Too many authentication attempts from this IP, please try again later.',
    code: 'AUTH_RATE_LIMIT_EXCEEDED'
  },
  standardHeaders: true,
  legacyHeaders: false
});

app.use('/api', generalLimiter);
app.use('/api/*/auth', authLimiter);

/**
 * Request parsing middleware
 */
app.use(compression()); // Compress responses
app.use(express.json({ 
  limit: '10mb',
  type: ['application/json', 'text/plain']
}));
app.use(express.urlencoded({ 
  extended: true, 
  limit: '10mb' 
}));

/**
 * Logging middleware
 */
app.use(requestLogger);

/**
 * Health check endpoints
 */
app.get('/health', asyncHandler(async (req, res) => {
  try {
    // Check database connection
    const dbCheck = await db.raw('SELECT 1 as health');
    
    const healthStatus = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      version: process.env.npm_package_version || '1.0.0',
      environment: NODE_ENV,
      uptime: process.uptime(),
      database: dbCheck ? 'connected' : 'disconnected',
      memory: {
        used: Math.round(process.memoryUsage().heapUsed / 1024 / 1024) + ' MB',
        total: Math.round(process.memoryUsage().heapTotal / 1024 / 1024) + ' MB'
      }
    };
    
    res.status(200).json(healthStatus);
  } catch (error) {
    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: error.message,
      database: 'disconnected'
    });
  }
}));

app.get('/api/health', asyncHandler(async (req, res) => {
  try {
    // More detailed health check for API
    const dbCheck = await db.raw('SELECT 1 as health');
    const tableChecks = await Promise.all([
      db.schema.hasTable('clients'),
      db.schema.hasTable('trainers'),
      db.schema.hasTable('classes'),
      db.schema.hasTable('packages')
    ]);
    
    const healthStatus = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      api: {
        version: API_VERSION,
        environment: NODE_ENV,
        uptime: process.uptime()
      },
      database: {
        connected: !!dbCheck,
        tables: {
          clients: tableChecks[0],
          trainers: tableChecks[1],
          classes: tableChecks[2],
          packages: tableChecks[3]
        }
      },
      system: {
        memory: process.memoryUsage(),
        cpu: process.cpuUsage(),
        platform: process.platform,
        nodeVersion: process.version
      }
    };
    
    res.status(200).json(healthStatus);
  } catch (error) {
    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: error.message
    });
  }
}));

/**
 * API Documentation endpoint
 */
app.get('/api', (req, res) => {
  res.json({
    name: 'Pilates Studio Management API',
    version: API_VERSION,
    description: 'RESTful API for managing pilates studio operations including clients, trainers, classes, packages, and analytics',
    endpoints: {
      clients: '/api/v1/clients',
      trainers: '/api/v1/trainers',
      classes: '/api/v1/classes',
      dashboard: '/api/v1/dashboard',
      health: '/api/health'
    },
    documentation: '/api/docs',
    support: 'support@pilatesstudio.com'
  });
});

/**
 * Mount API routes
 */
const apiRouter = express.Router();

// Apply authentication middleware to protected routes
apiRouter.use('/auth', authRoutes);
apiRouter.use('/clients', clientRoutes);
apiRouter.use('/trainers', trainerRoutes);
apiRouter.use('/classes', classRoutes);
apiRouter.use('/dashboard', dashboardRoutes);
apiRouter.use('/packages', packageRoutes);

// Mount API router with version prefix
app.use(`/api/${API_VERSION}`, apiRouter);

/**
 * Static file serving for uploads (if needed)
 */
if (process.env.SERVE_STATIC === 'true') {
  const uploadsPath = path.join(__dirname, 'uploads');
  app.use('/uploads', express.static(uploadsPath, {
    maxAge: '1d',
    etag: true,
    lastModified: true
  }));
}

/**
 * 404 handler for unmatched routes
 */
app.use('*', (req, res) => {
  res.status(404).json({
    error: 'Route not found',
    message: `The requested route ${req.method} ${req.originalUrl} was not found on this server`,
    availableEndpoints: [
      `GET /api/${API_VERSION}`,
      `GET /health`,
      `GET /api/health`,
      `POST /api/${API_VERSION}/trainers/auth/login`,
      `GET /api/${API_VERSION}/clients`,
      `GET /api/${API_VERSION}/classes`,
      `GET /api/${API_VERSION}/dashboard/overview`
    ]
  });
});

/**
 * Global error handling middleware (must be last)
 */
app.use(errorHandler);

/**
 * Graceful shutdown handler
 */
const gracefulShutdown = async (signal) => {
  console.log(`Received ${signal}. Starting graceful shutdown...`);
  
  // Close server
  if (server) {
    server.close((err) => {
      if (err) {
        console.error('Error during server shutdown:', err);
        process.exit(1);
      }
      console.log('HTTP server closed');
    });
  }
  
  // Close database connections
  try {
    await db.destroy();
    console.log('Database connections closed');
  } catch (error) {
    console.error('Error closing database connections:', error);
  }
  
  console.log('Graceful shutdown completed');
  process.exit(0);
};

// Handle shutdown signals
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

/**
 * Start server
 */
let server;

const startServer = async () => {
  try {
    // Test database connection
    await db.raw('SELECT 1');
    console.log('✅ Database connection established');
    
    // Start HTTP server
    server = app.listen(PORT, () => {
      console.log(`🚀 Pilates Studio API Server running on port ${PORT}`);
      console.log(`📚 API Documentation: http://localhost:${PORT}/api`);
      console.log(`🏥 Health Check: http://localhost:${PORT}/health`);
      console.log(`🌍 Environment: ${NODE_ENV}`);
      console.log(`📡 API Version: ${API_VERSION}`);
      
      if (NODE_ENV === 'development') {
        console.log('\n📋 Available Endpoints:');
        console.log(`   GET  /api/${API_VERSION} - API documentation`);
        console.log(`   POST /api/${API_VERSION}/trainers/auth/login - Trainer login`);
        console.log(`   GET  /api/${API_VERSION}/clients - List clients`);
        console.log(`   GET  /api/${API_VERSION}/classes - List classes`);
        console.log(`   GET  /api/${API_VERSION}/dashboard/overview - Dashboard metrics`);
        console.log(`   GET  /health - Health check`);
      }
    });
    
    // Handle server errors
    server.on('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        console.error(`❌ Port ${PORT} is already in use`);
      } else {
        console.error('❌ Server error:', error);
      }
      process.exit(1);
    });
    
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
};

// Start the server only when run directly, otherwise export app for tests
if (require.main === module) {
  startServer();
} else {
  module.exports = app;
}