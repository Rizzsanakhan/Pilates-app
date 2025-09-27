/**
 * ClassEnrollment Model - Pilates Studio Management App
 * 
 * Purpose: Manages client enrollment in classes with capacity and waitlist handling
 * Handles: Enrollment tracking, waitlist management, status transitions, business rules
 * 
 * Generated: 2025-09-27
 */

const { db } = require('../database/connection');
const Joi = require('joi');

/**
 * ClassEnrollment validation schema using Joi
 */
const classEnrollmentValidationSchema = {
  enroll: Joi.object({
    clientId: Joi.number()
      .integer()
      .positive()
      .required()
      .messages({
        'number.base': 'Client ID must be a valid number',
        'number.positive': 'Client ID must be positive'
      }),
    
    classId: Joi.number()
      .integer()
      .positive()
      .required()
      .messages({
        'number.base': 'Class ID must be a valid number',
        'number.positive': 'Class ID must be positive'
      }),
    
    enrollmentDate: Joi.date()
      .iso()
      .default(() => new Date()),
    
    notes: Joi.string()
      .max(500)
      .allow('', null)
      .messages({
        'string.max': 'Notes cannot exceed 500 characters'
      }),
    
    paymentMethod: Joi.string()
      .valid('package', 'cash', 'credit', 'free', 'trial')
      .default('package'),
    
    paymentReference: Joi.string()
      .max(100)
      .allow('', null)
      .messages({
        'string.max': 'Payment reference cannot exceed 100 characters'
      }),
    
    autoWaitlist: Joi.boolean()
      .default(true)
  }),
  
  updateStatus: Joi.object({
    status: Joi.string()
      .valid('enrolled', 'waitlist', 'cancelled')
      .required(),
    
    reason: Joi.string()
      .max(200)
      .allow('', null)
      .messages({
        'string.max': 'Reason cannot exceed 200 characters'
      }),
    
    notifyClient: Joi.boolean()
      .default(true)
  }),
  
  search: Joi.object({
    clientId: Joi.number().integer().positive(),
    classId: Joi.number().integer().positive(),
    status: Joi.string().valid('enrolled', 'waitlist', 'cancelled', 'all').default('all'),
    enrollmentDate: Joi.date().iso(),
    dateRange: Joi.object({
      startDate: Joi.date().iso().required(),
      endDate: Joi.date().iso().required()
    }),
    paymentMethod: Joi.string().valid('package', 'cash', 'credit', 'free', 'trial', 'all').default('all'),
    limit: Joi.number().integer().min(1).max(100).default(20),
    offset: Joi.number().integer().min(0).default(0),
    sortBy: Joi.string().valid('enrollmentDate', 'status', 'clientName', 'className').default('enrollmentDate'),
    sortOrder: Joi.string().valid('ASC', 'DESC').default('DESC')
  }),
  
  bulkEnroll: Joi.object({
    clientIds: Joi.array()
      .items(Joi.number().integer().positive())
      .min(1)
      .max(50)
      .unique()
      .required()
      .messages({
        'array.min': 'At least one client ID is required',
        'array.max': 'Cannot enroll more than 50 clients at once',
        'array.unique': 'Duplicate client IDs are not allowed'
      }),
    
    classId: Joi.number()
      .integer()
      .positive()
      .required(),
    
    paymentMethod: Joi.string()
      .valid('package', 'cash', 'credit', 'free', 'trial')
      .default('package'),
    
    notes: Joi.string()
      .max(500)
      .allow('', null),
    
    autoWaitlist: Joi.boolean()
      .default(true)
  })
};

/**
 * ClassEnrollment Model
 */
