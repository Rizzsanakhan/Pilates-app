/**
 * Trainer Model - Pilates Studio Management App
 * 
 * Purpose: Represents studio instructors with authentication and scheduling info
 * Handles: Authentication, role management, schedule access, specialization tracking
 * 
 * Generated: 2025-09-27
 */

const { db } = require('../database/connection');
const bcrypt = require('bcryptjs');
const Joi = require('joi');

/**
 * Trainer validation schema using Joi
 */
const trainerValidationSchema = {
  create: Joi.object({
    firstName: Joi.string()
      .min(2)
      .max(50)
      .pattern(/^[A-Za-z\s\-']+$/) // Only letters, spaces, hyphens, apostrophes
      .required()
      .messages({
        'string.pattern.base': 'First name can only contain letters, spaces, hyphens, and apostrophes',
        'string.min': 'First name must be at least 2 characters',
        'string.max': 'First name cannot exceed 50 characters'
      }),
    
    lastName: Joi.string()
      .min(2)
      .max(50)
      .pattern(/^[A-Za-z\s\-']+$/)
      .required()
      .messages({
        'string.pattern.base': 'Last name can only contain letters, spaces, hyphens, and apostrophes',
        'string.min': 'Last name must be at least 2 characters',
        'string.max': 'Last name cannot exceed 50 characters'
      }),
    
    email: Joi.string()
      .email()
      .required()
      .messages({
        'string.email': 'Please provide a valid email address'
      }),
    
    password: Joi.string()
      .min(8)
      .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
      .required()
      .messages({
        'string.min': 'Password must be at least 8 characters',
        'string.pattern.base': 'Password must contain at least one lowercase letter, one uppercase letter, and one number'
      }),
    
    phone: Joi.string()
      .pattern(/^[\+]?[(]?[\d\s\-\(\)]{10,}$/)
      .allow(null, '')
      .messages({
        'string.pattern.base': 'Please provide a valid phone number'
      }),
    
    specializations: Joi.array()
      .items(Joi.string().valid(
        'beginner', 'intermediate', 'advanced', 
        'mat_pilates', 'reformer', 'tower', 'chair',
        'prenatal', 'senior', 'rehabilitation', 
        'athletic_conditioning', 'dance', 'yoga'
      ))
      .min(1)
      .required()
      .messages({
        'array.min': 'At least one specialization is required'
      }),
    
    role: Joi.string()
      .valid('trainer', 'owner')
      .default('trainer'),
    
    hireDate: Joi.date()
      .iso()
      .default(() => new Date()),
    
    isActive: Joi.boolean()
      .default(true)
  }),
  
  update: Joi.object({
    firstName: Joi.string()
      .min(2)
      .max(50)
      .pattern(/^[A-Za-z\s\-']+$/),
    
    lastName: Joi.string()
      .min(2)
      .max(50)
      .pattern(/^[A-Za-z\s\-']+$/),
    
    email: Joi.string()
      .email(),
    
    phone: Joi.string()
      .pattern(/^[\+]?[(]?[\d\s\-\(\)]{10,}$/)
      .allow(null, ''),
    
    specializations: Joi.array()
      .items(Joi.string().valid(
        'beginner', 'intermediate', 'advanced', 
        'mat_pilates', 'reformer', 'tower', 'chair',
        'prenatal', 'senior', 'rehabilitation', 
        'athletic_conditioning', 'dance', 'yoga'
      ))
      .min(1),
    
    isActive: Joi.boolean(),
    
    role: Joi.string()
      .valid('trainer', 'owner') // Only owners can change roles
  }).min(1),
  
  updatePassword: Joi.object({
    currentPassword: Joi.string().required(),
    newPassword: Joi.string()
      .min(8)
      .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
      .required()
      .messages({
        'string.min': 'New password must be at least 8 characters',
        'string.pattern.base': 'New password must contain at least one lowercase letter, one uppercase letter, and one number'
      }),
    confirmPassword: Joi.string()
      .valid(Joi.ref('newPassword'))
      .required()
      .messages({
        'any.only': 'Password confirmation does not match new password'
      })
  }),
  
  login: Joi.object({
    email: Joi.string()
      .email()
      .required(),
    password: Joi.string()
      .required(),
    rememberMe: Joi.boolean().default(false)
  }),
  
  search: Joi.object({
    query: Joi.string().allow(''),
    specialization: Joi.string().valid(
      'beginner', 'intermediate', 'advanced', 
      'mat_pilates', 'reformer', 'tower', 'chair',
      'prenatal', 'senior', 'rehabilitation', 
      'athletic_conditioning', 'dance', 'yoga', 'all'
    ).default('all'),
    role: Joi.string().valid('trainer', 'owner', 'all').default('all'),
    isActive: Joi.boolean().default(true),
    limit: Joi.number().integer().min(1).max(100).default(20),
    offset: Joi.number().integer().min(0).default(0),
    sortBy: Joi.string().valid('firstName', 'lastName', 'email', 'hireDate').default('firstName'),
    sortOrder: Joi.string().valid('ASC', 'DESC').default('ASC')
  })
};

/**
 * Trainer Model Class
 */
class Trainer {
  constructor(data = {}) {
    this.id = data.id || null;
    this.firstName = data.firstName || null;
    this.lastName = data.lastName || null;
    this.email = data.email || null;
    this.passwordHash = data.passwordHash || null;
    this.phone = data.phone || null;
    this.specializations = data.specializations || [];
    this.isActive = data.isActive !== undefined ? data.isActive : true;
    this.role = data.role || 'trainer';
    this.hireDate = data.hireDate || null;
    this.createdAt = data.createdAt || null;
    this.updatedAt = data.updatedAt || null;
  }

  /**
   * Create a new trainer
   */
  static async create(trainerData) {
    // Validate input data
    const { error, value } = trainerValidationSchema.create.validate(trainerData);
    if (error) {
      throw new Error(`Validation error: ${error.details[0].message}`);
    }

    // Check for email uniqueness
    const existingTrainer = await Trainer.findByEmail(value.email);
    if (existingTrainer) {
      throw new Error(`Trainer with email ${value.email} already exists`);
    }

    // Hash password
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(value.password, saltRounds);

    // Convert specializations array to JSON string for database storage
    const specializationsJson = JSON.stringify(value.specializations);

    try {
      const stmt = db.prepare(`
        INSERT INTO trainers (
          firstName, lastName, email, passwordHash, phone, 
          specializations, role, hireDate, isActive
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      
      const result = stmt.run(
        value.firstName,
        value.lastName,
        value.email,
        passwordHash,
        value.phone || null,
        specializationsJson,
        value.role,
        value.hireDate.toISOString().split('T')[0], // YYYY-MM-DD format
        value.isActive
      );

      // Return the created trainer (without password hash)
      const created = await Trainer.findById(result.lastInsertRowid);
      return created;
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        throw new Error(`Trainer with email ${value.email} already exists`);
      }
      throw new Error(`Database error: ${error.message}`);
    }
  }

  /**
   * Find trainer by ID
   */
  static async findById(trainerId) {
    if (!trainerId || !Number.isInteger(Number(trainerId))) {
      throw new Error('Valid trainer ID is required');
    }

    const stmt = db.prepare('SELECT * FROM trainers WHERE id = ?');
    const trainerData = stmt.get(trainerId);
    
    if (!trainerData) {
      return null;
    }

    // Parse specializations JSON
    if (trainerData.specializations) {
      try {
        trainerData.specializations = JSON.parse(trainerData.specializations);
      } catch {
        trainerData.specializations = [];
      }
    }

    return new Trainer(trainerData);
  }

  /**
   * Find trainer by email (for authentication)
   */
  static async findByEmail(email) {
    if (!email) {
      throw new Error('Email is required');
    }

    const stmt = db.prepare('SELECT * FROM trainers WHERE email = ? COLLATE NOCASE');
    const trainerData = stmt.get(email.trim().toLowerCase());
    
    if (!trainerData) {
      return null;
    }

    // Parse specializations JSON
    if (trainerData.specializations) {
      try {
        trainerData.specializations = JSON.parse(trainerData.specializations);
      } catch {
        trainerData.specializations = [];
      }
    }
    
    return new Trainer(trainerData);
  }

  /**
   * Authenticate trainer login
   */
  static async authenticate(loginData) {
    // Validate login data
    const { error, value } = trainerValidationSchema.login.validate(loginData);
    if (error) {
      throw new Error(`Validation error: ${error.details[0].message}`);
    }

    // Find trainer by email
    const trainer = await Trainer.findByEmail(value.email);
    if (!trainer) {
      throw new Error('Invalid email or password');
    }

    if (!trainer.isActive) {
      throw new Error('Account is deactivated. Please contact administration.');
    }

    // Verify password
    const isValidPassword = await bcrypt.compare(value.password, trainer.passwordHash);
    if (!isValidPassword) {
      throw new Error('Invalid email or password');
    }

    // Remove password hash from returned object
    const authenticatedTrainer = { ...trainer };
    delete authenticatedTrainer.passwordHash;

    return authenticatedTrainer;
  }

  /**
   * Search trainers with filters
   */
  static async search(searchParams = {}) {
    const { error, value } = trainerValidationSchema.search.validate(searchParams);
    if (error) {
      throw new Error(`Search validation error: ${error.details[0].message}`);
    }

    let whereClause = '';
    let params = [];
    
    // Active filter
    if (value.isActive !== undefined) {
      whereClause = 'WHERE isActive = ?';
      params.push(value.isActive ? 1 : 0);
    }
    
    // Role filter
    if (value.role !== 'all') {
      const roleWhere = whereClause ? ' AND ' : ' WHERE ';
      whereClause += `${roleWhere}role = ?`;
      params.push(value.role);
    }
    
    // Text search across name and email
    if (value.query) {
      const searchWhere = whereClause ? ' AND ' : ' WHERE ';
      whereClause += `${searchWhere}(firstName LIKE ? OR lastName LIKE ? OR email LIKE ?)`;
      const searchTerm = `%${value.query}%`;
      params.push(searchTerm, searchTerm, searchTerm);
    }
    
    // Specialization filter
    if (value.specialization !== 'all') {
      const specWhere = whereClause ? ' AND ' : ' WHERE ';
      whereClause += `${specWhere}specializations LIKE ?`;
      params.push(`%"${value.specialization}"%`);
    }

    // Build complete query
    const orderBy = `ORDER BY ${value.sortBy} ${value.sortOrder}`;
    const limit = `LIMIT ? OFFSET ?`;
    
    const query = `SELECT * FROM trainers ${whereClause} ${orderBy} ${limit}`;
    params.push(value.limit, value.offset);

    // Get results
    const stmt = db.prepare(query);
    const trainers = stmt.all(...params);

    // Parse specializations for each trainer
    trainers.forEach(trainer => {
      if (trainer.specializations) {
        try {
          trainer.specializations = JSON.parse(trainer.specializations);
        } catch {
          trainer.specializations = [];
        }
      }
      // Remove password hash from results
      delete trainer.passwordHash;
    });

    // Get total count for pagination
    const countQuery = `SELECT COUNT(*) as total FROM trainers ${whereClause}`;
    const countStmt = db.prepare(countQuery);
    const countParams = params.slice(0, -2); // Remove limit and offset
    const { total } = countStmt.get(...countParams);

    return {
      trainers: trainers.map(data => new Trainer(data)),
      pagination: {
        total,
        limit: value.limit,
        offset: value.offset,
        totalPages: Math.ceil(total / value.limit),
        currentPage: Math.floor(value.offset / value.limit) + 1
      }
    };
  }

  /**
   * Get all active trainers (common use case)
   */
  static async getActiveTrainers() {
    const result = await Trainer.search({ isActive: true });
    return result.trainers;
  }

  /**
   * Update trainer information
   */
  static async update(trainerId, updates) {
    if (!trainerId || !Number.isInteger(Number(trainerId))) {
      throw new Error('Valid trainer ID is required');
    }

    // Validate updates
    const { error, value } = trainerValidationSchema.update.validate(updates);
    if (error) {
      throw new Error(`Validation error: ${error.details[0].message}`);
    }

    // Check if trainer exists
    const existingTrainer = await Trainer.findById(trainerId);
    if (!existingTrainer) {
      throw new Error(`Trainer with ID ${trainerId} not found`);
    }

    // Check email uniqueness if email is being updated
    if (value.email && value.email !== existingTrainer.email) {
      const emailExists = await Trainer.findByEmail(value.email);
      if (emailExists) {
        throw new Error(`Email ${value.email} is already in use by another trainer`);
      }
    }

    // Convert specializations array to JSON string if provided
    if (value.specializations) {
      value.specializations = JSON.stringify(value.specializations);
    }

    // Build update query dynamically
    const updateFields = Object.keys(value);
    const setClause = updateFields.map(field => `${field} = ?`).join(', ');
    const values = updateFields.map(field => value[field]);

    try {
      const stmt = db.prepare(`UPDATE trainers SET ${setClause} WHERE id = ?`);
      const result = stmt.run(...values, trainerId);

      if (result.changes === 0) {
        throw new Error(`Failed to update trainer with ID ${trainerId}`);
      }

      // Return updated trainer
      return await Trainer.findById(trainerId);
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        throw new Error(`Email ${value.email} is already in use by another trainer`);
      }
      throw new Error(`Database error: ${error.message}`);
    }
  }

  /**
   * Update trainer password
   */
  static async updatePassword(trainerId, passwordData) {
    // Validate password data
    const { error, value } = trainerValidationSchema.updatePassword.validate(passwordData);
    if (error) {
      throw new Error(`Validation error: ${error.details[0].message}`);
    }

    // Get trainer with password hash
    const stmt = db.prepare('SELECT * FROM trainers WHERE id = ?');
    const trainerData = stmt.get(trainerId);
    
    if (!trainerData) {
      throw new Error(`Trainer with ID ${trainerId} not found`);
    }

    // Verify current password
    const isCurrentPasswordValid = await bcrypt.compare(value.currentPassword, trainerData.passwordHash);
    if (!isCurrentPasswordValid) {
      throw new Error('Current password is incorrect');
    }

    // Hash new password
    const saltRounds = 12;
    const newPasswordHash = await bcrypt.hash(value.newPassword, saltRounds);

    // Update password hash
    const updateStmt = db.prepare('UPDATE trainers SET passwordHash = ? WHERE id = ?');
    const result = updateStmt.run(newPasswordHash, trainerId);

    if (result.changes === 0) {
      throw new Error('Failed to update password');
    }

    return { success: true, message: 'Password updated successfully' };
  }

  /**
   * Deactivate trainer (soft delete)
   */
  static async deactivate(trainerId, reason = null) {
    if (!trainerId || !Number.isInteger(Number(trainerId))) {
      throw new Error('Valid trainer ID is required');
    }

    const trainer = await Trainer.findById(trainerId);
    if (!trainer) {
      throw new Error(`Trainer with ID ${trainerId} not found`);
    }

    if (!trainer.isActive) {
      throw new Error('Trainer is already inactive');
    }

    // Check for assigned classes
    const assignedClasses = Trainer.getAssignedClasses(trainerId);
    if (assignedClasses.length > 0) {
      throw new Error('Cannot deactivate trainer with assigned classes. Please reassign classes first.');
    }

    return await Trainer.update(trainerId, { isActive: false });
  }

  /**
   * Get trainer's assigned classes
   */
  static getAssignedClasses(trainerId, includeInactive = false) {
    let whereClause = 'WHERE trainerId = ?';
    let params = [trainerId];
    
    if (!includeInactive) {
      whereClause += ' AND isActive = 1';
    }

    const stmt = db.prepare(`
      SELECT 
        id, name, dayOfWeek, startTime, endTime, 
        maxCapacity, currentEnrollment, shift, isActive
      FROM classes 
      ${whereClause}
      ORDER BY dayOfWeek, startTime
    `);
    
    return stmt.all(...params);
  }

  /**
   * Get trainer's schedule for a specific week
   */
  static getWeeklySchedule(trainerId, weekStart = null) {
    if (!weekStart) {
      // Default to current week's Monday
      const today = new Date();
      const monday = new Date(today.setDate(today.getDate() - today.getDay() + 1));
      weekStart = monday.toISOString().split('T')[0];
    }

    const classes = Trainer.getAssignedClasses(trainerId, false);
    
    // Group by day of week
    const schedule = {
      Monday: classes.filter(c => c.dayOfWeek === 1),
      Tuesday: classes.filter(c => c.dayOfWeek === 2),
      Wednesday: classes.filter(c => c.dayOfWeek === 3),
      Thursday: classes.filter(c => c.dayOfWeek === 4),
      Friday: classes.filter(c => c.dayOfWeek === 5),
      Saturday: classes.filter(c => c.dayOfWeek === 6),
      Sunday: classes.filter(c => c.dayOfWeek === 0)
    };

    return {
      weekStart,
      schedule,
      totalClasses: classes.length
    };
  }

  /**
   * Get trainer statistics and performance metrics
   */
  static async getTrainerStats(trainerId, dateRange = {}) {
    const { startDate = '2023-01-01', endDate = new Date().toISOString().split('T')[0] } = dateRange;

    // Classes taught
    const classesStmt = db.prepare(`
      SELECT COUNT(DISTINCT c.id) as totalClasses
      FROM classes c
      WHERE c.trainerId = ? AND c.isActive = 1
    `);
    
    // Attendance stats
    const attendanceStmt = db.prepare(`
      SELECT 
        COUNT(*) as totalSessions,
        COUNT(CASE WHEN status = 'present' THEN 1 END) as presentCount,
        COUNT(CASE WHEN status = 'late' THEN 1 END) as lateCount,
        COUNT(CASE WHEN status = 'absent' THEN 1 END) as absentCount,
        AVG(CASE WHEN status IN ('present', 'late') THEN 1.0 ELSE 0.0 END) * 100 as attendanceRate
      FROM attendance a
      WHERE a.trainerId = ? 
        AND a.attendanceDate BETWEEN ? AND ?
    `);

    // Client count
    const clientsStmt = db.prepare(`
      SELECT COUNT(DISTINCT ce.clientId) as uniqueClients
      FROM class_enrollments ce
      JOIN classes c ON ce.classId = c.id
      WHERE c.trainerId = ? AND ce.status = 'enrolled'
    `);

    const classes = classesStmt.get(trainerId);
    const attendance = attendanceStmt.get(trainerId, startDate, endDate);
    const clients = clientsStmt.get(trainerId);

    return {
      ...classes,
      ...attendance,
      ...clients,
      attendanceRate: Math.round(attendance.attendanceRate || 0),
      period: { startDate, endDate }
    };
  }

  /**
   * Get available specializations list
   */
  static getAvailableSpecializations() {
    return [
      'beginner', 'intermediate', 'advanced',
      'mat_pilates', 'reformer', 'tower', 'chair',
      'prenatal', 'senior', 'rehabilitation',
      'athletic_conditioning', 'dance', 'yoga'
    ];
  }

  /**
   * Business rule validations
   */
  static validateScheduleCapacity(trainerId, dayOfWeek, shift) {
    const stmt = db.prepare(`
      SELECT COUNT(*) as classCount
      FROM classes
      WHERE trainerId = ? AND dayOfWeek = ? AND shift = ? AND isActive = 1
    `);
    
    const { classCount } = stmt.get(trainerId, dayOfWeek, shift);
    return classCount < 6; // Studio constitution: max 6 classes per shift
  }

  /**
   * Check role-based permissions
   */
  static hasPermission(trainer, requiredRole) {
    if (!trainer || !trainer.role) return false;
    
    const roleHierarchy = {
      'trainer': 1,
      'owner': 2
    };
    
    return roleHierarchy[trainer.role] >= roleHierarchy[requiredRole];
  }

  /**
   * Instance methods
   */

  /**
   * Get full name
   */
  getFullName() {
    return `${this.firstName} ${this.lastName}`.trim();
  }

  /**
   * Check if trainer has specific specialization
   */
  hasSpecialization(specialization) {
    return this.specializations.includes(specialization);
  }

  /**
   * Check if trainer can teach specific class types
   */
  canTeach(requiredSpecializations = []) {
    if (this.role === 'owner') return true; // Owners can teach anything
    
    return requiredSpecializations.some(spec => this.hasSpecialization(spec));
  }

  /**
   * Get trainer's workload (classes per week)
   */
  getWorkload() {
    const classes = Trainer.getAssignedClasses(this.id, false);
    return classes.length;
  }

  /**
   * Check if trainer is available for new classes
   */
  canAcceptMoreClasses() {
    const workload = this.getWorkload();
    return workload < 30; // Maximum 30 classes per week (5 days * 6 classes per shift * 1 shift average)
  }

  /**
   * Instance method: Update password
   */
  async updatePassword(passwordData) {
    return await Trainer.updatePassword(this.id, passwordData);
  }

  /**
   * Instance method: Save changes to database
   */
  async save() {
    if (this.id) {
      // Update existing trainer
      const updates = {
        firstName: this.firstName,
        lastName: this.lastName,
        email: this.email,
        phone: this.phone,
        specializations: this.specializations,
        isActive: this.isActive,
        role: this.role
      };
      
      const updated = await Trainer.update(this.id, updates);
      Object.assign(this, updated);
      return this;
    } else {
      throw new Error('Cannot save new trainer without password. Use Trainer.create() instead.');
    }
  }

  /**
   * Instance method: Convert to JSON (removes sensitive data)
   */
  toJSON() {
    return {
      id: this.id,
      firstName: this.firstName,
      lastName: this.lastName,
      email: this.email,
      phone: this.phone,
      specializations: this.specializations,
      isActive: this.isActive,
      role: this.role,
      hireDate: this.hireDate,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      fullName: this.getFullName(),
      workload: this.getWorkload(),
      canAcceptMoreClasses: this.canAcceptMoreClasses()
    };
  }

  /**
   * Instance method: Convert to public JSON (minimal info for clients)
   */
  toPublicJSON() {
    return {
      id: this.id,
      firstName: this.firstName,
      lastName: this.lastName,
      specializations: this.specializations,
      fullName: this.getFullName()
    };
  }
}

module.exports = {
  Trainer,
  trainerValidationSchema
};