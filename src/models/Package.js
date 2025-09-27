/**
 * Package Model - Pilates Studio Management App
 * 
 * Purpose: Defines service offerings with session counts and pricing
 * Handles: Package types, pricing, session tracking, business rules
 * 
 * Generated: 2025-09-27
 */

const { db } = require('../database/connection');
const Joi = require('joi');

/**
 * Package validation schema using Joi
 */
const packageValidationSchema = {
  create: Joi.object({
    name: Joi.string()
      .min(3)
      .max(100)
      .required()
      .messages({
        'string.min': 'Package name must be at least 3 characters',
        'string.max': 'Package name cannot exceed 100 characters'
      }),
    
    description: Joi.string()
      .allow(null, ''),
    
    sessionCount: Joi.number()
      .integer()
      .min(1)
      .max(50)
      .required()
      .messages({
        'number.min': 'Session count must be at least 1',
        'number.max': 'Session count cannot exceed 50'
      }),
    
    validityDays: Joi.number()
      .integer()
      .min(30)
      .required()
      .messages({
        'number.min': 'Package validity must be at least 30 days'
      }),
    
    price: Joi.number()
      .positive()
      .precision(2)
      .required()
      .messages({
        'number.positive': 'Package price must be positive'
      }),
    
    packageType: Joi.string()
      .valid('group', 'personal', 'mixed')
      .required()
      .messages({
        'any.only': 'Package type must be group, personal, or mixed'
      }),
    
    isActive: Joi.boolean()
      .default(true)
  }),
  
  update: Joi.object({
    name: Joi.string()
      .min(3)
      .max(100),
    
    description: Joi.string()
      .allow(null, ''),
    
    sessionCount: Joi.number()
      .integer()
      .min(1)
      .max(50),
    
    validityDays: Joi.number()
      .integer()
      .min(30),
    
    price: Joi.number()
      .positive()
      .precision(2),
    
    packageType: Joi.string()
      .valid('group', 'personal', 'mixed'),
    
    isActive: Joi.boolean()
  }).min(1), // At least one field must be provided for updates
  
  search: Joi.object({
    packageType: Joi.string().valid('group', 'personal', 'mixed', 'all').default('all'),
    isActive: Joi.boolean().default(true),
    limit: Joi.number().integer().min(1).max(100).default(20),
    offset: Joi.number().integer().min(0).default(0),
    sortBy: Joi.string().valid('name', 'price', 'sessionCount', 'createdAt').default('name'),
    sortOrder: Joi.string().valid('ASC', 'DESC').default('ASC')
  })
};

/**
 * Package Model Class
 */
class Package {
  constructor(data = {}) {
    this.id = data.id || null;
    this.name = data.name || null;
    this.description = data.description || null;
    this.sessionCount = data.sessionCount || null;
    this.validityDays = data.validityDays || null;
    this.price = data.price || null;
    this.packageType = data.packageType || null;
    this.isActive = data.isActive !== undefined ? data.isActive : true;
    this.createdAt = data.createdAt || null;
    this.updatedAt = data.updatedAt || null;
  }

