/**
 * PackageAssignment Model - Pilates Studio Management App
 * 
 * Purpose: Links clients to their purchased packages with usage tracking
 * Handles: Assignment lifecycle, session tracking, expiration logic, usage analytics
 * 
 * Generated: 2025-09-27
 */

const { db } = require('../database/connection');
const { Package } = require('./Package');
const { Client } = require('./Client');
const Joi = require('joi');

/**
 * PackageAssignment validation schema using Joi
 */
const packageAssignmentValidationSchema = {
  create: Joi.object({
    clientId: Joi.number()
      .integer()
      .positive()
      .required()
      .messages({
        'number.positive': 'Client ID must be a positive integer'
      }),
    
    packageId: Joi.number()
      .integer()
      .positive()
      .required()
      .messages({
        'number.positive': 'Package ID must be a positive integer'
      }),
    
    purchaseDate: Joi.date()
      .iso()
      .default(() => new Date())
      .messages({
        'date.format': 'Purchase date must be in ISO format (YYYY-MM-DD)'
      }),
    
    sessionsUsed: Joi.number()
      .integer()
      .min(0)
      .default(0)
      .messages({
        'number.min': 'Sessions used cannot be negative'
      }),
    
    notes: Joi.string()
      .allow(null, '')
  }),
  
  update: Joi.object({
    sessionsUsed: Joi.number()
      .integer()
      .min(0),
    
    status: Joi.string()
      .valid('active', 'expired', 'exhausted'),
    
    notes: Joi.string()
      .allow(null, '')
  }).min(1),
  
  search: Joi.object({
    clientId: Joi.number().integer().positive(),
    packageId: Joi.number().integer().positive(),
    status: Joi.string().valid('active', 'expired', 'exhausted', 'all').default('all'),
    expiringWithinDays: Joi.number().integer().min(0).max(365),
    lowSessionsThreshold: Joi.number().integer().min(0),
    limit: Joi.number().integer().min(1).max(100).default(20),
    offset: Joi.number().integer().min(0).default(0),
    sortBy: Joi.string().valid('purchaseDate', 'expirationDate', 'sessionsRemaining', 'status').default('purchaseDate'),
    sortOrder: Joi.string().valid('ASC', 'DESC').default('DESC')
  })
};

/**
 * PackageAssignment Model Class
 */
class PackageAssignment {
  constructor(data = {}) {
    this.id = data.id || null;
    this.clientId = data.clientId || null;
    this.packageId = data.packageId || null;
    this.purchaseDate = data.purchaseDate || null;
    this.expirationDate = data.expirationDate || null;
    this.sessionsUsed = data.sessionsUsed || 0;
    this.sessionsRemaining = data.sessionsRemaining || null;
    this.status = data.status || 'active';
    this.createdAt = data.createdAt || null;
    this.updatedAt = data.updatedAt || null;
    this.notes = data.notes || null;
    
    // Related data (populated when joining)
    this.packageName = data.packageName || null;
    this.packageSessionCount = data.packageSessionCount || null;
    this.packageType = data.packageType || null;
    this.clientName = data.clientName || null;
    this.clientEmail = data.clientEmail || null;
  }

