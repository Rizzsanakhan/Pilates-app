/**
 * Client Model - Pilates Studio Management App
 * 
 * Purpose: Represents studio members with enrollment and package information
 * Handles: CRUD operations, validation, business rules, relationships
 * 
 * Generated: 2025-09-27
 */

const { db } = require('../database/connection');
const Joi = require('joi');

/**
 * Client validation schema using Joi
 */
const clientValidationSchema = {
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
    
    phone: Joi.string()
      .pattern(/^[\+]?[(]?[\d\s\-\(\)]{10,}$/)
      .allow(null, '')
      .messages({
        'string.pattern.base': 'Please provide a valid phone number'
      }),
    
    emergencyContact: Joi.string()
      .max(100)
      .allow(null, ''),
    
    healthConsiderations: Joi.string()
      .allow(null, ''),
    
    status: Joi.string()
      .valid('active', 'inactive', 'suspended')
      .default('active')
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
    
    emergencyContact: Joi.string()
      .max(100)
      .allow(null, ''),
    
    healthConsiderations: Joi.string()
      .allow(null, ''),
    
    status: Joi.string()
      .valid('active', 'inactive', 'suspended')
  }).min(1), // At least one field must be provided for updates
  
  search: Joi.object({
    query: Joi.string().allow(''),
    status: Joi.string().valid('active', 'inactive', 'suspended', 'all').default('active'),
    limit: Joi.number().integer().min(1).max(100).default(20),
    offset: Joi.number().integer().min(0).default(0),
    sortBy: Joi.string().valid('firstName', 'lastName', 'email', 'enrollmentDate').default('lastName'),
    sortOrder: Joi.string().valid('ASC', 'DESC').default('ASC')
  })
};

/**
 * Client Model Class
 */
class Client {
  constructor(data = {}) {
    this.id = data.id || null;
    this.firstName = data.firstName || null;
    this.lastName = data.lastName || null;
    this.email = data.email || null;
    this.phone = data.phone || null;
    this.emergencyContact = data.emergencyContact || null;
    this.healthConsiderations = data.healthConsiderations || null;
    this.enrollmentDate = data.enrollmentDate || null;
    this.status = data.status || 'active';
    this.createdAt = data.createdAt || null;
    this.updatedAt = data.updatedAt || null;
  }

