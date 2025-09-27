require('dotenv').config();

// Server configuration
const config = {
  // Server settings
  PORT: process.env.PORT || 3000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  HOST: process.env.HOST || 'localhost',

  // Database settings
  DB_PATH: process.env.DB_PATH || './pilates-studio.db',

  // Session configuration
  SESSION_SECRET: process.env.SESSION_SECRET || 'pilates-studio-secret-change-in-production',
  SESSION_MAX_AGE: parseInt(process.env.SESSION_MAX_AGE) || 24 * 60 * 60 * 1000, // 24 hours

  // Security settings
  BCRYPT_ROUNDS: parseInt(process.env.BCRYPT_ROUNDS) || 12,
  RATE_LIMIT_WINDOW_MS: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 minutes
  RATE_LIMIT_MAX_REQUESTS: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,

  // CORS settings
  CORS_ORIGIN: process.env.CORS_ORIGIN || 'http://localhost:5173', // Vite default port
  CORS_CREDENTIALS: process.env.CORS_CREDENTIALS === 'true',

  // Studio business rules
  STUDIO_RULES: {
    MORNING_SHIFT_START: process.env.MORNING_SHIFT_START || '07:00',
    MORNING_SHIFT_END: process.env.MORNING_SHIFT_END || '13:00',
    EVENING_SHIFT_START: process.env.EVENING_SHIFT_START || '15:00',
    EVENING_SHIFT_END: process.env.EVENING_SHIFT_END || '21:00',
    MAX_SESSIONS_PER_SHIFT: parseInt(process.env.MAX_SESSIONS_PER_SHIFT) || 6,
    SESSION_DURATION_MINUTES: parseInt(process.env.SESSION_DURATION_MINUTES) || 60,
    MAX_GROUP_CAPACITY: parseInt(process.env.MAX_GROUP_CAPACITY) || 20,
    MAX_PERSONAL_CAPACITY: parseInt(process.env.MAX_PERSONAL_CAPACITY) || 2,
  },

  // Logging settings
  LOG_LEVEL: process.env.LOG_LEVEL || 'info',
  ENABLE_REQUEST_LOGGING: process.env.ENABLE_REQUEST_LOGGING !== 'false',

  // Performance settings
  API_RESPONSE_TIMEOUT: parseInt(process.env.API_RESPONSE_TIMEOUT) || 30000, // 30 seconds
  MAX_REQUEST_SIZE: process.env.MAX_REQUEST_SIZE || '10mb',
};

// Validation for required environment variables in production
if (config.NODE_ENV === 'production') {
  const requiredVars = ['SESSION_SECRET'];
  const missing = requiredVars.filter(varName => !process.env[varName]);
  
  if (missing.length > 0) {
    console.error('❌ Missing required environment variables in production:');
    missing.forEach(varName => console.error(`   - ${varName}`));
    process.exit(1);
  }

  // Warn about default values in production
  if (config.SESSION_SECRET === 'pilates-studio-secret-change-in-production') {
    console.warn('⚠️  WARNING: Using default session secret in production!');
  }
}

// Helper functions
const isDevelopment = () => config.NODE_ENV === 'development';
const isProduction = () => config.NODE_ENV === 'production';
const isTest = () => config.NODE_ENV === 'test';

// Validate studio business rules
function validateStudioRules() {
  const rules = config.STUDIO_RULES;
  
  // Validate time formats (HH:MM)
  const timeRegex = /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/;
  const timeFields = ['MORNING_SHIFT_START', 'MORNING_SHIFT_END', 'EVENING_SHIFT_START', 'EVENING_SHIFT_END'];
  
  for (const field of timeFields) {
    if (!timeRegex.test(rules[field])) {
      throw new Error(`Invalid time format for ${field}: ${rules[field]}. Expected HH:MM format.`);
    }
  }

  // Validate shift timing logic
  const morningStart = parseTime(rules.MORNING_SHIFT_START);
  const morningEnd = parseTime(rules.MORNING_SHIFT_END);
  const eveningStart = parseTime(rules.EVENING_SHIFT_START);
  const eveningEnd = parseTime(rules.EVENING_SHIFT_END);

  if (morningStart >= morningEnd) {
    throw new Error('Morning shift start time must be before end time');
  }

  if (eveningStart >= eveningEnd) {
    throw new Error('Evening shift start time must be before end time');
  }

  if (morningEnd >= eveningStart) {
    throw new Error('Morning shift must end before evening shift starts');
  }

  console.log('✅ Studio business rules validated successfully');
}

// Helper to parse time string to minutes since midnight
function parseTime(timeString) {
  const [hours, minutes] = timeString.split(':').map(Number);
  return hours * 60 + minutes;
}

// Validate configuration on load
try {
  validateStudioRules();
} catch (error) {
  console.error('❌ Configuration validation failed:', error.message);
  process.exit(1);
}

module.exports = {
  ...config,
  isDevelopment,
  isProduction,
  isTest,
  validateStudioRules,
  parseTime,
};