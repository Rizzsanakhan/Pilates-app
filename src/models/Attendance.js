/**
 * Attendance Model - Pilates Studio Management App
 * 
 * Purpose: Tracks client attendance at classes with analytics and reporting
 * Handles: Attendance recording, analytics, reporting, streak tracking, performance metrics
 * 
 * Generated: 2025-09-27
 */

const { db } = require('../database/connection');
const Joi = require('joi');

/**
 * Attendance validation schema using Joi
 */
const attendanceValidationSchema = {
  record: Joi.object({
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
    
    trainerId: Joi.number()
      .integer()
      .positive()
      .required()
      .messages({
        'number.base': 'Trainer ID must be a valid number',
        'number.positive': 'Trainer ID must be positive'
      }),
    
    attendanceDate: Joi.date()
      .iso()
      .max('now')
      .required()
      .messages({
        'date.max': 'Attendance date cannot be in the future'
      }),
    
    status: Joi.string()
      .valid('present', 'late', 'absent', 'cancelled')
      .required(),
    
    notes: Joi.string()
      .max(500)
      .allow('', null)
      .messages({
        'string.max': 'Notes cannot exceed 500 characters'
      }),
    
    lateMinutes: Joi.number()
      .integer()
      .min(0)
      .max(60)
      .allow(null)
      .messages({
        'number.min': 'Late minutes cannot be negative',
        'number.max': 'Late minutes cannot exceed 60'
      })
  }),
  
  bulkRecord: Joi.object({
    classId: Joi.number()
      .integer()
      .positive()
      .required(),
    
    trainerId: Joi.number()
      .integer()
      .positive()
      .required(),
    
    attendanceDate: Joi.date()
      .iso()
      .max('now')
      .required(),
    
    attendanceRecords: Joi.array()
      .items(Joi.object({
        clientId: Joi.number().integer().positive().required(),
        status: Joi.string().valid('present', 'late', 'absent', 'cancelled').required(),
        lateMinutes: Joi.number().integer().min(0).max(60).allow(null),
        notes: Joi.string().max(500).allow('', null)
      }))
      .min(1)
      .max(50)
      .unique('clientId')
      .required()
      .messages({
        'array.min': 'At least one attendance record is required',
        'array.max': 'Cannot record more than 50 attendances at once',
        'array.unique': 'Duplicate client IDs are not allowed'
      })
  }),
  
  update: Joi.object({
    status: Joi.string()
      .valid('present', 'late', 'absent', 'cancelled'),
    
    notes: Joi.string()
      .max(500)
      .allow('', null),
    
    lateMinutes: Joi.number()
      .integer()
      .min(0)
      .max(60)
      .allow(null)
  }).min(1),
  
  search: Joi.object({
    clientId: Joi.number().integer().positive(),
    classId: Joi.number().integer().positive(),
    trainerId: Joi.number().integer().positive(),
    status: Joi.string().valid('present', 'late', 'absent', 'cancelled', 'all').default('all'),
    attendanceDate: Joi.date().iso(),
    dateRange: Joi.object({
      startDate: Joi.date().iso().required(),
      endDate: Joi.date().iso().required()
    }),
    limit: Joi.number().integer().min(1).max(100).default(20),
    offset: Joi.number().integer().min(0).default(0),
    sortBy: Joi.string().valid('attendanceDate', 'status', 'clientName', 'className').default('attendanceDate'),
    sortOrder: Joi.string().valid('ASC', 'DESC').default('DESC')
  }),
  
  analytics: Joi.object({
    clientId: Joi.number().integer().positive(),
    classId: Joi.number().integer().positive(),
    trainerId: Joi.number().integer().positive(),
    dateRange: Joi.object({
      startDate: Joi.date().iso().required(),
      endDate: Joi.date().iso().required()
    }).required(),
    groupBy: Joi.string().valid('client', 'class', 'trainer', 'month', 'week').default('month')
  })
};

/**
 * Attendance Model
 */
class Attendance {
  constructor(data = {}) {
    this.id = data.id || null;
    this.clientId = data.clientId || null;
    this.classId = data.classId || null;
    this.trainerId = data.trainerId || null;
    this.attendanceDate = data.attendanceDate || null;
    this.status = data.status || 'present';
    this.notes = data.notes || null;
    this.lateMinutes = data.lateMinutes || null;
    this.createdAt = data.createdAt || null;
    this.updatedAt = data.updatedAt || null;
    
    // Joined data
    this.clientName = data.clientName || null;
    this.className = data.className || null;
    this.trainerName = data.trainerName || null;
    this.classTime = data.classTime || null;
  }