  /**
   * Create a new client
   */
  static async create(clientData) {
    // Validate input data
    const { error, value } = clientValidationSchema.create.validate(clientData);
    if (error) {
      throw new Error(`Validation error: ${error.details[0].message}`);
    }

    // Check for email uniqueness
    const existingClient = await Client.findByEmail(value.email);
    if (existingClient) {
      throw new Error(`Client with email ${value.email} already exists`);
    }

    try {
      const stmt = db.prepare(`
        INSERT INTO clients (
          firstName, lastName, email, phone, emergencyContact, 
          healthConsiderations, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      
      const result = stmt.run(
        value.firstName,
        value.lastName,
        value.email,
        value.phone || null,
        value.emergencyContact || null,
        value.healthConsiderations || null,
        value.status || 'active'
      );

      // Return the created client
      return await Client.findById(result.lastInsertRowid);
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        throw new Error(`Client with email ${value.email} already exists`);
      }
      throw new Error(`Database error: ${error.message}`);
    }
  }

  /**
   * Find client by ID with optional package information
   */
  static async findById(clientId, includePackages = false) {
    if (!clientId || !Number.isInteger(Number(clientId))) {
      throw new Error('Valid client ID is required');
    }

    const stmt = db.prepare('SELECT * FROM clients WHERE id = ?');
    const clientData = stmt.get(clientId);
    
    if (!clientData) {
      return null;
    }

    const client = new Client(clientData);

    if (includePackages) {
      client.packages = await Client.getClientPackages(clientId);
    }

    return client;
  }

  /**
   * Find client by email
   */
  static async findByEmail(email) {
    if (!email) {
      throw new Error('Email is required');
    }

    const stmt = db.prepare('SELECT * FROM clients WHERE email = ? COLLATE NOCASE');
    const clientData = stmt.get(email.trim().toLowerCase());
    
    return clientData ? new Client(clientData) : null;
  }

  /**
   * Search clients with filters and pagination
   */
  static async search(searchParams = {}) {
    const { error, value } = clientValidationSchema.search.validate(searchParams);
    if (error) {
      throw new Error(`Search validation error: ${error.details[0].message}`);
    }

    let whereClause = '';
    let params = [];
    
    // Status filter
    if (value.status !== 'all') {
      whereClause = 'WHERE status = ?';
      params.push(value.status);
    }
    
    // Text search across name and email
    if (value.query) {
      const searchWhere = whereClause ? ' AND ' : ' WHERE ';
      whereClause += `${searchWhere}(firstName LIKE ? OR lastName LIKE ? OR email LIKE ?)`;
      const searchTerm = `%${value.query}%`;
      params.push(searchTerm, searchTerm, searchTerm);
    }

    // Build complete query
    const orderBy = `ORDER BY ${value.sortBy} ${value.sortOrder}`;
    const limit = `LIMIT ? OFFSET ?`;
    
    const query = `SELECT * FROM clients ${whereClause} ${orderBy} ${limit}`;
    params.push(value.limit, value.offset);

    // Get results
    const stmt = db.prepare(query);
    const clients = stmt.all(...params);

    // Get total count for pagination
    const countQuery = `SELECT COUNT(*) as total FROM clients ${whereClause}`;
    const countStmt = db.prepare(countQuery);
    const countParams = params.slice(0, -2); // Remove limit and offset
    const { total } = countStmt.get(...countParams);

    return {
      clients: clients.map(data => new Client(data)),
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
   * Update client information
   */
  static async update(clientId, updates) {
    if (!clientId || !Number.isInteger(Number(clientId))) {
      throw new Error('Valid client ID is required');
    }

    // Validate updates
    const { error, value } = clientValidationSchema.update.validate(updates);
    if (error) {
      throw new Error(`Validation error: ${error.details[0].message}`);
    }

    // Check if client exists
    const existingClient = await Client.findById(clientId);
    if (!existingClient) {
      throw new Error(`Client with ID ${clientId} not found`);
    }

    // Check email uniqueness if email is being updated
    if (value.email && value.email !== existingClient.email) {
      const emailExists = await Client.findByEmail(value.email);
      if (emailExists) {
        throw new Error(`Email ${value.email} is already in use by another client`);
      }
    }

    // Build update query dynamically
    const updateFields = Object.keys(value);
    const setClause = updateFields.map(field => `${field} = ?`).join(', ');
    const values = updateFields.map(field => value[field]);

    try {
      const stmt = db.prepare(`UPDATE clients SET ${setClause} WHERE id = ?`);
      const result = stmt.run(...values, clientId);

      if (result.changes === 0) {
        throw new Error(`Failed to update client with ID ${clientId}`);
      }

      // Return updated client
      return await Client.findById(clientId);
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        throw new Error(`Email ${value.email} is already in use by another client`);
      }
      throw new Error(`Database error: ${error.message}`);
    }
  }

  /**
   * Soft delete client (set status to inactive)
   */
  static async deactivate(clientId, reason = null) {
    if (!clientId || !Number.isInteger(Number(clientId))) {
      throw new Error('Valid client ID is required');
    }

    const client = await Client.findById(clientId);
    if (!client) {
      throw new Error(`Client with ID ${clientId} not found`);
    }

    if (client.status === 'inactive') {
      throw new Error('Client is already inactive');
    }

    // Check for active enrollments
    const activeEnrollments = Client.getActiveEnrollments(clientId);
    if (activeEnrollments.length > 0) {
      throw new Error('Cannot deactivate client with active class enrollments');
    }

    return await Client.update(clientId, { 
      status: 'inactive',
      healthConsiderations: reason ? 
        `${client.healthConsiderations || ''}\n\nDeactivated: ${reason}`.trim() : 
        client.healthConsiderations
    });
  }

  /**
   * Get client's package assignments
   */
  static getClientPackages(clientId) {
    const stmt = db.prepare(`
      SELECT 
        pa.*,
        p.name as packageName,
        p.sessionCount as packageSessionCount,
        p.packageType,
        p.price as packagePrice
      FROM package_assignments pa
      JOIN packages p ON pa.packageId = p.id
      WHERE pa.clientId = ?
      ORDER BY pa.purchaseDate DESC
    `);
    
    return stmt.all(clientId);
  }

  /**
   * Get client's active package assignments with remaining sessions
   */
  static getActivePackages(clientId) {
    const stmt = db.prepare(`
      SELECT 
        pa.*,
        p.name as packageName,
        p.sessionCount as packageSessionCount,
        p.packageType
      FROM package_assignments pa
      JOIN packages p ON pa.packageId = p.id
      WHERE pa.clientId = ? 
        AND pa.status = 'active' 
        AND pa.sessionsRemaining > 0
        AND pa.expirationDate > DATE('now')
      ORDER BY pa.expirationDate ASC
    `);
    
    return stmt.all(clientId);
  }

  /**
   * Get client's class enrollments
   */
  static getClientEnrollments(clientId, includeInactive = false) {
    let whereClause = 'WHERE ce.clientId = ?';
    if (!includeInactive) {
      whereClause += " AND ce.status = 'enrolled'";
    }

    const stmt = db.prepare(`
      SELECT 
        ce.*,
        c.name as className,
        c.dayOfWeek,
        c.startTime,
        c.endTime,
        c.shift,
        t.firstName as trainerFirstName,
        t.lastName as trainerLastName
      FROM class_enrollments ce
      JOIN classes c ON ce.classId = c.id
      JOIN trainers t ON c.trainerId = t.id
      ${whereClause}
      ORDER BY c.dayOfWeek, c.startTime
    `);
    
    return stmt.all(clientId);
  }

  /**
   * Get active enrollments (business rule check)
   */
  static getActiveEnrollments(clientId) {
    return Client.getClientEnrollments(clientId, false);
  }

  /**
   * Get client's attendance history
   */
  static getAttendanceHistory(clientId, limit = 50) {
    const stmt = db.prepare(`
      SELECT 
        a.*,
        c.name as className,
        t.firstName as trainerFirstName,
        t.lastName as trainerLastName
      FROM attendance a
      JOIN classes c ON a.classId = c.id
      JOIN trainers t ON c.trainerId = t.id
      WHERE a.clientId = ?
      ORDER BY a.attendanceDate DESC
      LIMIT ?
    `);
    
    return stmt.all(clientId, limit);
  }

  /**
   * Get client statistics
   */
  static async getClientStats(clientId) {
    const attendanceStmt = db.prepare(`
      SELECT 
        COUNT(*) as totalSessions,
        COUNT(CASE WHEN status = 'present' THEN 1 END) as presentSessions,
        COUNT(CASE WHEN status = 'late' THEN 1 END) as lateSessions,
        COUNT(CASE WHEN status = 'absent' THEN 1 END) as absentSessions
      FROM attendance 
      WHERE clientId = ?
    `);
    
    const packageStmt = db.prepare(`
      SELECT 
        COUNT(*) as totalPackages,
        SUM(sessionsUsed) as totalSessionsUsed,
        SUM(CASE WHEN status = 'active' THEN sessionsRemaining ELSE 0 END) as activeSessionsRemaining
      FROM package_assignments 
      WHERE clientId = ?
    `);
    
    const enrollmentStmt = db.prepare(`
      SELECT COUNT(*) as activeEnrollments 
      FROM class_enrollments 
      WHERE clientId = ? AND status = 'enrolled'
    `);

    const attendance = attendanceStmt.get(clientId);
    const packages = packageStmt.get(clientId);
    const enrollments = enrollmentStmt.get(clientId);

    return {
      attendance: {
        ...attendance,
        attendanceRate: attendance.totalSessions > 0 ? 
          Math.round(((attendance.presentSessions + attendance.lateSessions) / attendance.totalSessions) * 100) : 0
      },
      packages,
      enrollments: enrollments.activeEnrollments
    };
  }

  /**
   * Business rule validations
   */
  static async validateEnrollmentEligibility(clientId) {
    const client = await Client.findById(clientId);
    if (!client) {
      throw new Error('Client not found');
    }

    if (client.status !== 'active') {
      throw new Error('Only active clients can enroll in classes');
    }

    const activePackages = Client.getActivePackages(clientId);
    if (activePackages.length === 0) {
      throw new Error('Client must have an active package with remaining sessions to enroll');
    }

    return {
      eligible: true,
      availablePackages: activePackages
    };
  }

  /**
   * Export client data for reporting
   */
  static async exportClientData(clientId) {
    const client = await Client.findById(clientId, true);
    if (!client) {
      throw new Error('Client not found');
    }

    const enrollments = Client.getClientEnrollments(clientId, true);
    const attendance = Client.getAttendanceHistory(clientId, 200);
    const stats = await Client.getClientStats(clientId);

    return {
      client,
      enrollments,
      attendance,
      stats,
      exportedAt: new Date().toISOString()
    };
  }

  /**
   * Instance method: Save changes to database
   */
  async save() {
    if (this.id) {
      // Update existing client
      const updates = {
        firstName: this.firstName,
        lastName: this.lastName,
        email: this.email,
        phone: this.phone,
        emergencyContact: this.emergencyContact,
        healthConsiderations: this.healthConsiderations,
        status: this.status
      };
      
      const updated = await Client.update(this.id, updates);
      Object.assign(this, updated);
      return this;
    } else {
      // Create new client
      const created = await Client.create({
        firstName: this.firstName,
        lastName: this.lastName,
        email: this.email,
        phone: this.phone,
        emergencyContact: this.emergencyContact,
        healthConsiderations: this.healthConsiderations,
        status: this.status
      });
      
      Object.assign(this, created);
      return this;
    }
  }

  /**
   * Instance method: Get full name
   */
  getFullName() {
    return `${this.firstName} ${this.lastName}`.trim();
  }

  /**
   * Instance method: Check if client can enroll in classes
   */
  async canEnrollInClasses() {
    try {
      const eligibility = await Client.validateEnrollmentEligibility(this.id);
      return eligibility.eligible;
    } catch {
      return false;
    }
  }

  /**
   * Instance method: Get client's active packages
   */
  getActivePackages() {
    return Client.getActivePackages(this.id);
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
      emergencyContact: this.emergencyContact,
      healthConsiderations: this.healthConsiderations,
      enrollmentDate: this.enrollmentDate,
      status: this.status,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      fullName: this.getFullName()
    };
  }
}

module.exports = {
  Client,
  clientValidationSchema
};