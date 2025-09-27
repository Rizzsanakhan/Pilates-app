/**
 * Class Model - Pilates Studio Management App
 * 
 * Purpose: Represents scheduled Pilates classes with capacity and time constraints
 * Handles: Scheduling, capacity management, enrollment tracking, business rule enforcement
 * 
 * Generated: 2025-09-27
 */

const { db } = require('../database/connection');
const Joi = require('joi');

/**
 * Class validation schema using Joi
 */
const classValidationSchema = {
  create: Joi.object({
    name: Joi.string()
      .min(3)
      .max(100)
      .pattern(/^[A-Za-z0-9\s\-':.()]+$/) // Letters, numbers, spaces, common punctuation
      .required()
      .messages({
        'string.pattern.base': 'Class name can only contain letters, numbers, spaces, and common punctuation',
        'string.min': 'Class name must be at least 3 characters',
        'string.max': 'Class name cannot exceed 100 characters'
      }),
    
    description: Joi.string()
      .max(500)
      .allow('', null)
      .messages({
        'string.max': 'Description cannot exceed 500 characters'
      }),
    
    trainerId: Joi.number()
      .integer()
      .positive()
      .required()
      .messages({
        'number.base': 'Trainer ID must be a valid number',
        'number.positive': 'Trainer ID must be positive'
      }),
    
    dayOfWeek: Joi.number()
      .integer()
      .min(0)
      .max(6)
      .required()
      .messages({
        'number.min': 'Day of week must be between 0 (Sunday) and 6 (Saturday)',
        'number.max': 'Day of week must be between 0 (Sunday) and 6 (Saturday)'
      }),
    
    startTime: Joi.string()
      .pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/)
      .required()
      .messages({
        'string.pattern.base': 'Start time must be in HH:MM format (24-hour)'
      }),
    
    endTime: Joi.string()
      .pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/)
      .required()
      .messages({
        'string.pattern.base': 'End time must be in HH:MM format (24-hour)'
      }),
    
    maxCapacity: Joi.number()
      .integer()
      .min(1)
      .max(6)
      .required()
      .messages({
        'number.min': 'Class capacity must be at least 1',
        'number.max': 'Class capacity cannot exceed 6 (studio constitution limit)'
      }),
    
    level: Joi.string()
      .valid('beginner', 'intermediate', 'advanced', 'all-levels')
      .required(),
    
    classType: Joi.string()
      .valid('mat_pilates', 'reformer', 'tower', 'chair', 'mixed', 'specialty')
      .required(),
    
    price: Joi.number()
      .precision(2)
      .min(0)
      .allow(null)
      .messages({
        'number.min': 'Price cannot be negative'
      }),
    
    shift: Joi.string()
      .valid('morning', 'afternoon', 'evening')
      .required(),
    
    isActive: Joi.boolean()
      .default(true)
  }),
  
  update: Joi.object({
    name: Joi.string()
      .min(3)
      .max(100)
      .pattern(/^[A-Za-z0-9\s\-':.()]+$/),
    
    description: Joi.string()
      .max(500)
      .allow('', null),
    
    trainerId: Joi.number()
      .integer()
      .positive(),
    
    dayOfWeek: Joi.number()
      .integer()
      .min(0)
      .max(6),
    
    startTime: Joi.string()
      .pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/),
    
    endTime: Joi.string()
      .pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/),
    
    maxCapacity: Joi.number()
      .integer()
      .min(1)
      .max(6),
    
    level: Joi.string()
      .valid('beginner', 'intermediate', 'advanced', 'all-levels'),
    
    classType: Joi.string()
      .valid('mat_pilates', 'reformer', 'tower', 'chair', 'mixed', 'specialty'),
    
    price: Joi.number()
      .precision(2)
      .min(0)
      .allow(null),
    
    shift: Joi.string()
      .valid('morning', 'afternoon', 'evening'),
    
    isActive: Joi.boolean()
  }).min(1),
  
  search: Joi.object({
    query: Joi.string().allow(''),
    trainerId: Joi.number().integer().positive(),
    dayOfWeek: Joi.number().integer().min(0).max(6),
    level: Joi.string().valid('beginner', 'intermediate', 'advanced', 'all-levels', 'all').default('all'),
    classType: Joi.string().valid('mat_pilates', 'reformer', 'tower', 'chair', 'mixed', 'specialty', 'all').default('all'),
    shift: Joi.string().valid('morning', 'afternoon', 'evening', 'all').default('all'),
    hasCapacity: Joi.boolean(),
    isActive: Joi.boolean().default(true),
    startDate: Joi.date().iso(),
    endDate: Joi.date().iso(),
    limit: Joi.number().integer().min(1).max(100).default(20),
    offset: Joi.number().integer().min(0).default(0),
    sortBy: Joi.string().valid('name', 'dayOfWeek', 'startTime', 'currentEnrollment', 'createdAt').default('dayOfWeek'),
    sortOrder: Joi.string().valid('ASC', 'DESC').default('ASC')
  }),
  
  schedule: Joi.object({
    startDate: Joi.date().iso().required(),
    endDate: Joi.date().iso().required(),
    trainerId: Joi.number().integer().positive(),
    includeInactive: Joi.boolean().default(false)
  })
};