  /**
   * Create a new package assignment
   */
  static async create(assignmentData) {
    // Validate input data
    const { error, value } = packageAssignmentValidationSchema.create.validate(assignmentData);
    if (error) {
      throw new Error(`Validation error: ${error.details[0].message}`);
    }

    // Validate client exists and is active
    const client = await Client.findById(value.clientId);
    if (!client) {
      throw new Error(`Client with ID ${value.clientId} not found`);
    }
    if (client.status !== 'active') {
      throw new Error('Cannot assign packages to inactive clients');
    }

    // Validate package exists and is active
    const packageData = await Package.findById(value.packageId);
    if (!packageData) {
      throw new Error(`Package with ID ${value.packageId} not found`);
    }
    if (!packageData.isActive) {
      throw new Error('Cannot assign inactive packages');
    }

    // Calculate expiration date
    const purchaseDate = new Date(value.purchaseDate);
    const expirationDate = new Date(purchaseDate);
    expirationDate.setDate(purchaseDate.getDate() + packageData.validityDays);

    // Calculate sessions remaining
    const sessionsRemaining = packageData.sessionCount - value.sessionsUsed;

    try {
      const stmt = db.prepare(`
        INSERT INTO package_assignments (
          clientId, packageId, purchaseDate, expirationDate,
          sessionsUsed, sessionsRemaining, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      
      const result = stmt.run(
        value.clientId,
        value.packageId,
        purchaseDate.toISOString().split('T')[0], // YYYY-MM-DD format
        expirationDate.toISOString().split('T')[0],
        value.sessionsUsed,
        sessionsRemaining,
        'active'
      );

      // Return the created assignment with related data
      return await PackageAssignment.findById(result.lastInsertRowid);
    } catch (error) {
      throw new Error(`Database error: ${error.message}`);
    }
  }

  /**
   * Find package assignment by ID with related data
   */
  static async findById(assignmentId) {
    if (!assignmentId || !Number.isInteger(Number(assignmentId))) {
      throw new Error('Valid assignment ID is required');
    }

    const stmt = db.prepare(`
      SELECT 
        pa.*,
        p.name as packageName,
        p.sessionCount as packageSessionCount,
        p.packageType,
        p.validityDays,
        p.price as packagePrice,
        c.firstName || ' ' || c.lastName as clientName,
        c.email as clientEmail,
        c.status as clientStatus
      FROM package_assignments pa
      JOIN packages p ON pa.packageId = p.id
      JOIN clients c ON pa.clientId = c.id
      WHERE pa.id = ?
    `);
    
    const assignmentData = stmt.get(assignmentId);
    return assignmentData ? new PackageAssignment(assignmentData) : null;
  }

  /**
   * Search package assignments with filters
   */
  static async search(searchParams = {}) {
    const { error, value } = packageAssignmentValidationSchema.search.validate(searchParams);
    if (error) {
      throw new Error(`Search validation error: ${error.details[0].message}`);
    }

    let whereClause = '';
    let params = [];
    
    // Client filter
    if (value.clientId) {
      whereClause = 'WHERE pa.clientId = ?';
      params.push(value.clientId);
    }
    
    // Package filter
    if (value.packageId) {
      const packageWhere = whereClause ? ' AND ' : ' WHERE ';
      whereClause += `${packageWhere}pa.packageId = ?`;
      params.push(value.packageId);
    }
    
    // Status filter
    if (value.status !== 'all') {
      const statusWhere = whereClause ? ' AND ' : ' WHERE ';
      whereClause += `${statusWhere}pa.status = ?`;
      params.push(value.status);
    }
    
    // Expiring within days filter
    if (value.expiringWithinDays !== undefined) {
      const expiringWhere = whereClause ? ' AND ' : ' WHERE ';
      whereClause += `${expiringWhere}pa.expirationDate <= DATE('now', '+${value.expiringWithinDays} days') AND pa.status = 'active'`;
    }
    
    // Low sessions filter
    if (value.lowSessionsThreshold !== undefined) {
      const lowSessionsWhere = whereClause ? ' AND ' : ' WHERE ';
      whereClause += `${lowSessionsWhere}pa.sessionsRemaining <= ? AND pa.status = 'active'`;
      params.push(value.lowSessionsThreshold);
    }

    // Build complete query
    const baseQuery = `
      SELECT 
        pa.*,
        p.name as packageName,
        p.sessionCount as packageSessionCount,
        p.packageType,
        c.firstName || ' ' || c.lastName as clientName,
        c.email as clientEmail
      FROM package_assignments pa
      JOIN packages p ON pa.packageId = p.id
      JOIN clients c ON pa.clientId = c.id
    `;
    
    const orderBy = `ORDER BY pa.${value.sortBy} ${value.sortOrder}`;
    const limit = `LIMIT ? OFFSET ?`;
    
    const query = `${baseQuery} ${whereClause} ${orderBy} ${limit}`;
    params.push(value.limit, value.offset);

    // Get results
    const stmt = db.prepare(query);
    const assignments = stmt.all(...params);

    // Get total count for pagination
    const countQuery = `
      SELECT COUNT(*) as total 
      FROM package_assignments pa
      JOIN packages p ON pa.packageId = p.id
      JOIN clients c ON pa.clientId = c.id
      ${whereClause}
    `;
    const countStmt = db.prepare(countQuery);
    const countParams = params.slice(0, -2); // Remove limit and offset
    const { total } = countStmt.get(...countParams);

    return {
      assignments: assignments.map(data => new PackageAssignment(data)),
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
   * Get client's package assignments
   */
  static async getClientAssignments(clientId, includeInactive = false) {
    if (!clientId || !Number.isInteger(Number(clientId))) {
      throw new Error('Valid client ID is required');
    }

    const searchParams = { 
      clientId: clientId,
      status: includeInactive ? 'all' : 'active',
      limit: 100 // Get all assignments
    };

    const result = await PackageAssignment.search(searchParams);
    return result.assignments;
  }

  /**
   * Get assignments expiring soon
   */
  static async getExpiringAssignments(days = 30) {
    const result = await PackageAssignment.search({
      expiringWithinDays: days,
      limit: 100
    });

    return result.assignments;
  }

  /**
   * Get assignments with low session counts
   */
  static async getLowSessionAssignments(threshold = 3) {
    const result = await PackageAssignment.search({
      lowSessionsThreshold: threshold,
      limit: 100
    });

    return result.assignments;
  }

  /**
   * Update package assignment
   */
  static async update(assignmentId, updates) {
    if (!assignmentId || !Number.isInteger(Number(assignmentId))) {
      throw new Error('Valid assignment ID is required');
    }

    // Validate updates
    const { error, value } = packageAssignmentValidationSchema.update.validate(updates);
    if (error) {
      throw new Error(`Validation error: ${error.details[0].message}`);
    }

    // Check if assignment exists
    const existingAssignment = await PackageAssignment.findById(assignmentId);
    if (!existingAssignment) {
      throw new Error(`Package assignment with ID ${assignmentId} not found`);
    }

    // Validate sessions used doesn't exceed package session count
    if (value.sessionsUsed !== undefined) {
      if (value.sessionsUsed > existingAssignment.packageSessionCount) {
        throw new Error(`Sessions used (${value.sessionsUsed}) cannot exceed package session count (${existingAssignment.packageSessionCount})`);
      }
      
      // Recalculate remaining sessions
      value.sessionsRemaining = existingAssignment.packageSessionCount - value.sessionsUsed;
    }

    // Build update query dynamically
    const updateFields = Object.keys(value);
    const setClause = updateFields.map(field => `${field} = ?`).join(', ');
    const values = updateFields.map(field => value[field]);

    try {
      const stmt = db.prepare(`UPDATE package_assignments SET ${setClause} WHERE id = ?`);
      const result = stmt.run(...values, assignmentId);

      if (result.changes === 0) {
        throw new Error(`Failed to update package assignment with ID ${assignmentId}`);
      }

      // Return updated assignment
      return await PackageAssignment.findById(assignmentId);
    } catch (error) {
      throw new Error(`Database error: ${error.message}`);
    }
  }

  /**
   * Use a session (increment sessionsUsed)
   */
  static async useSession(assignmentId, notes = null) {
    const assignment = await PackageAssignment.findById(assignmentId);
    if (!assignment) {
      throw new Error(`Package assignment with ID ${assignmentId} not found`);
    }

    if (assignment.status !== 'active') {
      throw new Error('Cannot use sessions from inactive package assignments');
    }

    if (assignment.sessionsRemaining <= 0) {
      throw new Error('No sessions remaining in this package');
    }

    const newSessionsUsed = assignment.sessionsUsed + 1;
    const updates = { sessionsUsed: newSessionsUsed };
    
    if (notes) {
      updates.notes = notes;
    }

    return await PackageAssignment.update(assignmentId, updates);
  }

  /**
   * Refund/credit a session (decrement sessionsUsed)
   */
  static async refundSession(assignmentId, reason = null) {
    const assignment = await PackageAssignment.findById(assignmentId);
    if (!assignment) {
      throw new Error(`Package assignment with ID ${assignmentId} not found`);
    }

    if (assignment.sessionsUsed <= 0) {
      throw new Error('No sessions to refund in this package');
    }

    const newSessionsUsed = assignment.sessionsUsed - 1;
    const updates = { sessionsUsed: newSessionsUsed };
    
    if (reason) {
      updates.notes = `${assignment.notes || ''}\nSession refunded: ${reason}`.trim();
    }

    return await PackageAssignment.update(assignmentId, updates);
  }

  /**
   * Check and update expired assignments
   */
  static async updateExpiredAssignments() {
    const stmt = db.prepare(`
      UPDATE package_assignments 
      SET status = 'expired'
      WHERE status = 'active' 
        AND expirationDate <= DATE('now')
    `);
    
    const result = stmt.run();
    return result.changes;
  }

  /**
   * Check and update exhausted assignments
   */
  static async updateExhaustedAssignments() {
    const stmt = db.prepare(`
      UPDATE package_assignments 
      SET status = 'exhausted'
      WHERE status = 'active' 
        AND sessionsRemaining <= 0
    `);
    
    const result = stmt.run();
    return result.changes;
  }

  /**
   * Get package assignment analytics
   */
  static async getAnalytics(dateRange = {}) {
    const { startDate = '2023-01-01', endDate = new Date().toISOString().split('T')[0] } = dateRange;

    const stmt = db.prepare(`
      SELECT 
        COUNT(*) as totalAssignments,
        COUNT(CASE WHEN status = 'active' THEN 1 END) as activeAssignments,
        COUNT(CASE WHEN status = 'expired' THEN 1 END) as expiredAssignments,
        COUNT(CASE WHEN status = 'exhausted' THEN 1 END) as exhaustedAssignments,
        AVG(sessionsUsed) as avgSessionsUsed,
        SUM(CASE WHEN status = 'active' THEN sessionsRemaining ELSE 0 END) as totalActiveSessionsRemaining,
        AVG(CASE 
          WHEN status = 'exhausted' THEN 100 
          ELSE (sessionsUsed * 100.0 / (sessionsUsed + sessionsRemaining))
        END) as avgUtilizationRate
      FROM package_assignments pa
      JOIN packages p ON pa.packageId = p.id
      WHERE pa.purchaseDate BETWEEN ? AND ?
    `);

    const analytics = stmt.get(startDate, endDate);

    // Get revenue analytics
    const revenueStmt = db.prepare(`
      SELECT 
        SUM(p.price) as totalRevenue,
        AVG(p.price) as avgPackagePrice
      FROM package_assignments pa
      JOIN packages p ON pa.packageId = p.id
      WHERE pa.purchaseDate BETWEEN ? AND ?
    `);

    const revenue = revenueStmt.get(startDate, endDate);

    return {
      ...analytics,
      ...revenue,
      utilizationRate: Math.round(analytics.avgUtilizationRate || 0),
      period: { startDate, endDate }
    };
  }

  /**
   * Get renewal opportunities
   */
  static async getRenewalOpportunities(daysThreshold = 30, sessionsThreshold = 3) {
    const stmt = db.prepare(`
      SELECT 
        pa.*,
        p.name as packageName,
        p.sessionCount as packageSessionCount,
        c.firstName || ' ' || c.lastName as clientName,
        c.email as clientEmail,
        CASE 
          WHEN pa.expirationDate <= DATE('now', '+${daysThreshold} days') AND pa.sessionsRemaining > 0 
          THEN 'Expiring with sessions remaining'
          WHEN pa.sessionsRemaining <= ? 
          THEN 'Low session count'
          ELSE 'Standard renewal'
        END as renewalReason,
        CAST(julianday(pa.expirationDate) - julianday('now') AS INTEGER) as daysUntilExpiration
      FROM package_assignments pa
      JOIN packages p ON pa.packageId = p.id
      JOIN clients c ON pa.clientId = c.id
      WHERE pa.status = 'active'
        AND (
          pa.expirationDate <= DATE('now', '+${daysThreshold} days')
          OR pa.sessionsRemaining <= ?
        )
      ORDER BY daysUntilExpiration ASC, pa.sessionsRemaining ASC
    `);

    return stmt.all(sessionsThreshold, sessionsThreshold)
      .map(data => new PackageAssignment(data));
  }

  /**
   * Get package utilization trends
   */
  static async getUtilizationTrends(months = 6) {
    const stmt = db.prepare(`
      SELECT 
        strftime('%Y-%m', pa.purchaseDate) as month,
        p.name as packageName,
        COUNT(*) as assignmentCount,
        AVG(pa.sessionsUsed) as avgSessionsUsed,
        AVG(CASE 
          WHEN pa.status = 'exhausted' THEN 100 
          ELSE (pa.sessionsUsed * 100.0 / p.sessionCount)
        END) as avgUtilizationRate
      FROM package_assignments pa
      JOIN packages p ON pa.packageId = p.id
      WHERE pa.purchaseDate >= DATE('now', '-${months} months')
      GROUP BY strftime('%Y-%m', pa.purchaseDate), p.id
      ORDER BY month DESC, packageName
    `);

    return stmt.all();
  }

  /**
   * Instance methods
   */

  /**
   * Check if assignment is expired
   */
  isExpired() {
    if (!this.expirationDate) return false;
    return new Date(this.expirationDate) <= new Date();
  }

  /**
   * Check if assignment is exhausted
   */
  isExhausted() {
    return this.sessionsRemaining <= 0;
  }

  /**
   * Check if assignment is active and usable
   */
  isUsable() {
    return this.status === 'active' && !this.isExpired() && !this.isExhausted();
  }

  /**
   * Get days until expiration
   */
  getDaysUntilExpiration() {
    if (!this.expirationDate) return null;
    const today = new Date();
    const expiration = new Date(this.expirationDate);
    const timeDiff = expiration.getTime() - today.getTime();
    return Math.ceil(timeDiff / (1000 * 3600 * 24));
  }

  /**
   * Calculate utilization percentage
   */
  getUtilizationPercentage() {
    if (!this.packageSessionCount) return 0;
    return Math.round((this.sessionsUsed / this.packageSessionCount) * 100);
  }

  /**
   * Get remaining value (price per remaining session)
   */
  getRemainingValue() {
    if (!this.sessionsRemaining || this.sessionsRemaining <= 0) return 0;
    // This would need package price, which we'd need to fetch
    return null; // Placeholder - would calculate based on original package price
  }

  /**
   * Check if assignment needs renewal attention
   */
  needsRenewalAttention(daysThreshold = 30, sessionsThreshold = 3) {
    if (this.status !== 'active') return false;
    
    const daysUntilExpiration = this.getDaysUntilExpiration();
    const isExpiringSoon = daysUntilExpiration !== null && daysUntilExpiration <= daysThreshold;
    const hasLowSessions = this.sessionsRemaining <= sessionsThreshold;
    
    return isExpiringSoon || hasLowSessions;
  }

  /**
   * Instance method: Use a session
   */
  async useSession(notes = null) {
    return await PackageAssignment.useSession(this.id, notes);
  }

  /**
   * Instance method: Refund a session
   */
  async refundSession(reason = null) {
    return await PackageAssignment.refundSession(this.id, reason);
  }

  /**
   * Instance method: Save changes to database
   */
  async save() {
    if (this.id) {
      // Update existing assignment
      const updates = {
        sessionsUsed: this.sessionsUsed,
        status: this.status,
        notes: this.notes
      };
      
      const updated = await PackageAssignment.update(this.id, updates);
      Object.assign(this, updated);
      return this;
    } else {
      // Create new assignment
      const created = await PackageAssignment.create({
        clientId: this.clientId,
        packageId: this.packageId,
        purchaseDate: this.purchaseDate,
        sessionsUsed: this.sessionsUsed,
        notes: this.notes
      });
      
      Object.assign(this, created);
      return this;
    }
  }

  /**
   * Instance method: Convert to JSON with calculated fields
   */
  toJSON() {
    return {
      id: this.id,
      clientId: this.clientId,
      packageId: this.packageId,
      purchaseDate: this.purchaseDate,
      expirationDate: this.expirationDate,
      sessionsUsed: this.sessionsUsed,
      sessionsRemaining: this.sessionsRemaining,
      status: this.status,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      notes: this.notes,
      packageName: this.packageName,
      packageSessionCount: this.packageSessionCount,
      packageType: this.packageType,
      clientName: this.clientName,
      clientEmail: this.clientEmail,
      isExpired: this.isExpired(),
      isExhausted: this.isExhausted(),
      isUsable: this.isUsable(),
      daysUntilExpiration: this.getDaysUntilExpiration(),
      utilizationPercentage: this.getUtilizationPercentage(),
      needsRenewalAttention: this.needsRenewalAttention()
    };
  }
}

module.exports = {
  PackageAssignment,
  packageAssignmentValidationSchema
};