  /**
   * Record attendance for a client
   */
  static async record(attendanceData) {
    // Validate input data
    const { error, value } = attendanceValidationSchema.record.validate(attendanceData);
    if (error) {
      throw new Error(`Validation error: ${error.details[0].message}`);
    }

    // Validate that late minutes is provided if status is late
    if (value.status === 'late' && !value.lateMinutes) {
      throw new Error('Late minutes must be specified when status is late');
    }

    // Clear late minutes if status is not late
    if (value.status !== 'late') {
      value.lateMinutes = null;
    }

    // Check if client exists and is active
    const clientStmt = db.prepare('SELECT id, firstName, lastName, isActive FROM clients WHERE id = ?');
    const client = clientStmt.get(value.clientId);
    if (!client) {
      throw new Error(`Client with ID ${value.clientId} not found`);
    }
    if (!client.isActive) {
      throw new Error('Cannot record attendance for inactive client');
    }

    // Check if class exists and is active
    const classStmt = db.prepare('SELECT id, name, isActive FROM classes WHERE id = ?');
    const classInfo = classStmt.get(value.classId);
    if (!classInfo) {
      throw new Error(`Class with ID ${value.classId} not found`);
    }
    if (!classInfo.isActive) {
      throw new Error('Cannot record attendance for inactive class');
    }

    // Check if trainer exists and is active
    const trainerStmt = db.prepare('SELECT id, firstName, lastName, isActive FROM trainers WHERE id = ?');
    const trainer = trainerStmt.get(value.trainerId);
    if (!trainer) {
      throw new Error(`Trainer with ID ${value.trainerId} not found`);
    }
    if (!trainer.isActive) {
      throw new Error('Cannot record attendance for inactive trainer');
    }

    // Check if client is enrolled in the class
    const enrollmentStmt = db.prepare(`
      SELECT id, status FROM class_enrollments 
      WHERE clientId = ? AND classId = ? AND status = 'enrolled'
    `);
    const enrollment = enrollmentStmt.get(value.clientId, value.classId);
    if (!enrollment) {
      throw new Error('Client is not enrolled in this class');
    }

    // Check for duplicate attendance record
    const duplicateStmt = db.prepare(`
      SELECT id FROM attendance 
      WHERE clientId = ? AND classId = ? AND attendanceDate = ?
    `);
    const duplicate = duplicateStmt.get(
      value.clientId, 
      value.classId, 
      value.attendanceDate.toISOString().split('T')[0]
    );
    
    if (duplicate) {
      throw new Error('Attendance already recorded for this client, class, and date');
    }

    try {
      const stmt = db.prepare(`
        INSERT INTO attendance (
          clientId, classId, trainerId, attendanceDate, 
          status, notes, lateMinutes
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      
      const result = stmt.run(
        value.clientId,
        value.classId,
        value.trainerId,
        value.attendanceDate.toISOString().split('T')[0],
        value.status,
        value.notes || null,
        value.lateMinutes
      );

      // Return the created attendance record
      return await Attendance.findById(result.lastInsertRowid);
    } catch (error) {
      throw new Error(`Database error: ${error.message}`);
    }
  }

  /**
   * Record bulk attendance for a class session
   */
  static async bulkRecord(bulkData) {
    const { error, value } = attendanceValidationSchema.bulkRecord.validate(bulkData);
    if (error) {
      throw new Error(`Validation error: ${error.details[0].message}`);
    }

    // Validate class and trainer exist
    const classStmt = db.prepare('SELECT id, name, isActive FROM classes WHERE id = ?');
    const classInfo = classStmt.get(value.classId);
    if (!classInfo) {
      throw new Error(`Class with ID ${value.classId} not found`);
    }

    const trainerStmt = db.prepare('SELECT id, isActive FROM trainers WHERE id = ?');
    const trainer = trainerStmt.get(value.trainerId);
    if (!trainer) {
      throw new Error(`Trainer with ID ${value.trainerId} not found`);
    }

    const results = {
      successful: [],
      failed: [],
      totalProcessed: value.attendanceRecords.length
    };

    // Process each attendance record
    for (const record of value.attendanceRecords) {
      try {
        const attendance = await Attendance.record({
          clientId: record.clientId,
          classId: value.classId,
          trainerId: value.trainerId,
          attendanceDate: value.attendanceDate,
          status: record.status,
          notes: record.notes,
          lateMinutes: record.lateMinutes
        });
        
        results.successful.push({
          clientId: record.clientId,
          attendanceId: attendance.id,
          status: record.status
        });
      } catch (recordError) {
        results.failed.push({
          clientId: record.clientId,
          error: recordError.message
        });
      }
    }

    return results;
  }

  /**
   * Find attendance by ID
   */
  static async findById(attendanceId) {
    if (!attendanceId || !Number.isInteger(Number(attendanceId))) {
      throw new Error('Valid attendance ID is required');
    }

    const stmt = db.prepare(`
      SELECT 
        a.*,
        c.firstName || ' ' || c.lastName as clientName,
        cl.name as className,
        cl.startTime || ' - ' || cl.endTime as classTime,
        t.firstName || ' ' || t.lastName as trainerName
      FROM attendance a
      JOIN clients c ON a.clientId = c.id
      JOIN classes cl ON a.classId = cl.id
      JOIN trainers t ON a.trainerId = t.id
      WHERE a.id = ?
    `);
    
    const attendanceData = stmt.get(attendanceId);
    
    if (!attendanceData) {
      return null;
    }

    return new Attendance(attendanceData);
  }

  /**
   * Search attendance records with filters
   */
  static async search(searchParams = {}) {
    const { error, value } = attendanceValidationSchema.search.validate(searchParams);
    if (error) {
      throw new Error(`Search validation error: ${error.details[0].message}`);
    }

    let whereClause = 'WHERE 1=1';
    let params = [];
    
    // Client filter
    if (value.clientId) {
      whereClause += ' AND a.clientId = ?';
      params.push(value.clientId);
    }
    
    // Class filter
    if (value.classId) {
      whereClause += ' AND a.classId = ?';
      params.push(value.classId);
    }
    
    // Trainer filter
    if (value.trainerId) {
      whereClause += ' AND a.trainerId = ?';
      params.push(value.trainerId);
    }
    
    // Status filter
    if (value.status !== 'all') {
      whereClause += ' AND a.status = ?';
      params.push(value.status);
    }
    
    // Specific attendance date
    if (value.attendanceDate) {
      whereClause += ' AND a.attendanceDate = ?';
      params.push(value.attendanceDate.toISOString().split('T')[0]);
    }
    
    // Date range filter
    if (value.dateRange) {
      whereClause += ' AND a.attendanceDate BETWEEN ? AND ?';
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
      sortColumn = `a.${value.sortBy}`;
    }

    // Build complete query
    const orderBy = `ORDER BY ${sortColumn} ${value.sortOrder}`;
    const limit = `LIMIT ? OFFSET ?`;
    
    const query = `
      SELECT 
        a.*,
        c.firstName || ' ' || c.lastName as clientName,
        cl.name as className,
        cl.startTime || ' - ' || cl.endTime as classTime,
        t.firstName || ' ' || t.lastName as trainerName
      FROM attendance a
      JOIN clients c ON a.clientId = c.id
      JOIN classes cl ON a.classId = cl.id
      JOIN trainers t ON a.trainerId = t.id
      ${whereClause} 
      ${orderBy} 
      ${limit}
    `;
    
    params.push(value.limit, value.offset);

    // Get results
    const stmt = db.prepare(query);
    const attendanceRecords = stmt.all(...params);

    // Get total count for pagination
    const countQuery = `
      SELECT COUNT(*) as total 
      FROM attendance a
      JOIN clients c ON a.clientId = c.id
      JOIN classes cl ON a.classId = cl.id
      JOIN trainers t ON a.trainerId = t.id
      ${whereClause}
    `;
    const countStmt = db.prepare(countQuery);
    const countParams = params.slice(0, -2); // Remove limit and offset
    const { total } = countStmt.get(...countParams);

    return {
      attendance: attendanceRecords.map(data => new Attendance(data)),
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
   * Update attendance record
   */
  static async update(attendanceId, updates) {
    if (!attendanceId || !Number.isInteger(Number(attendanceId))) {
      throw new Error('Valid attendance ID is required');
    }

    // Validate updates
    const { error, value } = attendanceValidationSchema.update.validate(updates);
    if (error) {
      throw new Error(`Validation error: ${error.details[0].message}`);
    }

    // Check if attendance record exists
    const existing = await Attendance.findById(attendanceId);
    if (!existing) {
      throw new Error(`Attendance record with ID ${attendanceId} not found`);
    }

    // Validate that late minutes is provided if status is being changed to late
    if (value.status === 'late' && !value.lateMinutes && existing.status !== 'late') {
      throw new Error('Late minutes must be specified when changing status to late');
    }

    // Clear late minutes if status is changing from late to something else
    if (value.status && value.status !== 'late') {
      value.lateMinutes = null;
    }

    // Build update query dynamically
    const updateFields = Object.keys(value);
    const setClause = updateFields.map(field => `${field} = ?`).join(', ');
    const values = updateFields.map(field => value[field]);

    try {
      const stmt = db.prepare(`UPDATE attendance SET ${setClause} WHERE id = ?`);
      const result = stmt.run(...values, attendanceId);

      if (result.changes === 0) {
        throw new Error(`Failed to update attendance record with ID ${attendanceId}`);
      }

      // Return updated attendance record
      return await Attendance.findById(attendanceId);
    } catch (error) {
      throw new Error(`Database error: ${error.message}`);
    }
  }

  /**
   * Get attendance statistics for analytics
   */
  static async getAnalytics(analyticsParams) {
    const { error, value } = attendanceValidationSchema.analytics.validate(analyticsParams);
    if (error) {
      throw new Error(`Analytics validation error: ${error.details[0].message}`);
    }

    let whereClause = 'WHERE a.attendanceDate BETWEEN ? AND ?';
    let params = [
      value.dateRange.startDate.toISOString().split('T')[0],
      value.dateRange.endDate.toISOString().split('T')[0]
    ];
    
    // Add specific filters
    if (value.clientId) {
      whereClause += ' AND a.clientId = ?';
      params.push(value.clientId);
    }
    
    if (value.classId) {
      whereClause += ' AND a.classId = ?';
      params.push(value.classId);
    }
    
    if (value.trainerId) {
      whereClause += ' AND a.trainerId = ?';
      params.push(value.trainerId);
    }

    // Base analytics query
    const baseStmt = db.prepare(`
      SELECT 
        COUNT(*) as totalSessions,
        COUNT(CASE WHEN status = 'present' THEN 1 END) as presentCount,
        COUNT(CASE WHEN status = 'late' THEN 1 END) as lateCount,
        COUNT(CASE WHEN status = 'absent' THEN 1 END) as absentCount,
        COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelledCount,
        AVG(CASE WHEN status IN ('present', 'late') THEN 1.0 ELSE 0.0 END) * 100 as attendanceRate,
        AVG(CASE WHEN status = 'late' AND lateMinutes IS NOT NULL THEN lateMinutes END) as avgLateMinutes
      FROM attendance a
      ${whereClause}
    `);

    const baseStats = baseStmt.get(...params);

    // Group by analytics based on groupBy parameter
    let groupedData = [];
    
    if (value.groupBy === 'client') {
      const groupStmt = db.prepare(`
        SELECT 
          a.clientId,
          c.firstName || ' ' || c.lastName as clientName,
          COUNT(*) as totalSessions,
          COUNT(CASE WHEN status = 'present' THEN 1 END) as presentCount,
          COUNT(CASE WHEN status = 'late' THEN 1 END) as lateCount,
          COUNT(CASE WHEN status = 'absent' THEN 1 END) as absentCount,
          AVG(CASE WHEN status IN ('present', 'late') THEN 1.0 ELSE 0.0 END) * 100 as attendanceRate
        FROM attendance a
        JOIN clients c ON a.clientId = c.id
        ${whereClause}
        GROUP BY a.clientId, c.firstName, c.lastName
        ORDER BY attendanceRate DESC, totalSessions DESC
      `);
      groupedData = groupStmt.all(...params);
      
    } else if (value.groupBy === 'class') {
      const groupStmt = db.prepare(`
        SELECT 
          a.classId,
          cl.name as className,
          COUNT(*) as totalSessions,
          COUNT(CASE WHEN status = 'present' THEN 1 END) as presentCount,
          COUNT(CASE WHEN status = 'late' THEN 1 END) as lateCount,
          COUNT(CASE WHEN status = 'absent' THEN 1 END) as absentCount,
          AVG(CASE WHEN status IN ('present', 'late') THEN 1.0 ELSE 0.0 END) * 100 as attendanceRate
        FROM attendance a
        JOIN classes cl ON a.classId = cl.id
        ${whereClause}
        GROUP BY a.classId, cl.name
        ORDER BY attendanceRate DESC, totalSessions DESC
      `);
      groupedData = groupStmt.all(...params);
      
    } else if (value.groupBy === 'trainer') {
      const groupStmt = db.prepare(`
        SELECT 
          a.trainerId,
          t.firstName || ' ' || t.lastName as trainerName,
          COUNT(*) as totalSessions,
          COUNT(CASE WHEN status = 'present' THEN 1 END) as presentCount,
          COUNT(CASE WHEN status = 'late' THEN 1 END) as lateCount,
          COUNT(CASE WHEN status = 'absent' THEN 1 END) as absentCount,
          AVG(CASE WHEN status IN ('present', 'late') THEN 1.0 ELSE 0.0 END) * 100 as attendanceRate
        FROM attendance a
        JOIN trainers t ON a.trainerId = t.id
        ${whereClause}
        GROUP BY a.trainerId, t.firstName, t.lastName
        ORDER BY attendanceRate DESC, totalSessions DESC
      `);
      groupedData = groupStmt.all(...params);
      
    } else if (value.groupBy === 'month') {
      const groupStmt = db.prepare(`
        SELECT 
          strftime('%Y-%m', attendanceDate) as period,
          COUNT(*) as totalSessions,
          COUNT(CASE WHEN status = 'present' THEN 1 END) as presentCount,
          COUNT(CASE WHEN status = 'late' THEN 1 END) as lateCount,
          COUNT(CASE WHEN status = 'absent' THEN 1 END) as absentCount,
          AVG(CASE WHEN status IN ('present', 'late') THEN 1.0 ELSE 0.0 END) * 100 as attendanceRate
        FROM attendance a
        ${whereClause}
        GROUP BY strftime('%Y-%m', attendanceDate)
        ORDER BY period DESC
      `);
      groupedData = groupStmt.all(...params);
      
    } else if (value.groupBy === 'week') {
      const groupStmt = db.prepare(`
        SELECT 
          strftime('%Y-W%W', attendanceDate) as period,
          COUNT(*) as totalSessions,
          COUNT(CASE WHEN status = 'present' THEN 1 END) as presentCount,
          COUNT(CASE WHEN status = 'late' THEN 1 END) as lateCount,
          COUNT(CASE WHEN status = 'absent' THEN 1 END) as absentCount,
          AVG(CASE WHEN status IN ('present', 'late') THEN 1.0 ELSE 0.0 END) * 100 as attendanceRate
        FROM attendance a
        ${whereClause}
        GROUP BY strftime('%Y-W%W', attendanceDate)
        ORDER BY period DESC
      `);
      groupedData = groupStmt.all(...params);
    }

    // Round attendance rates in grouped data
    groupedData.forEach(item => {
      if (item.attendanceRate !== null) {
        item.attendanceRate = Math.round(item.attendanceRate);
      }
    });

    return {
      summary: {
        ...baseStats,
        attendanceRate: Math.round(baseStats.attendanceRate || 0),
        avgLateMinutes: Math.round(baseStats.avgLateMinutes || 0),
        period: {
          startDate: value.dateRange.startDate.toISOString().split('T')[0],
          endDate: value.dateRange.endDate.toISOString().split('T')[0]
        }
      },
      breakdown: groupedData,
      groupBy: value.groupBy
    };
  }

  /**
   * Get client attendance streak
   */
  static getClientAttendanceStreak(clientId, endDate = new Date()) {
    const stmt = db.prepare(`
      SELECT attendanceDate, status
      FROM attendance 
      WHERE clientId = ? AND attendanceDate <= ?
      ORDER BY attendanceDate DESC
      LIMIT 100
    `);
    
    const records = stmt.all(clientId, endDate.toISOString().split('T')[0]);
    
    let currentStreak = 0;
    let longestStreak = 0;
    let tempStreak = 0;
    
    for (const record of records) {
      if (record.status === 'present' || record.status === 'late') {
        tempStreak++;
        if (currentStreak === 0) {
          currentStreak = tempStreak;
        }
      } else {
        longestStreak = Math.max(longestStreak, tempStreak);
        tempStreak = 0;
        currentStreak = 0;
      }
    }
    
    longestStreak = Math.max(longestStreak, tempStreak);
    
    return {
      currentStreak,
      longestStreak,
      totalClassesChecked: records.length
    };
  }

  /**
   * Get class attendance for specific date
   */
  static async getClassAttendanceForDate(classId, attendanceDate) {
    const stmt = db.prepare(`
      SELECT 
        a.*,
        c.firstName || ' ' || c.lastName as clientName,
        c.email as clientEmail
      FROM attendance a
      JOIN clients c ON a.clientId = c.id
      WHERE a.classId = ? AND a.attendanceDate = ?
      ORDER BY c.firstName, c.lastName
    `);
    
    const dateStr = attendanceDate instanceof Date 
      ? attendanceDate.toISOString().split('T')[0] 
      : attendanceDate;
    
    const attendance = stmt.all(classId, dateStr);
    return attendance.map(data => new Attendance(data));
  }

  /**
   * Get attendance summary for dashboard
   */
  static getDashboardSummary(dateRange = {}) {
    const { startDate = '2023-01-01', endDate = new Date().toISOString().split('T')[0] } = dateRange;

    const stmt = db.prepare(`
      SELECT 
        COUNT(*) as totalSessions,
        COUNT(CASE WHEN status = 'present' THEN 1 END) as presentCount,
        COUNT(CASE WHEN status = 'late' THEN 1 END) as lateCount,
        COUNT(CASE WHEN status = 'absent' THEN 1 END) as absentCount,
        COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelledCount,
        AVG(CASE WHEN status IN ('present', 'late') THEN 1.0 ELSE 0.0 END) * 100 as overallAttendanceRate,
        COUNT(DISTINCT clientId) as uniqueClients,
        COUNT(DISTINCT classId) as uniqueClasses,
        COUNT(DISTINCT attendanceDate) as uniqueDates
      FROM attendance
      WHERE attendanceDate BETWEEN ? AND ?
    `);

    const summary = stmt.get(startDate, endDate);
    
    return {
      ...summary,
      overallAttendanceRate: Math.round(summary.overallAttendanceRate || 0),
      period: { startDate, endDate }
    };
  }

  /**
   * Business rule validations
   */

  /**
   * Check if attendance can be recorded (enrollment exists)
   */
  static canRecordAttendance(clientId, classId) {
    const stmt = db.prepare(`
      SELECT id FROM class_enrollments 
      WHERE clientId = ? AND classId = ? AND status = 'enrolled'
    `);
    return !!stmt.get(clientId, classId);
  }

  /**
   * Get clients missing attendance for a class session
   */
  static getMissingAttendance(classId, attendanceDate) {
    const stmt = db.prepare(`
      SELECT 
        ce.clientId,
        c.firstName || ' ' || c.lastName as clientName,
        c.email,
        c.phone
      FROM class_enrollments ce
      JOIN clients c ON ce.clientId = c.id
      WHERE ce.classId = ? AND ce.status = 'enrolled'
        AND ce.clientId NOT IN (
          SELECT clientId FROM attendance 
          WHERE classId = ? AND attendanceDate = ?
        )
      ORDER BY c.firstName, c.lastName
    `);
    
    const dateStr = attendanceDate instanceof Date 
      ? attendanceDate.toISOString().split('T')[0] 
      : attendanceDate;
    
    return stmt.all(classId, classId, dateStr);
  }

  /**
   * Instance methods
   */

  /**
   * Check if attendance indicates presence (present or late)
   */
  isPresent() {
    return this.status === 'present' || this.status === 'late';
  }

  /**
   * Check if client was absent
   */
  isAbsent() {
    return this.status === 'absent';
  }

  /**
   * Check if class was cancelled
   */
  isCancelled() {
    return this.status === 'cancelled';
  }

  /**
   * Get formatted attendance status
   */
  getFormattedStatus() {
    const statusMap = {
      'present': 'Present',
      'late': `Late (${this.lateMinutes || 0} min)`,
      'absent': 'Absent',
      'cancelled': 'Cancelled'
    };
    
    return statusMap[this.status] || this.status;
  }

  /**
   * Instance method: Update this attendance record
   */
  async update(updates) {
    return await Attendance.update(this.id, updates);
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
      trainerId: this.trainerId,
      trainerName: this.trainerName,
      attendanceDate: this.attendanceDate,
      status: this.status,
      formattedStatus: this.getFormattedStatus(),
      notes: this.notes,
      lateMinutes: this.lateMinutes,
      isPresent: this.isPresent(),
      isAbsent: this.isAbsent(),
      isCancelled: this.isCancelled(),
      createdAt: this.createdAt,
      updatedAt: this.updatedAt
    };
  }

  /**
   * Convert to summary JSON (for dashboards)
   */
  toSummaryJSON() {
    return {
      id: this.id,
      clientName: this.clientName,
      className: this.className,
      attendanceDate: this.attendanceDate,
      status: this.status,
      formattedStatus: this.getFormattedStatus(),
      isPresent: this.isPresent()
    };
  }
}

module.exports = {
  Attendance,
  attendanceValidationSchema
};