  /**
   * Create a new package
   */
  static async create(packageData) {
    // Validate input data
    const { error, value } = packageValidationSchema.create.validate(packageData);
    if (error) {
      throw new Error(`Validation error: ${error.details[0].message}`);
    }

    // Check for name uniqueness (within active packages)
    const existingPackage = await Package.findByName(value.name);
    if (existingPackage && existingPackage.isActive) {
      throw new Error(`Active package with name "${value.name}" already exists`);
    }

    try {
      const stmt = db.prepare(`
        INSERT INTO packages (
          name, description, sessionCount, validityDays, 
          price, packageType, isActive
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      
      const result = stmt.run(
        value.name,
        value.description || null,
        value.sessionCount,
        value.validityDays,
        value.price,
        value.packageType,
        value.isActive
      );

      // Return the created package
      return await Package.findById(result.lastInsertRowid);
    } catch (error) {
      throw new Error(`Database error: ${error.message}`);
    }
  }

  /**
   * Find package by ID
   */
  static async findById(packageId) {
    if (!packageId || !Number.isInteger(Number(packageId))) {
      throw new Error('Valid package ID is required');
    }

    const stmt = db.prepare('SELECT * FROM packages WHERE id = ?');
    const packageData = stmt.get(packageId);
    
    return packageData ? new Package(packageData) : null;
  }

  /**
   * Find package by name
   */
  static async findByName(name) {
    if (!name) {
      throw new Error('Package name is required');
    }

    const stmt = db.prepare('SELECT * FROM packages WHERE name = ? COLLATE NOCASE');
    const packageData = stmt.get(name.trim());
    
    return packageData ? new Package(packageData) : null;
  }

  /**
   * Get all packages with filters
   */
  static async getAll(searchParams = {}) {
    const { error, value } = packageValidationSchema.search.validate(searchParams);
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
    
    // Package type filter
    if (value.packageType !== 'all') {
      const typeWhere = whereClause ? ' AND ' : ' WHERE ';
      whereClause += `${typeWhere}packageType = ?`;
      params.push(value.packageType);
    }

    // Build complete query
    const orderBy = `ORDER BY ${value.sortBy} ${value.sortOrder}`;
    const limit = `LIMIT ? OFFSET ?`;
    
    const query = `SELECT * FROM packages ${whereClause} ${orderBy} ${limit}`;
    params.push(value.limit, value.offset);

    // Get results
    const stmt = db.prepare(query);
    const packages = stmt.all(...params);

    // Get total count for pagination
    const countQuery = `SELECT COUNT(*) as total FROM packages ${whereClause}`;
    const countStmt = db.prepare(countQuery);
    const countParams = params.slice(0, -2); // Remove limit and offset
    const { total } = countStmt.get(...countParams);

    return {
      packages: packages.map(data => new Package(data)),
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
   * Get only active packages (common use case)
   */
  static async getActivePackages() {
    const result = await Package.getAll({ isActive: true });
    return result.packages;
  }

  /**
   * Update package information
   */
  static async update(packageId, updates) {
    if (!packageId || !Number.isInteger(Number(packageId))) {
      throw new Error('Valid package ID is required');
    }

    // Validate updates
    const { error, value } = packageValidationSchema.update.validate(updates);
    if (error) {
      throw new Error(`Validation error: ${error.details[0].message}`);
    }

    // Check if package exists
    const existingPackage = await Package.findById(packageId);
    if (!existingPackage) {
      throw new Error(`Package with ID ${packageId} not found`);
    }

    // Check name uniqueness if name is being updated
    if (value.name && value.name !== existingPackage.name) {
      const nameExists = await Package.findByName(value.name);
      if (nameExists && nameExists.isActive) {
        throw new Error(`Package name "${value.name}" is already in use by another active package`);
      }
    }

    // Build update query dynamically
    const updateFields = Object.keys(value);
    const setClause = updateFields.map(field => `${field} = ?`).join(', ');
    const values = updateFields.map(field => value[field]);

    try {
      const stmt = db.prepare(`UPDATE packages SET ${setClause} WHERE id = ?`);
      const result = stmt.run(...values, packageId);

      if (result.changes === 0) {
        throw new Error(`Failed to update package with ID ${packageId}`);
      }

      // Return updated package
      return await Package.findById(packageId);
    } catch (error) {
      throw new Error(`Database error: ${error.message}`);
    }
  }

  /**
   * Deactivate package (soft delete)
   */
  static async deactivate(packageId) {
    if (!packageId || !Number.isInteger(Number(packageId))) {
      throw new Error('Valid package ID is required');
    }

    const packageData = await Package.findById(packageId);
    if (!packageData) {
      throw new Error(`Package with ID ${packageId} not found`);
    }

    if (!packageData.isActive) {
      throw new Error('Package is already inactive');
    }

    // Check for active assignments
    const activeAssignments = Package.getActiveAssignments(packageId);
    if (activeAssignments.length > 0) {
      throw new Error('Cannot deactivate package with active assignments');
    }

    return await Package.update(packageId, { isActive: false });
  }

  /**
   * Activate package
   */
  static async activate(packageId) {
    if (!packageId || !Number.isInteger(Number(packageId))) {
      throw new Error('Valid package ID is required');
    }

    const packageData = await Package.findById(packageId);
    if (!packageData) {
      throw new Error(`Package with ID ${packageId} not found`);
    }

    if (packageData.isActive) {
      throw new Error('Package is already active');
    }

    return await Package.update(packageId, { isActive: true });
  }

  /**
   * Get package assignments
   */
  static getPackageAssignments(packageId, includeInactive = false) {
    let whereClause = 'WHERE packageId = ?';
    let params = [packageId];
    
    if (!includeInactive) {
      whereClause += " AND status = 'active'";
    }

    const stmt = db.prepare(`
      SELECT 
        pa.*,
        c.firstName,
        c.lastName,
        c.email,
        c.status as clientStatus
      FROM package_assignments pa
      JOIN clients c ON pa.clientId = c.id
      ${whereClause}
      ORDER BY pa.purchaseDate DESC
    `);
    
    return stmt.all(...params);
  }

  /**
   * Get active package assignments
   */
  static getActiveAssignments(packageId) {
    return Package.getPackageAssignments(packageId, false);
  }

  /**
   * Calculate package value metrics
   */
  static async getPackageMetrics(packageId) {
    const assignments = Package.getPackageAssignments(packageId, true);
    const totalAssignments = assignments.length;
    const activeAssignments = assignments.filter(a => a.status === 'active').length;
    const expiredAssignments = assignments.filter(a => a.status === 'expired').length;
    const exhaustedAssignments = assignments.filter(a => a.status === 'exhausted').length;

    // Calculate utilization rate
    const totalSessions = assignments.reduce((sum, a) => sum + a.sessionsUsed, 0);
    const totalPossibleSessions = totalAssignments * (await Package.findById(packageId)).sessionCount;
    const utilizationRate = totalPossibleSessions > 0 ? 
      Math.round((totalSessions / totalPossibleSessions) * 100) : 0;

    // Calculate revenue
    const packageData = await Package.findById(packageId);
    const totalRevenue = totalAssignments * packageData.price;

    return {
      totalAssignments,
      activeAssignments,
      expiredAssignments,
      exhaustedAssignments,
      utilizationRate,
      totalRevenue,
      averageSessionsUsed: totalAssignments > 0 ? Math.round(totalSessions / totalAssignments) : 0
    };
  }

  /**
   * Get package popularity statistics
   */
  static async getPopularityStats() {
    const stmt = db.prepare(`
      SELECT 
        p.id,
        p.name,
        p.packageType,
        p.price,
        p.sessionCount,
        COUNT(pa.id) as totalAssignments,
        COUNT(CASE WHEN pa.status = 'active' THEN 1 END) as activeAssignments,
        AVG(pa.sessionsUsed) as avgSessionsUsed,
        SUM(p.price) as totalRevenue
      FROM packages p
      LEFT JOIN package_assignments pa ON p.id = pa.packageId
      WHERE p.isActive = 1
      GROUP BY p.id
      ORDER BY totalAssignments DESC
    `);
    
    return stmt.all();
  }

  /**
   * Calculate pricing recommendations
   */
  static async getPricingAnalysis() {
    const stmt = db.prepare(`
      SELECT 
        packageType,
        AVG(price) as avgPrice,
        MIN(price) as minPrice,
        MAX(price) as maxPrice,
        AVG(sessionCount) as avgSessions,
        AVG(price / sessionCount) as avgPricePerSession
      FROM packages 
      WHERE isActive = 1
      GROUP BY packageType
    `);
    
    return stmt.all();
  }

  /**
   * Business rule validations
   */
  static validatePackageCompatibility(packageType, classType) {
    if (packageType === 'mixed') {
      return true; // Mixed packages work with any class type
    }
    
    return packageType === classType;
  }

  /**
   * Calculate expiration date from purchase
   */
  static calculateExpirationDate(purchaseDate, validityDays) {
    const purchase = new Date(purchaseDate);
    const expiration = new Date(purchase);
    expiration.setDate(purchase.getDate() + validityDays);
    return expiration.toISOString().split('T')[0]; // Return YYYY-MM-DD format
  }

  /**
   * Get recommended packages for a client based on usage pattern
   */
  static async getRecommendedPackages(clientUsagePattern = {}) {
    const { 
      weeklyFrequency = 2, 
      preferredClassType = 'group',
      priceRange = { min: 0, max: 1000 }
    } = clientUsagePattern;

    // Calculate recommended session count (weekly frequency * 4-6 weeks)
    const recommendedSessions = weeklyFrequency * 5; // 5 weeks buffer

    const stmt = db.prepare(`
      SELECT *
      FROM packages
      WHERE isActive = 1
        AND (packageType = ? OR packageType = 'mixed')
        AND sessionCount >= ?
        AND sessionCount <= ?
        AND price BETWEEN ? AND ?
      ORDER BY 
        ABS(sessionCount - ?) ASC,  -- Closest to recommended session count
        (price / sessionCount) ASC  -- Best value per session
      LIMIT 3
    `);
    
    const maxSessions = Math.min(recommendedSessions * 1.5, 50);
    
    return stmt.all(
      preferredClassType,
      Math.max(recommendedSessions * 0.7, 1), // Min sessions (30% buffer)
      maxSessions,
      priceRange.min,
      priceRange.max,
      recommendedSessions
    ).map(data => new Package(data));
  }

  /**
   * Instance methods
   */

  /**
   * Calculate price per session
   */
  getPricePerSession() {
    if (!this.price || !this.sessionCount) return 0;
    return Math.round((this.price / this.sessionCount) * 100) / 100;
  }

  /**
   * Check if package is compatible with class type
   */
  isCompatibleWith(classType) {
    return Package.validatePackageCompatibility(this.packageType, classType);
  }

  /**
   * Get value rating (sessions per dollar)
   */
  getValueRating() {
    if (!this.price) return 0;
    return Math.round((this.sessionCount / this.price) * 100) / 100;
  }

  /**
   * Check if package is good value compared to single sessions
   */
  async isBetterValueThan(singleSessionPrice) {
    const pricePerSession = this.getPricePerSession();
    const savings = singleSessionPrice - pricePerSession;
    const savingsPercentage = Math.round((savings / singleSessionPrice) * 100);
    
    return {
      isBetterValue: savings > 0,
      savings: Math.max(0, savings),
      savingsPercentage: Math.max(0, savingsPercentage),
      totalSavings: Math.max(0, savings * this.sessionCount)
    };
  }

  /**
   * Instance method: Save changes to database
   */
  async save() {
    if (this.id) {
      // Update existing package
      const updates = {
        name: this.name,
        description: this.description,
        sessionCount: this.sessionCount,
        validityDays: this.validityDays,
        price: this.price,
        packageType: this.packageType,
        isActive: this.isActive
      };
      
      const updated = await Package.update(this.id, updates);
      Object.assign(this, updated);
      return this;
    } else {
      // Create new package
      const created = await Package.create({
        name: this.name,
        description: this.description,
        sessionCount: this.sessionCount,
        validityDays: this.validityDays,
        price: this.price,
        packageType: this.packageType,
        isActive: this.isActive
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
      name: this.name,
      description: this.description,
      sessionCount: this.sessionCount,
      validityDays: this.validityDays,
      price: this.price,
      packageType: this.packageType,
      isActive: this.isActive,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      pricePerSession: this.getPricePerSession(),
      valueRating: this.getValueRating()
    };
  }

  /**
   * Instance method: Convert to client-facing JSON (hide internal details)
   */
  toPublicJSON() {
    return {
      id: this.id,
      name: this.name,
      description: this.description,
      sessionCount: this.sessionCount,
      validityDays: this.validityDays,
      price: this.price,
      packageType: this.packageType,
      pricePerSession: this.getPricePerSession()
    };
  }
}

module.exports = {
  Package,
  packageValidationSchema
};