/**
 * Class Model
 */
class Class {
  constructor(data = {}) {
    this.id = data.id || null;
    this.name = data.name || null;
    this.description = data.description || null;
    this.trainerId = data.trainerId || null;
    this.dayOfWeek = data.dayOfWeek || null;
    this.startTime = data.startTime || null;
    this.endTime = data.endTime || null;
    this.maxCapacity = data.maxCapacity || null;
    this.currentEnrollment = data.currentEnrollment || 0;
    this.level = data.level || null;
    this.classType = data.classType || null;
    this.price = data.price || null;
    this.shift = data.shift || null;
    this.isActive = data.isActive !== undefined ? data.isActive : true;
    this.createdAt = data.createdAt || null;
    this.updatedAt = data.updatedAt || null;
  }

  /**
   * Create a new class with business rule validation
   */
  static async create(classData) {
    // Validate input data
    const { error, value } = classValidationSchema.create.validate(classData);
    if (error) {
      throw new Error(`Validation error: ${error.details[0].message}`);
    }

    // Validate time constraints
    if (!Class.isValidTimeSlot(value.startTime, value.endTime)) {
      throw new Error('End time must be after start time and classes cannot exceed 2 hours');
    }

    // Validate shift assignment based on time
    const expectedShift = Class.getShiftFromTime(value.startTime);
    if (value.shift !== expectedShift) {
      throw new Error(`Time ${value.startTime} should be assigned to ${expectedShift} shift, not ${value.shift}`);
    }

    // Check trainer exists and is active
    const trainerStmt = db.prepare('SELECT id, isActive, specializations FROM trainers WHERE id = ?');
    const trainer = trainerStmt.get(value.trainerId);
    if (!trainer) {
      throw new Error(`Trainer with ID ${value.trainerId} not found`);
    }
    if (!trainer.isActive) {
      throw new Error('Cannot assign class to inactive trainer');
    }

    // Validate trainer specialization compatibility
    if (!Class.isTrainerCompatible(trainer, value.level, value.classType)) {
      throw new Error('Trainer specializations do not match class requirements');
    }

    // Check time slot conflicts for trainer
    if (Class.hasTimeConflict(value.trainerId, value.dayOfWeek, value.startTime, value.endTime)) {
      throw new Error('Trainer already has a class scheduled during this time slot');
    }

    // Validate studio constitution: max 6 classes per shift per day
    if (!Class.canAddClassToShift(value.dayOfWeek, value.shift)) {
      throw new Error('Studio constitution limit: Maximum 6 classes per shift has been reached');
    }

    // Check for duplicate class names for same trainer/day/time
    const duplicateStmt = db.prepare(`
      SELECT id FROM classes 
      WHERE name = ? AND trainerId = ? AND dayOfWeek = ? AND startTime = ? AND isActive = 1
    `);
    const duplicate = duplicateStmt.get(value.name, value.trainerId, value.dayOfWeek, value.startTime);
    if (duplicate) {
      throw new Error('Class with this name already exists for this trainer at this time');
    }

    try {
      const stmt = db.prepare(`
        INSERT INTO classes (
          name, description, trainerId, dayOfWeek, startTime, endTime,
          maxCapacity, level, classType, price, shift, isActive
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      
      const result = stmt.run(
        value.name,
        value.description || null,
        value.trainerId,
        value.dayOfWeek,
        value.startTime,
        value.endTime,
        value.maxCapacity,
        value.level,
        value.classType,
        value.price || null,
        value.shift,
        value.isActive
      );

      // Return the created class with current enrollment
      return await Class.findById(result.lastInsertRowid);
    } catch (error) {
      throw new Error(`Database error: ${error.message}`);
    }
  }

  /**
   * Find class by ID
   */
  static async findById(classId) {
    if (!classId || !Number.isInteger(Number(classId))) {
      throw new Error('Valid class ID is required');
    }

    const stmt = db.prepare(`
      SELECT 
        c.*,
        COALESCE(enrollment.currentEnrollment, 0) as currentEnrollment,
        t.firstName || ' ' || t.lastName as trainerName
      FROM classes c
      LEFT JOIN (
        SELECT classId, COUNT(*) as currentEnrollment 
        FROM class_enrollments 
        WHERE status = 'enrolled' 
        GROUP BY classId
      ) enrollment ON c.id = enrollment.classId
      LEFT JOIN trainers t ON c.trainerId = t.id
      WHERE c.id = ?
    `);
    
    const classData = stmt.get(classId);
    
    if (!classData) {
      return null;
    }

    return new Class(classData);
  }

  /**
   * Search classes with filters and pagination
   */
  static async search(searchParams = {}) {
    const { error, value } = classValidationSchema.search.validate(searchParams);
    if (error) {
      throw new Error(`Search validation error: ${error.details[0].message}`);
    }

    let whereClause = '';
    let params = [];
    
    // Active filter
    if (value.isActive !== undefined) {
      whereClause = 'WHERE c.isActive = ?';
      params.push(value.isActive ? 1 : 0);
    }
    
    // Text search across name and description
    if (value.query) {
      const searchWhere = whereClause ? ' AND ' : ' WHERE ';
      whereClause += `${searchWhere}(c.name LIKE ? OR c.description LIKE ?)`;
      const searchTerm = `%${value.query}%`;
      params.push(searchTerm, searchTerm);
    }
    
    // Trainer filter
    if (value.trainerId) {
      const trainerWhere = whereClause ? ' AND ' : ' WHERE ';
      whereClause += `${trainerWhere}c.trainerId = ?`;
      params.push(value.trainerId);
    }
    
    // Day of week filter
    if (value.dayOfWeek !== undefined) {
      const dayWhere = whereClause ? ' AND ' : ' WHERE ';
      whereClause += `${dayWhere}c.dayOfWeek = ?`;
      params.push(value.dayOfWeek);
    }
    
    // Level filter
    if (value.level !== 'all') {
      const levelWhere = whereClause ? ' AND ' : ' WHERE ';
      whereClause += `${levelWhere}c.level = ?`;
      params.push(value.level);
    }
    
    // Class type filter
    if (value.classType !== 'all') {
      const typeWhere = whereClause ? ' AND ' : ' WHERE ';
      whereClause += `${typeWhere}c.classType = ?`;
      params.push(value.classType);
    }
    
    // Shift filter
    if (value.shift !== 'all') {
      const shiftWhere = whereClause ? ' AND ' : ' WHERE ';
      whereClause += `${shiftWhere}c.shift = ?`;
      params.push(value.shift);
    }
    
    // Capacity filter (classes with available spots)
    if (value.hasCapacity === true) {
      const capacityWhere = whereClause ? ' AND ' : ' WHERE ';
      whereClause += `${capacityWhere}COALESCE(enrollment.currentEnrollment, 0) < c.maxCapacity`;
    } else if (value.hasCapacity === false) {
      const capacityWhere = whereClause ? ' AND ' : ' WHERE ';
      whereClause += `${capacityWhere}COALESCE(enrollment.currentEnrollment, 0) >= c.maxCapacity`;
    }

    // Date range filter (for specific weeks or periods)
    if (value.startDate || value.endDate) {
      // This would typically join with actual class instances/sessions
      // For now, we're working with recurring class templates
    }

    // Sort mapping for column aliases
    let sortColumn = value.sortBy;
    if (value.sortBy === 'currentEnrollment') {
      sortColumn = 'COALESCE(enrollment.currentEnrollment, 0)';
    } else {
      sortColumn = `c.${value.sortBy}`;
    }

    // Build complete query
    const orderBy = `ORDER BY ${sortColumn} ${value.sortOrder}`;
    if (value.sortBy === 'dayOfWeek') {
      orderBy += `, c.startTime ASC`; // Secondary sort by time for same day
    }
    
    const limit = `LIMIT ? OFFSET ?`;
    
    const query = `
      SELECT 
        c.*,
        COALESCE(enrollment.currentEnrollment, 0) as currentEnrollment,
        (c.maxCapacity - COALESCE(enrollment.currentEnrollment, 0)) as availableSpots,
        t.firstName || ' ' || t.lastName as trainerName
      FROM classes c
      LEFT JOIN (
        SELECT classId, COUNT(*) as currentEnrollment 
        FROM class_enrollments 
        WHERE status = 'enrolled' 
        GROUP BY classId
      ) enrollment ON c.id = enrollment.classId
      LEFT JOIN trainers t ON c.trainerId = t.id
      ${whereClause} 
      ${orderBy} 
      ${limit}
    `;
    
    params.push(value.limit, value.offset);

    // Get results
    const stmt = db.prepare(query);
    const classes = stmt.all(...params);

    // Get total count for pagination
    const countQuery = `
      SELECT COUNT(*) as total 
      FROM classes c
      LEFT JOIN (
        SELECT classId, COUNT(*) as currentEnrollment 
        FROM class_enrollments 
        WHERE status = 'enrolled' 
        GROUP BY classId
      ) enrollment ON c.id = enrollment.classId
      ${whereClause}
    `;
    const countStmt = db.prepare(countQuery);
    const countParams = params.slice(0, -2); // Remove limit and offset
    const { total } = countStmt.get(...countParams);

    return {
      classes: classes.map(data => new Class(data)),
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
   * Get weekly schedule with all classes
   */
  static async getWeeklySchedule(scheduleParams = {}) {
    const { error, value } = classValidationSchema.schedule.validate(scheduleParams);
    if (error) {
      throw new Error(`Schedule validation error: ${error.details[0].message}`);
    }

    let whereClause = 'WHERE c.isActive = 1';
    let params = [];
    
    if (!value.includeInactive) {
      // Already included above
    } else {
      whereClause = 'WHERE 1=1'; // Include all classes
    }
    
    if (value.trainerId) {
      whereClause += ' AND c.trainerId = ?';
      params.push(value.trainerId);
    }

    const stmt = db.prepare(`
      SELECT 
        c.*,
        COALESCE(enrollment.currentEnrollment, 0) as currentEnrollment,
        (c.maxCapacity - COALESCE(enrollment.currentEnrollment, 0)) as availableSpots,
        t.firstName || ' ' || t.lastName as trainerName
      FROM classes c
      LEFT JOIN (
        SELECT classId, COUNT(*) as currentEnrollment 
        FROM class_enrollments 
        WHERE status = 'enrolled' 
        GROUP BY classId
      ) enrollment ON c.id = enrollment.classId
      LEFT JOIN trainers t ON c.trainerId = t.id
      ${whereClause}
      ORDER BY c.dayOfWeek, c.startTime
    `);
    
    const classes = stmt.all(...params);

    // Group by day of week and shift
    const schedule = {};
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    
    for (let day = 0; day < 7; day++) {
      const dayName = dayNames[day];
      schedule[dayName] = {
        morning: classes.filter(c => c.dayOfWeek === day && c.shift === 'morning'),
        afternoon: classes.filter(c => c.dayOfWeek === day && c.shift === 'afternoon'),
        evening: classes.filter(c => c.dayOfWeek === day && c.shift === 'evening')
      };
    }

    return {
      weekStart: value.startDate,
      weekEnd: value.endDate,
      schedule,
      summary: {
        totalClasses: classes.length,
        totalEnrolled: classes.reduce((sum, c) => sum + c.currentEnrollment, 0),
        totalCapacity: classes.reduce((sum, c) => sum + c.maxCapacity, 0),
        utilizationRate: classes.length > 0 
          ? Math.round((classes.reduce((sum, c) => sum + c.currentEnrollment, 0) / 
             classes.reduce((sum, c) => sum + c.maxCapacity, 0)) * 100) 
          : 0
      }
    };
  }

  /**
   * Update class information
   */
  static async update(classId, updates) {
    if (!classId || !Number.isInteger(Number(classId))) {
      throw new Error('Valid class ID is required');
    }

    // Validate updates
    const { error, value } = classValidationSchema.update.validate(updates);
    if (error) {
      throw new Error(`Validation error: ${error.details[0].message}`);
    }

    // Check if class exists
    const existingClass = await Class.findById(classId);
    if (!existingClass) {
      throw new Error(`Class with ID ${classId} not found`);
    }

    // If updating time-related fields, validate constraints
    const newStartTime = value.startTime || existingClass.startTime;
    const newEndTime = value.endTime || existingClass.endTime;
    const newShift = value.shift || existingClass.shift;
    const newDayOfWeek = value.dayOfWeek || existingClass.dayOfWeek;
    const newTrainerId = value.trainerId || existingClass.trainerId;

    // Validate time slot if time is changing
    if ((value.startTime || value.endTime) && !Class.isValidTimeSlot(newStartTime, newEndTime)) {
      throw new Error('End time must be after start time and classes cannot exceed 2 hours');
    }

    // Validate shift assignment if time or shift is changing
    if (value.startTime || value.shift) {
      const expectedShift = Class.getShiftFromTime(newStartTime);
      if (newShift !== expectedShift) {
        throw new Error(`Time ${newStartTime} should be assigned to ${expectedShift} shift, not ${newShift}`);
      }
    }

    // Check time conflicts if trainer, day, or times are changing
    if (value.trainerId || value.dayOfWeek || value.startTime || value.endTime) {
      if (Class.hasTimeConflict(newTrainerId, newDayOfWeek, newStartTime, newEndTime, classId)) {
        throw new Error('Trainer already has a class scheduled during this time slot');
      }
    }

    // Validate trainer if trainer is changing
    if (value.trainerId) {
      const trainerStmt = db.prepare('SELECT id, isActive, specializations FROM trainers WHERE id = ?');
      const trainer = trainerStmt.get(value.trainerId);
      if (!trainer) {
        throw new Error(`Trainer with ID ${value.trainerId} not found`);
      }
      if (!trainer.isActive) {
        throw new Error('Cannot assign class to inactive trainer');
      }

      const newLevel = value.level || existingClass.level;
      const newClassType = value.classType || existingClass.classType;
      
      if (!Class.isTrainerCompatible(trainer, newLevel, newClassType)) {
        throw new Error('Trainer specializations do not match class requirements');
      }
    }

    // Check capacity constraints if reducing capacity
    if (value.maxCapacity && value.maxCapacity < existingClass.currentEnrollment) {
      throw new Error(`Cannot reduce capacity below current enrollment (${existingClass.currentEnrollment})`);
    }

    // Build update query dynamically
    const updateFields = Object.keys(value);
    const setClause = updateFields.map(field => `${field} = ?`).join(', ');
    const values = updateFields.map(field => value[field]);

    try {
      const stmt = db.prepare(`UPDATE classes SET ${setClause} WHERE id = ?`);
      const result = stmt.run(...values, classId);

      if (result.changes === 0) {
        throw new Error(`Failed to update class with ID ${classId}`);
      }

      // Return updated class
      return await Class.findById(classId);
    } catch (error) {
      throw new Error(`Database error: ${error.message}`);
    }
  }

  /**
   * Deactivate class (soft delete)
   */
  static async deactivate(classId, reason = null) {
    if (!classId || !Number.isInteger(Number(classId))) {
      throw new Error('Valid class ID is required');
    }

    const classInstance = await Class.findById(classId);
    if (!classInstance) {
      throw new Error(`Class with ID ${classId} not found`);
    }

    if (!classInstance.isActive) {
      throw new Error('Class is already inactive');
    }

    // Check for active enrollments
    if (classInstance.currentEnrollment > 0) {
      throw new Error('Cannot deactivate class with active enrollments. Please handle enrollments first.');
    }

    return await Class.update(classId, { isActive: false });
  }

  /**
   * Get class analytics and statistics
   */
  static async getClassStats(classId, dateRange = {}) {
    const { startDate = '2023-01-01', endDate = new Date().toISOString().split('T')[0] } = dateRange;

    // Basic class info
    const classInfo = await Class.findById(classId);
    if (!classInfo) {
      throw new Error(`Class with ID ${classId} not found`);
    }

    // Enrollment stats
    const enrollmentStmt = db.prepare(`
      SELECT 
        COUNT(*) as totalEnrollments,
        COUNT(CASE WHEN status = 'enrolled' THEN 1 END) as currentEnrolled,
        COUNT(CASE WHEN status = 'waitlist' THEN 1 END) as waitlistCount,
        COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelledCount
      FROM class_enrollments
      WHERE classId = ?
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
      WHERE a.classId = ? 
        AND a.attendanceDate BETWEEN ? AND ?
    `);

    // Revenue stats (if pricing is used)
    const revenueStmt = db.prepare(`
      SELECT 
        SUM(CASE WHEN c.price IS NOT NULL THEN c.price ELSE 0 END) as potentialRevenue,
        COUNT(CASE WHEN ce.status = 'enrolled' AND c.price IS NOT NULL THEN 1 END) as paidEnrollments
      FROM classes c
      LEFT JOIN class_enrollments ce ON c.id = ce.classId
      WHERE c.id = ?
    `);

    const enrollment = enrollmentStmt.get(classId);
    const attendance = attendanceStmt.get(classId, startDate, endDate);
    const revenue = revenueStmt.get(classId);

    return {
      classInfo: classInfo.toJSON(),
      enrollment,
      attendance: {
        ...attendance,
        attendanceRate: Math.round(attendance.attendanceRate || 0)
      },
      revenue,
      utilization: {
        currentUtilization: Math.round((enrollment.currentEnrolled / classInfo.maxCapacity) * 100),
        isFullyBooked: enrollment.currentEnrolled >= classInfo.maxCapacity,
        hasWaitlist: enrollment.waitlistCount > 0
      },
      period: { startDate, endDate }
    };
  }

  /**
   * Business rule validation methods
   */

  /**
   * Validate time slot constraints
   */
  static isValidTimeSlot(startTime, endTime) {
    const start = new Date(`2000-01-01 ${startTime}`);
    const end = new Date(`2000-01-01 ${endTime}`);
    
    if (end <= start) return false; // End must be after start
    
    const durationMs = end - start;
    const maxDurationMs = 2 * 60 * 60 * 1000; // 2 hours max
    
    return durationMs <= maxDurationMs;
  }

  /**
   * Determine shift based on time
   */
  static getShiftFromTime(timeString) {
    const hour = parseInt(timeString.split(':')[0]);
    
    if (hour >= 6 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 17) return 'afternoon';
    if (hour >= 17 || hour < 6) return 'evening';
    
    return 'morning'; // Default fallback
  }

  /**
   * Check if trainer has time conflict
   */
  static hasTimeConflict(trainerId, dayOfWeek, startTime, endTime, excludeClassId = null) {
    let query = `
      SELECT id FROM classes 
      WHERE trainerId = ? AND dayOfWeek = ? AND isActive = 1
        AND NOT (endTime <= ? OR startTime >= ?)
    `;
    let params = [trainerId, dayOfWeek, startTime, endTime];
    
    if (excludeClassId) {
      query += ' AND id != ?';
      params.push(excludeClassId);
    }
    
    const stmt = db.prepare(query);
    const conflict = stmt.get(...params);
    
    return !!conflict;
  }

  /**
   * Check if more classes can be added to a shift (studio constitution)
   */
  static canAddClassToShift(dayOfWeek, shift, excludeClassId = null) {
    let query = 'SELECT COUNT(*) as count FROM classes WHERE dayOfWeek = ? AND shift = ? AND isActive = 1';
    let params = [dayOfWeek, shift];
    
    if (excludeClassId) {
      query += ' AND id != ?';
      params.push(excludeClassId);
    }
    
    const stmt = db.prepare(query);
    const { count } = stmt.get(...params);
    
    return count < 6; // Studio constitution limit
  }

  /**
   * Check trainer specialization compatibility
   */
  static isTrainerCompatible(trainer, level, classType) {
    if (!trainer.specializations) return false;
    
    let specializations;
    try {
      specializations = JSON.parse(trainer.specializations);
    } catch {
      return false;
    }
    
    // Check level compatibility
    const levelMatch = level === 'all-levels' || 
                     specializations.includes(level) ||
                     specializations.includes('all-levels');
    
    // Check class type compatibility
    const typeMatch = classType === 'mixed' ||
                     specializations.includes(classType) ||
                     specializations.includes('mixed');
    
    return levelMatch && typeMatch;
  }

  /**
   * Get available time slots for a trainer on a specific day
   */
  static getAvailableTimeSlots(trainerId, dayOfWeek, shift = null) {
    // Standard studio time slots
    const timeSlots = {
      morning: ['06:00', '07:00', '08:00', '09:00', '10:00', '11:00'],
      afternoon: ['12:00', '13:00', '14:00', '15:00', '16:00'],
      evening: ['17:00', '18:00', '19:00', '20:00', '21:00']
    };

    // Get trainer's existing classes for the day
    const stmt = db.prepare(`
      SELECT startTime, endTime FROM classes 
      WHERE trainerId = ? AND dayOfWeek = ? AND isActive = 1
    `);
    const existingClasses = stmt.all(trainerId, dayOfWeek);

    const shifts = shift ? [shift] : ['morning', 'afternoon', 'evening'];
    const availableSlots = {};

    shifts.forEach(shiftName => {
      availableSlots[shiftName] = timeSlots[shiftName].filter(startTime => {
        // Assuming 1-hour classes (could be configurable)
        const endTime = `${(parseInt(startTime.split(':')[0]) + 1).toString().padStart(2, '0')}:00`;
        
        // Check if this slot conflicts with existing classes
        return !existingClasses.some(existing => 
          !(endTime <= existing.startTime || startTime >= existing.endTime)
        );
      });
    });

    return availableSlots;
  }

  /**
   * Instance methods
   */

  /**
   * Check if class has available capacity
   */
  hasAvailableCapacity() {
    return this.currentEnrollment < this.maxCapacity;
  }

  /**
   * Get available spots
   */
  getAvailableSpots() {
    return Math.max(0, this.maxCapacity - this.currentEnrollment);
  }

  /**
   * Get class utilization percentage
   */
  getUtilizationRate() {
    if (this.maxCapacity === 0) return 0;
    return Math.round((this.currentEnrollment / this.maxCapacity) * 100);
  }

  /**
   * Check if class is fully booked
   */
  isFullyBooked() {
    return this.currentEnrollment >= this.maxCapacity;
  }

  /**
   * Get day name from day of week number
   */
  getDayName() {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return days[this.dayOfWeek];
  }

  /**
   * Get formatted time range
   */
  getTimeRange() {
    return `${this.startTime} - ${this.endTime}`;
  }

  /**
   * Get class duration in minutes
   */
  getDurationMinutes() {
    const start = new Date(`2000-01-01 ${this.startTime}`);
    const end = new Date(`2000-01-01 ${this.endTime}`);
    return Math.round((end - start) / (1000 * 60));
  }

  /**
   * Instance method: Save changes
   */
  async save() {
    if (this.id) {
      const updates = {
        name: this.name,
        description: this.description,
        trainerId: this.trainerId,
        dayOfWeek: this.dayOfWeek,
        startTime: this.startTime,
        endTime: this.endTime,
        maxCapacity: this.maxCapacity,
        level: this.level,
        classType: this.classType,
        price: this.price,
        shift: this.shift,
        isActive: this.isActive
      };
      
      const updated = await Class.update(this.id, updates);
      Object.assign(this, updated);
      return this;
    } else {
      throw new Error('Cannot save new class. Use Class.create() instead.');
    }
  }

  /**
   * Convert to JSON
   */
  toJSON() {
    return {
      id: this.id,
      name: this.name,
      description: this.description,
      trainerId: this.trainerId,
      trainerName: this.trainerName,
      dayOfWeek: this.dayOfWeek,
      dayName: this.getDayName(),
      startTime: this.startTime,
      endTime: this.endTime,
      timeRange: this.getTimeRange(),
      duration: this.getDurationMinutes(),
      maxCapacity: this.maxCapacity,
      currentEnrollment: this.currentEnrollment,
      availableSpots: this.getAvailableSpots(),
      utilizationRate: this.getUtilizationRate(),
      isFullyBooked: this.isFullyBooked(),
      level: this.level,
      classType: this.classType,
      price: this.price,
      shift: this.shift,
      isActive: this.isActive,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt
    };
  }

  /**
   * Convert to public JSON (for client-facing APIs)
   */
  toPublicJSON() {
    return {
      id: this.id,
      name: this.name,
      description: this.description,
      trainerName: this.trainerName,
      dayName: this.getDayName(),
      timeRange: this.getTimeRange(),
      duration: this.getDurationMinutes(),
      availableSpots: this.getAvailableSpots(),
      level: this.level,
      classType: this.classType,
      price: this.price,
      isFullyBooked: this.isFullyBooked()
    };
  }
}

module.exports = {
  Class,
  classValidationSchema
};