class ClassEnrollment {
  constructor(data = {}) {
    this.id = data.id || null;
    this.clientId = data.clientId || null;
    this.classId = data.classId || null;
    this.status = data.status || 'enrolled';
    this.enrollmentDate = data.enrollmentDate || null;
    this.notes = data.notes || null;
    this.paymentMethod = data.paymentMethod || 'package';
    this.paymentReference = data.paymentReference || null;
    this.waitlistPosition = data.waitlistPosition || null;
    this.createdAt = data.createdAt || null;
    this.updatedAt = data.updatedAt || null;
    
    // Joined data
    this.clientName = data.clientName || null;
    this.className = data.className || null;
    this.classTime = data.classTime || null;
    this.trainerName = data.trainerName || null;
  }

  /**
   * Enroll client in class with business rule validation
   */
  static async enroll(enrollmentData) {
    // Validate input data
    const { error, value } = classEnrollmentValidationSchema.enroll.validate(enrollmentData);
    if (error) {
      throw new Error(`Validation error: ${error.details[0].message}`);
    }

    // Check if client exists and is active
    const clientStmt = db.prepare('SELECT id, firstName, lastName, isActive FROM clients WHERE id = ?');
    const client = clientStmt.get(value.clientId);
    if (!client) {
      throw new Error(`Client with ID ${value.clientId} not found`);
    }
    if (!client.isActive) {
      throw new Error('Cannot enroll inactive client');
    }

    // Check if class exists and is active
    const classStmt = db.prepare(`
      SELECT 
        c.id, c.name, c.maxCapacity, c.isActive, c.dayOfWeek, c.startTime, c.endTime,
        t.firstName || ' ' || t.lastName as trainerName,
        COALESCE(enrollment.currentEnrollment, 0) as currentEnrollment
      FROM classes c
      LEFT JOIN trainers t ON c.trainerId = t.id
      LEFT JOIN (
        SELECT classId, COUNT(*) as currentEnrollment 
        FROM class_enrollments 
        WHERE status = 'enrolled' 
        GROUP BY classId
      ) enrollment ON c.id = enrollment.classId
      WHERE c.id = ?
    `);
    const classInfo = classStmt.get(value.classId);
    if (!classInfo) {
      throw new Error(`Class with ID ${value.classId} not found`);
    }
    if (!classInfo.isActive) {
      throw new Error('Cannot enroll in inactive class');
    }

    // Check for existing enrollment
    const existingStmt = db.prepare(`
      SELECT id, status FROM class_enrollments 
      WHERE clientId = ? AND classId = ?
    `);
    const existing = existingStmt.get(value.clientId, value.classId);
    if (existing) {
      if (existing.status === 'enrolled') {
        throw new Error('Client is already enrolled in this class');
      }
      if (existing.status === 'waitlist') {
        throw new Error('Client is already on the waitlist for this class');
      }
      // If cancelled, we can re-enroll (will be handled below)
    }

    // Check if client has active package with remaining sessions (if payment method is package)
    if (value.paymentMethod === 'package') {
      const packageStmt = db.prepare(`
        SELECT pa.id, pa.sessionsRemaining, p.name as packageName
        FROM package_assignments pa
        JOIN packages p ON pa.packageId = p.id
        WHERE pa.clientId = ? AND pa.status = 'active' AND pa.sessionsRemaining > 0
        ORDER BY pa.expirationDate ASC
        LIMIT 1
      `);
      const activePackage = packageStmt.get(value.clientId);
      if (!activePackage) {
        throw new Error('Client has no active package with remaining sessions');
      }
      value.paymentReference = `Package Assignment ID: ${activePackage.id}`;
    }

    // Determine enrollment status (enrolled or waitlist)
    let enrollmentStatus = 'enrolled';
    let waitlistPosition = null;
    
    if (classInfo.currentEnrollment >= classInfo.maxCapacity) {
      if (!value.autoWaitlist) {
        throw new Error('Class is fully booked and auto-waitlist is disabled');
      }
      enrollmentStatus = 'waitlist';
      
      // Get next waitlist position
      const waitlistStmt = db.prepare(`
        SELECT COALESCE(MAX(waitlistPosition), 0) + 1 as nextPosition
        FROM class_enrollments 
        WHERE classId = ? AND status = 'waitlist'
      `);
      const { nextPosition } = waitlistStmt.get(value.classId);
      waitlistPosition = nextPosition;
    }

    try {
      // Begin transaction for enrollment
      const enrollStmt = db.prepare(`
        INSERT OR REPLACE INTO class_enrollments (
          clientId, classId, status, enrollmentDate, notes, 
          paymentMethod, paymentReference, waitlistPosition
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      
      const result = enrollStmt.run(
        value.clientId,
        value.classId,
        enrollmentStatus,
        value.enrollmentDate.toISOString().split('T')[0],
        value.notes || null,
        value.paymentMethod,
        value.paymentReference || null,
        waitlistPosition
      );

      // Deduct session from package if enrolled (not waitlisted) and payment method is package
      if (enrollmentStatus === 'enrolled' && value.paymentMethod === 'package') {
        const updatePackageStmt = db.prepare(`
          UPDATE package_assignments 
          SET sessionsRemaining = sessionsRemaining - 1
          WHERE clientId = ? AND status = 'active' AND sessionsRemaining > 0
          ORDER BY expirationDate ASC
          LIMIT 1
        `);
        updatePackageStmt.run(value.clientId);
      }

      // Return the created enrollment
      const enrollmentId = existing ? existing.id : result.lastInsertRowid;
      return await ClassEnrollment.findById(enrollmentId);
    } catch (error) {
      throw new Error(`Database error: ${error.message}`);
    }
  }

  /**
   * Bulk enroll multiple clients in a class
   */
  static async bulkEnroll(bulkData) {
    const { error, value } = classEnrollmentValidationSchema.bulkEnroll.validate(bulkData);
    if (error) {
      throw new Error(`Validation error: ${error.details[0].message}`);
    }

    const results = {
      successful: [],
      failed: [],
      totalProcessed: value.clientIds.length
    };

    // Process each client enrollment
    for (const clientId of value.clientIds) {
      try {
        const enrollment = await ClassEnrollment.enroll({
          clientId,
          classId: value.classId,
          paymentMethod: value.paymentMethod,
          notes: value.notes,
          autoWaitlist: value.autoWaitlist
        });
        
        results.successful.push({
          clientId,
          enrollmentId: enrollment.id,
          status: enrollment.status,
          waitlistPosition: enrollment.waitlistPosition
        });
      } catch (enrollError) {
        results.failed.push({
          clientId,
          error: enrollError.message
        });
      }
    }

    return results;
  }

  /**
   * Find enrollment by ID
   */
  static async findById(enrollmentId) {
    if (!enrollmentId || !Number.isInteger(Number(enrollmentId))) {
      throw new Error('Valid enrollment ID is required');
    }

    const stmt = db.prepare(`
      SELECT 
        ce.*,
        c.firstName || ' ' || c.lastName as clientName,
        cl.name as className,
        cl.dayOfWeek,
        cl.startTime || ' - ' || cl.endTime as classTime,
        t.firstName || ' ' || t.lastName as trainerName
      FROM class_enrollments ce
      JOIN clients c ON ce.clientId = c.id
      JOIN classes cl ON ce.classId = cl.id
      JOIN trainers t ON cl.trainerId = t.id
      WHERE ce.id = ?
    `);
    
    const enrollmentData = stmt.get(enrollmentId);
    
    if (!enrollmentData) {
      return null;
    }

    return new ClassEnrollment(enrollmentData);
  }

  /**
   * Search enrollments with filters
   */
  static async search(searchParams = {}) {
    const { error, value } = classEnrollmentValidationSchema.search.validate(searchParams);
    if (error) {
      throw new Error(`Search validation error: ${error.details[0].message}`);
    }

    let whereClause = 'WHERE 1=1';
    let params = [];
    
    // Client filter
    if (value.clientId) {
      whereClause += ' AND ce.clientId = ?';
      params.push(value.clientId);
    }
    
    // Class filter
    if (value.classId) {
      whereClause += ' AND ce.classId = ?';
      params.push(value.classId);
    }
    
    // Status filter
    if (value.status !== 'all') {
      whereClause += ' AND ce.status = ?';
      params.push(value.status);
    }
    
    // Payment method filter
    if (value.paymentMethod !== 'all') {
      whereClause += ' AND ce.paymentMethod = ?';
      params.push(value.paymentMethod);
    }
    
    // Specific enrollment date
    if (value.enrollmentDate) {
      whereClause += ' AND ce.enrollmentDate = ?';
      params.push(value.enrollmentDate.toISOString().split('T')[0]);
    }
    
    // Date range filter
    if (value.dateRange) {
      whereClause += ' AND ce.enrollmentDate BETWEEN ? AND ?';
      params.push(
        value.dateRange.startDate.toISOString().split('T')[0],
        value.dateRange.endDate.toISOString().split('T')[0]
      );
    }

    // Sort mapping
    let sortColumn = value.sortBy;
    if (value.sortBy === 'clientName') {
      sortColumn = 'c.firstName || \' \' || c.lastName';
    } else if (value.sortBy === 'className') {
      sortColumn = 'cl.name';
    } else {
      sortColumn = `ce.${value.sortBy}`;
    }

    // Build complete query
    const orderBy = `ORDER BY ${sortColumn} ${value.sortOrder}`;
    const limit = `LIMIT ? OFFSET ?`;
    
    const query = `
      SELECT 
        ce.*,
        c.firstName || ' ' || c.lastName as clientName,
        cl.name as className,
        cl.dayOfWeek,
        cl.startTime || ' - ' || cl.endTime as classTime,
        t.firstName || ' ' || t.lastName as trainerName
      FROM class_enrollments ce
      JOIN clients c ON ce.clientId = c.id
      JOIN classes cl ON ce.classId = cl.id
      JOIN trainers t ON cl.trainerId = t.id
      ${whereClause} 
      ${orderBy} 
      ${limit}
    `;
    
    params.push(value.limit, value.offset);

    // Get results
    const stmt = db.prepare(query);
    const enrollments = stmt.all(...params);

    // Get total count for pagination
    const countQuery = `
      SELECT COUNT(*) as total 
      FROM class_enrollments ce
      JOIN clients c ON ce.clientId = c.id
      JOIN classes cl ON ce.classId = cl.id
      ${whereClause}
    `;
    const countStmt = db.prepare(countQuery);
    const countParams = params.slice(0, -2); // Remove limit and offset
    const { total } = countStmt.get(...countParams);

    return {
      enrollments: enrollments.map(data => new ClassEnrollment(data)),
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
   * Update enrollment status with business rule validation
   */
  static async updateStatus(enrollmentId, statusData) {
    if (!enrollmentId || !Number.isInteger(Number(enrollmentId))) {
      throw new Error('Valid enrollment ID is required');
    }

    // Validate status data
    const { error, value } = classEnrollmentValidationSchema.updateStatus.validate(statusData);
    if (error) {
      throw new Error(`Validation error: ${error.details[0].message}`);
    }

    // Get current enrollment
    const current = await ClassEnrollment.findById(enrollmentId);
    if (!current) {
      throw new Error(`Enrollment with ID ${enrollmentId} not found`);
    }

    // Prevent redundant status changes
    if (current.status === value.status) {
      return current; // No change needed
    }

    // Get class capacity info for waitlist promotions
    const classStmt = db.prepare(`
      SELECT 
        c.id, c.maxCapacity, c.name,
        COALESCE(enrollment.currentEnrollment, 0) as currentEnrollment
      FROM classes c
      LEFT JOIN (
        SELECT classId, COUNT(*) as currentEnrollment 
        FROM class_enrollments 
        WHERE status = 'enrolled' 
        GROUP BY classId
      ) enrollment ON c.id = enrollment.classId
      WHERE c.id = ?
    `);
    const classInfo = classStmt.get(current.classId);

    try {
      // Handle different status transitions
      if (value.status === 'cancelled') {
        await ClassEnrollment.cancelEnrollment(enrollmentId, value.reason, value.notifyClient);
      } else if (value.status === 'enrolled' && current.status === 'waitlist') {
        // Promote from waitlist
        if (classInfo.currentEnrollment >= classInfo.maxCapacity) {
          throw new Error('Cannot promote from waitlist - class is still at capacity');
        }
        await ClassEnrollment.promoteFromWaitlist(enrollmentId);
      } else if (value.status === 'waitlist' && current.status === 'enrolled') {
        // Move to waitlist (unusual but possible)
        await ClassEnrollment.moveToWaitlist(enrollmentId, value.reason);
      } else {
        // Direct status update
        const updateStmt = db.prepare(`
          UPDATE class_enrollments 
          SET status = ?, notes = CASE WHEN ? IS NOT NULL THEN ? ELSE notes END
          WHERE id = ?
        `);
        updateStmt.run(value.status, value.reason, value.reason, enrollmentId);
      }

      // Return updated enrollment
      return await ClassEnrollment.findById(enrollmentId);
    } catch (error) {
      throw new Error(`Failed to update enrollment status: ${error.message}`);
    }
  }

  /**
   * Cancel enrollment with package session refund
   */
  static async cancelEnrollment(enrollmentId, reason = null, notifyClient = true) {
    const enrollment = await ClassEnrollment.findById(enrollmentId);
    if (!enrollment) {
      throw new Error(`Enrollment with ID ${enrollmentId} not found`);
    }

    if (enrollment.status === 'cancelled') {
      throw new Error('Enrollment is already cancelled');
    }

    // Refund package session if paid with package and currently enrolled
    if (enrollment.status === 'enrolled' && enrollment.paymentMethod === 'package') {
      const refundStmt = db.prepare(`
        UPDATE package_assignments 
        SET sessionsRemaining = sessionsRemaining + 1
        WHERE clientId = ? AND status = 'active'
        ORDER BY expirationDate DESC
        LIMIT 1
      `);
      refundStmt.run(enrollment.clientId);
    }

    // Update enrollment status
    const cancelStmt = db.prepare(`
      UPDATE class_enrollments 
      SET status = 'cancelled', notes = COALESCE(?, notes), waitlistPosition = NULL
      WHERE id = ?
    `);
    cancelStmt.run(reason, enrollmentId);

    // If this was an enrolled student, try to promote next waitlisted student
    if (enrollment.status === 'enrolled') {
      await ClassEnrollment.tryPromoteNextWaitlisted(enrollment.classId);
    }

    // Update waitlist positions if this was a waitlisted student
    if (enrollment.status === 'waitlist') {
      await ClassEnrollment.updateWaitlistPositions(enrollment.classId);
    }

    return await ClassEnrollment.findById(enrollmentId);
  }

  /**
   * Promote specific enrollment from waitlist
   */
  static async promoteFromWaitlist(enrollmentId) {
    const enrollment = await ClassEnrollment.findById(enrollmentId);
    if (!enrollment) {
      throw new Error(`Enrollment with ID ${enrollmentId} not found`);
    }

    if (enrollment.status !== 'waitlist') {
      throw new Error('Can only promote enrollments that are on waitlist');
    }

    // Check class capacity
    const classStmt = db.prepare(`
      SELECT 
        c.maxCapacity,
        COALESCE(enrollment.currentEnrollment, 0) as currentEnrollment
      FROM classes c
      LEFT JOIN (
        SELECT classId, COUNT(*) as currentEnrollment 
        FROM class_enrollments 
        WHERE status = 'enrolled' 
        GROUP BY classId
      ) enrollment ON c.id = enrollment.classId
      WHERE c.id = ?
    `);
    const classInfo = classStmt.get(enrollment.classId);
    
    if (classInfo.currentEnrollment >= classInfo.maxCapacity) {
      throw new Error('Cannot promote - class is at capacity');
    }

    // Deduct session from package if payment method is package
    if (enrollment.paymentMethod === 'package') {
      const packageDeductStmt = db.prepare(`
        UPDATE package_assignments 
        SET sessionsRemaining = sessionsRemaining - 1
        WHERE clientId = ? AND status = 'active' AND sessionsRemaining > 0
        ORDER BY expirationDate ASC
        LIMIT 1
      `);
      const result = packageDeductStmt.run(enrollment.clientId);
      
      if (result.changes === 0) {
        throw new Error('Client has no active package with remaining sessions');
      }
    }

    // Update enrollment to enrolled status
    const promoteStmt = db.prepare(`
      UPDATE class_enrollments 
      SET status = 'enrolled', waitlistPosition = NULL
      WHERE id = ?
    `);
    promoteStmt.run(enrollmentId);

    // Update waitlist positions for remaining waitlisted students
    await ClassEnrollment.updateWaitlistPositions(enrollment.classId);

    return await ClassEnrollment.findById(enrollmentId);
  }

  /**
   * Try to promote next waitlisted student automatically
   */
  static async tryPromoteNextWaitlisted(classId) {
    // Get next person on waitlist
    const nextStmt = db.prepare(`
      SELECT id FROM class_enrollments 
      WHERE classId = ? AND status = 'waitlist' 
      ORDER BY waitlistPosition ASC 
      LIMIT 1
    `);
    const next = nextStmt.get(classId);
    
    if (next) {
      try {
        await ClassEnrollment.promoteFromWaitlist(next.id);
        return true;
      } catch (error) {
        // Log error but don't throw - the cancellation should still succeed
        console.warn(`Failed to auto-promote waitlisted student: ${error.message}`);
        return false;
      }
    }
    
    return false;
  }

  /**
   * Move enrolled student to waitlist (unusual case)
   */
  static async moveToWaitlist(enrollmentId, reason = null) {
    const enrollment = await ClassEnrollment.findById(enrollmentId);
    if (!enrollment) {
      throw new Error(`Enrollment with ID ${enrollmentId} not found`);
    }

    if (enrollment.status !== 'enrolled') {
      throw new Error('Can only move enrolled students to waitlist');
    }

    // Refund package session
    if (enrollment.paymentMethod === 'package') {
      const refundStmt = db.prepare(`
        UPDATE package_assignments 
        SET sessionsRemaining = sessionsRemaining + 1
        WHERE clientId = ? AND status = 'active'
        ORDER BY expirationDate DESC
        LIMIT 1
      `);
      refundStmt.run(enrollment.clientId);
    }

    // Get next waitlist position
    const waitlistStmt = db.prepare(`
      SELECT COALESCE(MAX(waitlistPosition), 0) + 1 as nextPosition
      FROM class_enrollments 
      WHERE classId = ? AND status = 'waitlist'
    `);
    const { nextPosition } = waitlistStmt.get(enrollment.classId);

    // Update to waitlist status
    const moveStmt = db.prepare(`
      UPDATE class_enrollments 
      SET status = 'waitlist', waitlistPosition = ?, notes = COALESCE(?, notes)
      WHERE id = ?
    `);
    moveStmt.run(nextPosition, reason, enrollmentId);

    return await ClassEnrollment.findById(enrollmentId);
  }

  /**
   * Update waitlist positions after changes
   */
  static async updateWaitlistPositions(classId) {
    // Get all waitlisted enrollments ordered by creation date
    const waitlistStmt = db.prepare(`
      SELECT id FROM class_enrollments 
      WHERE classId = ? AND status = 'waitlist' 
      ORDER BY createdAt ASC
    `);
    const waitlisted = waitlistStmt.all(classId);

    // Update positions sequentially
    const updateStmt = db.prepare('UPDATE class_enrollments SET waitlistPosition = ? WHERE id = ?');
    
    waitlisted.forEach((enrollment, index) => {
      updateStmt.run(index + 1, enrollment.id);
    });
  }

  /**
   * Get waitlist for a class
   */
  static async getWaitlist(classId) {
    if (!classId || !Number.isInteger(Number(classId))) {
      throw new Error('Valid class ID is required');
    }

    const stmt = db.prepare(`
      SELECT 
        ce.*,
        c.firstName || ' ' || c.lastName as clientName,
        c.email as clientEmail,
        c.phone as clientPhone
      FROM class_enrollments ce
      JOIN clients c ON ce.clientId = c.id
      WHERE ce.classId = ? AND ce.status = 'waitlist'
      ORDER BY ce.waitlistPosition ASC
    `);
    
    const waitlist = stmt.all(classId);
    return waitlist.map(data => new ClassEnrollment(data));
  }

  /**
   * Get enrolled students for a class
   */
  static async getEnrolledStudents(classId) {
    if (!classId || !Number.isInteger(Number(classId))) {
      throw new Error('Valid class ID is required');
    }

    const stmt = db.prepare(`
      SELECT 
        ce.*,
        c.firstName || ' ' || c.lastName as clientName,
        c.email as clientEmail,
        c.phone as clientPhone
      FROM class_enrollments ce
      JOIN clients c ON ce.clientId = c.id
      WHERE ce.classId = ? AND ce.status = 'enrolled'
      ORDER BY ce.enrollmentDate ASC
    `);
    
    const enrolled = stmt.all(classId);
    return enrolled.map(data => new ClassEnrollment(data));
  }

  /**
   * Get enrollment statistics for a class
   */
  static async getClassEnrollmentStats(classId) {
    const statsStmt = db.prepare(`
      SELECT 
        COUNT(*) as totalEnrollments,
        COUNT(CASE WHEN status = 'enrolled' THEN 1 END) as enrolled,
        COUNT(CASE WHEN status = 'waitlist' THEN 1 END) as waitlisted,
        COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelled,
        COUNT(CASE WHEN paymentMethod = 'package' THEN 1 END) as packagePayments,
        COUNT(CASE WHEN paymentMethod = 'cash' THEN 1 END) as cashPayments,
        AVG(CASE WHEN enrollmentDate IS NOT NULL THEN 
          julianday('now') - julianday(enrollmentDate) 
        END) as averageDaysEnrolled
      FROM class_enrollments
      WHERE classId = ?
    `);

    const classStmt = db.prepare('SELECT name, maxCapacity FROM classes WHERE id = ?');
    
    const stats = statsStmt.get(classId);
    const classInfo = classStmt.get(classId);
    
    if (!classInfo) {
      throw new Error(`Class with ID ${classId} not found`);
    }

    return {
      className: classInfo.name,
      maxCapacity: classInfo.maxCapacity,
      ...stats,
      utilizationRate: classInfo.maxCapacity > 0 
        ? Math.round((stats.enrolled / classInfo.maxCapacity) * 100) 
        : 0,
      isFullyBooked: stats.enrolled >= classInfo.maxCapacity,
      hasWaitlist: stats.waitlisted > 0,
      averageDaysEnrolled: Math.round(stats.averageDaysEnrolled || 0)
    };
  }

  /**
   * Get client's enrollment history
   */
  static async getClientEnrollmentHistory(clientId, includeActive = true) {
    if (!clientId || !Number.isInteger(Number(clientId))) {
      throw new Error('Valid client ID is required');
    }

    let whereClause = 'WHERE ce.clientId = ?';
    let params = [clientId];
    
    if (!includeActive) {
      whereClause += ' AND ce.status = \'cancelled\'';
    }

    const stmt = db.prepare(`
      SELECT 
        ce.*,
        cl.name as className,
        cl.dayOfWeek,
        cl.startTime || ' - ' || cl.endTime as classTime,
        t.firstName || ' ' || t.lastName as trainerName
      FROM class_enrollments ce
      JOIN classes cl ON ce.classId = cl.id
      JOIN trainers t ON cl.trainerId = t.id
      ${whereClause}
      ORDER BY ce.enrollmentDate DESC
    `);
    
    const history = stmt.all(...params);
    return history.map(data => new ClassEnrollment(data));
  }

  /**
   * Business rule validations
   */

  /**
   * Check if client can enroll in class
   */
  static canClientEnroll(clientId, classId) {
    // Check existing enrollment
    const existingStmt = db.prepare(`
      SELECT status FROM class_enrollments 
      WHERE clientId = ? AND classId = ? AND status IN ('enrolled', 'waitlist')
    `);
    const existing = existingStmt.get(clientId, classId);
    
    return !existing; // Can enroll if no active enrollment exists
  }

  /**
   * Get enrollment conflicts (overlapping class times)
   */
  static getEnrollmentConflicts(clientId, classId) {
    const conflictStmt = db.prepare(`
      SELECT 
        cl.name as conflictingClass,
        cl.dayOfWeek,
        cl.startTime,
        cl.endTime
      FROM class_enrollments ce
      JOIN classes cl ON ce.classId = cl.id
      JOIN classes target ON target.id = ?
      WHERE ce.clientId = ? 
        AND ce.status = 'enrolled'
        AND cl.dayOfWeek = target.dayOfWeek
        AND NOT (cl.endTime <= target.startTime OR cl.startTime >= target.endTime)
    `);
    
    return conflictStmt.all(classId, clientId);
  }

  /**
   * Instance methods
   */

  /**
   * Check if enrollment is active
   */
  isActive() {
    return this.status === 'enrolled' || this.status === 'waitlist';
  }

  /**
   * Check if enrollment is waitlisted
   */
  isWaitlisted() {
    return this.status === 'waitlist';
  }

  /**
   * Check if enrollment is confirmed (enrolled)
   */
  isConfirmed() {
    return this.status === 'enrolled';
  }

  /**
   * Get days since enrollment
   */
  getDaysSinceEnrollment() {
    if (!this.enrollmentDate) return 0;
    
    const enrollDate = new Date(this.enrollmentDate);
    const today = new Date();
    const diffTime = Math.abs(today - enrollDate);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    return diffDays;
  }

  /**
   * Instance method: Cancel this enrollment
   */
  async cancel(reason = null) {
    return await ClassEnrollment.cancelEnrollment(this.id, reason);
  }

  /**
   * Instance method: Promote from waitlist
   */
  async promoteFromWaitlist() {
    return await ClassEnrollment.promoteFromWaitlist(this.id);
  }

  /**
   * Convert to JSON
   */
  toJSON() {
    return {
      id: this.id,
      clientId: this.clientId,
      clientName: this.clientName,
      classId: this.classId,
      className: this.className,
      classTime: this.classTime,
      trainerName: this.trainerName,
      status: this.status,
      enrollmentDate: this.enrollmentDate,
      notes: this.notes,
      paymentMethod: this.paymentMethod,
      paymentReference: this.paymentReference,
      waitlistPosition: this.waitlistPosition,
      isActive: this.isActive(),
      isWaitlisted: this.isWaitlisted(),
      isConfirmed: this.isConfirmed(),
      daysSinceEnrollment: this.getDaysSinceEnrollment(),
      createdAt: this.createdAt,
      updatedAt: this.updatedAt
    };
  }

  /**
   * Convert to public JSON (minimal info)
   */
  toPublicJSON() {
    return {
      id: this.id,
      className: this.className,
      classTime: this.classTime,
      trainerName: this.trainerName,
      status: this.status,
      enrollmentDate: this.enrollmentDate,
      waitlistPosition: this.waitlistPosition
    };
  }
}

module.exports = {
  ClassEnrollment,
  classEnrollmentValidationSchema
};