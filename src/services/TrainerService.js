/**
 * TrainerService - Pilates Studio Management App
 * 
 * Purpose: Business logic layer for trainer authentication, role management, and schedule optimization
 * Handles: Authentication, role-based access, scheduling, performance analytics, and trainer workflows
 * 
 * Generated: 2025-09-27
 */

const { Trainer } = require('../models/Trainer');
const { Class } = require('../models/Class');
const { Attendance } = require('../models/Attendance');

/**
 * TrainerService Class
 * Encapsulates all business logic related to trainer management
 */
class TrainerService {

  /**
   * Create a new trainer with validation and business rules
   */
  static async createTrainer(trainerData) {
    try {
      // Business rule: Check for duplicate email
      const existingTrainer = await Trainer.findByEmail(trainerData.email);
      if (existingTrainer) {
        return {
          success: false,
          error: 'A trainer with this email address already exists',
          code: 'DUPLICATE_EMAIL'
        };
      }

      // Business rule: Validate specialization requirements
      const specializationValidation = TrainerService.validateSpecializations(trainerData.specializations);
      if (!specializationValidation.valid) {
        return {
          success: false,
          error: specializationValidation.reason,
          code: 'INVALID_SPECIALIZATIONS'
        };
      }

      // Business rule: Only owners can create other owners
      if (trainerData.role === 'owner' && !trainerData.createdByOwner) {
        return {
          success: false,
          error: 'Only existing owners can create new owner accounts',
          code: 'INSUFFICIENT_PERMISSIONS'
        };
      }

      const trainer = await Trainer.create(trainerData);
      
      // Remove sensitive data from response
      const trainerResponse = trainer.toJSON();
      delete trainerResponse.passwordHash;

      return {
        success: true,
        data: trainerResponse,
        message: 'Trainer created successfully'
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'CREATION_FAILED'
      };
    }
  }

  /**
   * Authenticate trainer login
   */
  static async authenticateTrainer(loginData) {
    try {
      // Direct Knex-based authentication (temporary simplification for TDD phase)
      const db = require('../database/connection');
      const bcrypt = require('bcryptjs');
      const row = await db('trainers').whereRaw('LOWER(email) = LOWER(?)', [loginData.email]).first();
      if (!row) throw new Error('Invalid email or password');
      const valid = await bcrypt.compare(loginData.password, row.passwordHash || '');
      if (!valid) throw new Error('Invalid email or password');
      const trainer = {
        id: row.id,
        email: row.email,
        firstName: row.firstName,
        lastName: row.lastName,
        name: `${row.firstName} ${row.lastName}`.trim(),
        role: row.role || 'trainer',
        isActive: row.isActive === 1 || row.isActive === true,
        toJSON() { return { id: this.id, email: this.email, name: this.name, role: this.role }; }
      };
      
      // Generate session token (in real implementation, use JWT)
      const sessionToken = TrainerService.generateSessionToken(trainer.id);
      
      // Get trainer's dashboard data
      const dashboardData = await TrainerService.getTrainerDashboard(trainer.id);

      return {
        success: true,
        data: {
          trainer: trainer.toJSON ? trainer.toJSON() : trainer,
          sessionToken,
          dashboard: dashboardData,
          permissions: TrainerService.getTrainerPermissions(trainer.role)
        },
        message: 'Authentication successful'
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'AUTHENTICATION_FAILED'
      };
    }
  }

  /**
   * Get trainer by ID with enriched data
   */
  static async getTrainerById(trainerId) {
    try {
      const trainer = await Trainer.findById(trainerId);
      if (!trainer) {
        return {
          success: false,
          error: 'Trainer not found',
          code: 'TRAINER_NOT_FOUND'
        };
      }

      // Enrich with additional data
      const enrichedData = await TrainerService.enrichTrainerData(trainer);
      
      return {
        success: true,
        data: enrichedData
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'FETCH_FAILED'
      };
    }
  }

  /**
   * Search trainers with business logic filtering
   */
  static async searchTrainers(searchParams = {}) {
    try {
      const result = await Trainer.search(searchParams);
      
      // Enrich each trainer with summary data
      const enrichedTrainers = await Promise.all(
        result.trainers.map(async (trainer) => {
          const enriched = await TrainerService.enrichTrainerData(trainer, true);
          return enriched;
        })
      );

      return {
        success: true,
        data: {
          trainers: enrichedTrainers,
          pagination: result.pagination
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'SEARCH_FAILED'
      };
    }
  }

  /**
   * Update trainer with business rule validation
   */
  static async updateTrainer(trainerId, updates, updatedBy = null) {
    try {
      const existingTrainer = await Trainer.findById(trainerId);
      if (!existingTrainer) {
        return {
          success: false,
          error: 'Trainer not found',
          code: 'TRAINER_NOT_FOUND'
        };
      }

      // Business rule: Only owners can change roles
      if (updates.role && updates.role !== existingTrainer.role) {
        if (!updatedBy || !Trainer.hasPermission(updatedBy, 'owner')) {
          return {
            success: false,
            error: 'Only owners can change trainer roles',
            code: 'INSUFFICIENT_PERMISSIONS'
          };
        }
      }

      // Business rule: Check email uniqueness if changing email
      if (updates.email && updates.email !== existingTrainer.email) {
        const emailExists = await Trainer.findByEmail(updates.email);
        if (emailExists) {
          return {
            success: false,
            error: 'Another trainer already uses this email address',
            code: 'DUPLICATE_EMAIL'
          };
        }
      }

      // Business rule: Validate specializations if changing
      if (updates.specializations) {
        const specializationValidation = TrainerService.validateSpecializations(updates.specializations);
        if (!specializationValidation.valid) {
          return {
            success: false,
            error: specializationValidation.reason,
            code: 'INVALID_SPECIALIZATIONS'
          };
        }
      }

      const updatedTrainer = await Trainer.update(trainerId, updates);
      const enrichedData = await TrainerService.enrichTrainerData(updatedTrainer);

      return {
        success: true,
        data: enrichedData,
        message: 'Trainer updated successfully'
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'UPDATE_FAILED'
      };
    }
  }

  /**
   * Update trainer password
   */
  static async updateTrainerPassword(trainerId, passwordData) {
    try {
      const result = await Trainer.updatePassword(trainerId, passwordData);
      
      return {
        success: true,
        data: result,
        message: 'Password updated successfully'
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'PASSWORD_UPDATE_FAILED'
      };
    }
  }

  /**
   * Deactivate trainer with business validation
   */
  static async deactivateTrainer(trainerId, reason = null) {
    try {
      const trainer = await Trainer.findById(trainerId);
      if (!trainer) {
        return {
          success: false,
          error: 'Trainer not found',
          code: 'TRAINER_NOT_FOUND'
        };
      }

      if (!trainer.isActive) {
        return {
          success: false,
          error: 'Trainer is already inactive',
          code: 'ALREADY_INACTIVE'
        };
      }

      // Business rule: Check for assigned classes
      const assignedClasses = Trainer.getAssignedClasses(trainerId);
      if (assignedClasses.length > 0) {
        return {
          success: false,
          error: `Cannot deactivate trainer with ${assignedClasses.length} assigned classes. Please reassign classes first.`,
          code: 'HAS_ASSIGNED_CLASSES',
          data: { 
            assignedClasses: assignedClasses.map(c => ({ id: c.id, name: c.name, dayOfWeek: c.dayOfWeek, startTime: c.startTime }))
          }
        };
      }

      // Business rule: Cannot deactivate the last owner
      if (trainer.role === 'owner') {
        const activeOwners = await Trainer.search({ role: 'owner', isActive: true });
        if (activeOwners.trainers.length <= 1) {
          return {
            success: false,
            error: 'Cannot deactivate the last owner account',
            code: 'LAST_OWNER'
          };
        }
      }

      const deactivatedTrainer = await Trainer.deactivate(trainerId, reason);

      return {
        success: true,
        data: deactivatedTrainer.toJSON(),
        message: 'Trainer deactivated successfully'
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'DEACTIVATION_FAILED'
      };
    }
  }

  /**
   * Get trainer's schedule and class assignments
   */
  static async getTrainerSchedule(trainerId, weekStart = null) {
    try {
      const trainer = await Trainer.findById(trainerId);
      if (!trainer) {
        return {
          success: false,
          error: 'Trainer not found',
          code: 'TRAINER_NOT_FOUND'
        };
      }

      const schedule = Trainer.getWeeklySchedule(trainerId, weekStart);
      
      // Add enrollment and attendance data for each class
      const enrichedSchedule = {};
      for (const [day, classes] of Object.entries(schedule.schedule)) {
        enrichedSchedule[day] = await Promise.all(
          classes.map(async (classInfo) => {
            const classStats = await Class.getClassStats(classInfo.id);
            return {
              ...classInfo,
              enrollment: classStats.enrollment,
              utilization: classStats.utilization
            };
          })
        );
      }

      return {
        success: true,
        data: {
          trainerName: trainer.getFullName(),
          weekStart: schedule.weekStart,
          schedule: enrichedSchedule,
          summary: {
            totalClasses: schedule.totalClasses,
            weeklyWorkload: TrainerService.calculateWeeklyWorkload(schedule.schedule),
            insights: TrainerService.generateScheduleInsights(schedule.schedule)
          }
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'SCHEDULE_FETCH_FAILED'
      };
    }
  }

  /**
   * Get trainer's performance analytics
   */
  static async getTrainerAnalytics(trainerId, dateRange = {}) {
    try {
      const trainer = await Trainer.findById(trainerId);
      if (!trainer) {
        return {
          success: false,
          error: 'Trainer not found',
          code: 'TRAINER_NOT_FOUND'
        };
      }

      const startDate = dateRange.startDate || new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
      const endDate = dateRange.endDate || new Date();

      // Get comprehensive trainer statistics
      const stats = await Trainer.getTrainerStats(trainerId, { startDate, endDate });

      // Get attendance analytics for trainer's classes
      const attendanceAnalytics = await Attendance.getAnalytics({
        trainerId,
        dateRange: { startDate, endDate },
        groupBy: 'month'
      });

      // Get class performance data
      const assignedClasses = Trainer.getAssignedClasses(trainerId);
      const classPerformance = await Promise.all(
        assignedClasses.map(async (classInfo) => {
          const classStats = await Class.getClassStats(classInfo.id, { startDate, endDate });
          return {
            ...classInfo,
            performance: classStats
          };
        })
      );

      // Generate performance insights
      const insights = TrainerService.generatePerformanceInsights(stats, attendanceAnalytics.summary, classPerformance);

      return {
        success: true,
        data: {
          trainerInfo: trainer.toJSON(),
          stats,
          attendanceAnalytics: attendanceAnalytics.breakdown,
          classPerformance,
          insights,
          performanceScore: TrainerService.calculatePerformanceScore(stats, attendanceAnalytics.summary),
          period: { startDate, endDate }
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'ANALYTICS_FAILED'
      };
    }
  }

  /**
   * Get trainer dashboard data
   */
  static async getTrainerDashboard(trainerId) {
    try {
      const trainer = await Trainer.findById(trainerId);
      if (!trainer) {
        throw new Error('Trainer not found');
      }

      // Get today's schedule
      const today = new Date();
      const todaySchedule = await TrainerService.getTodaySchedule(trainerId);

      // Get recent performance metrics
      const recentStats = await Trainer.getTrainerStats(trainerId, {
        startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
        endDate: new Date()
      });

      // Get upcoming classes needing attention
      const upcomingClasses = await TrainerService.getUpcomingClassesWithIssues(trainerId);

      // Get quick actions available to trainer
      const quickActions = TrainerService.getAvailableQuickActions(trainer);

      return {
        trainerInfo: trainer.toJSON(),
        todaySchedule,
        recentStats,
        upcomingClasses,
        quickActions,
        notifications: await TrainerService.getTrainerNotifications(trainerId)
      };
    } catch (error) {
      throw error;
    }
  }

  /**
   * Optimize trainer schedule
   */
  static async optimizeTrainerSchedule(trainerId, optimizationParams = {}) {
    try {
      const trainer = await Trainer.findById(trainerId);
      if (!trainer) {
        return {
          success: false,
          error: 'Trainer not found',
          code: 'TRAINER_NOT_FOUND'
        };
      }

      const currentSchedule = Trainer.getWeeklySchedule(trainerId);
      const optimization = TrainerService.analyzeScheduleOptimization(currentSchedule, optimizationParams);

      return {
        success: true,
        data: {
          trainerName: trainer.getFullName(),
          currentSchedule: currentSchedule.schedule,
          optimization: {
            efficiency: optimization.efficiency,
            recommendations: optimization.recommendations,
            potentialImprovements: optimization.improvements,
            workloadBalance: optimization.workloadBalance
          }
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'OPTIMIZATION_FAILED'
      };
    }
  }

  /**
   * Assign class to trainer
   */
  static async assignClassToTrainer(trainerId, classId) {
    try {
      const trainer = await Trainer.findById(trainerId);
      if (!trainer) {
        return {
          success: false,
          error: 'Trainer not found',
          code: 'TRAINER_NOT_FOUND'
        };
      }

      if (!trainer.isActive) {
        return {
          success: false,
          error: 'Cannot assign class to inactive trainer',
          code: 'TRAINER_INACTIVE'
        };
      }

      const classInfo = await Class.findById(classId);
      if (!classInfo) {
        return {
          success: false,
          error: 'Class not found',
          code: 'CLASS_NOT_FOUND'
        };
      }

      // Business rule: Check trainer specialization compatibility
      if (!Class.isTrainerCompatible(trainer, classInfo.level, classInfo.classType)) {
        return {
          success: false,
          error: 'Trainer specializations do not match class requirements',
          code: 'INCOMPATIBLE_SPECIALIZATIONS'
        };
      }

      // Business rule: Check schedule conflicts
      if (Class.hasTimeConflict(trainerId, classInfo.dayOfWeek, classInfo.startTime, classInfo.endTime)) {
        return {
          success: false,
          error: 'Trainer has scheduling conflict with existing classes',
          code: 'SCHEDULE_CONFLICT'
        };
      }

      // Business rule: Check workload limits
      if (!trainer.canAcceptMoreClasses()) {
        return {
          success: false,
          error: 'Trainer has reached maximum class capacity',
          code: 'WORKLOAD_EXCEEDED'
        };
      }

      // Update class with trainer assignment
      const updatedClass = await Class.update(classId, { trainerId });

      return {
        success: true,
        data: {
          class: updatedClass.toJSON(),
          trainer: trainer.toJSON(),
          assignment: {
            assignedAt: new Date().toISOString(),
            workloadAfterAssignment: trainer.getWorkload() + 1
          }
        },
        message: 'Class assigned to trainer successfully'
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'ASSIGNMENT_FAILED'
      };
    }
  }

  /**
   * Get available trainers for a class
   */
  static async getAvailableTrainersForClass(classId) {
    try {
      const classInfo = await Class.findById(classId);
      if (!classInfo) {
        return {
          success: false,
          error: 'Class not found',
          code: 'CLASS_NOT_FOUND'
        };
      }

      // Get all active trainers
      const activeTrainers = await Trainer.getActiveTrainers();

      // Filter trainers based on compatibility and availability
      const availableTrainers = activeTrainers.filter(trainer => {
        // Check specialization compatibility
        if (!Class.isTrainerCompatible(trainer, classInfo.level, classInfo.classType)) {
          return false;
        }

        // Check schedule conflicts
        if (Class.hasTimeConflict(trainer.id, classInfo.dayOfWeek, classInfo.startTime, classInfo.endTime, classId)) {
          return false;
        }

        // Check workload capacity
        if (!trainer.canAcceptMoreClasses()) {
          return false;
        }

        return true;
      });

      // Rank trainers by suitability
      const rankedTrainers = availableTrainers.map(trainer => ({
        ...trainer.toJSON(),
        suitabilityScore: TrainerService.calculateTrainerSuitability(trainer, classInfo),
        currentWorkload: trainer.getWorkload()
      })).sort((a, b) => b.suitabilityScore - a.suitabilityScore);

      return {
        success: true,
        data: {
          classInfo: classInfo.toJSON(),
          availableTrainers: rankedTrainers,
          recommendations: TrainerService.generateTrainerRecommendations(rankedTrainers, classInfo)
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'AVAILABILITY_CHECK_FAILED'
      };
    }
  }

  /**
   * Helper Methods
   */

  /**
   * Validate trainer specializations
   */
  static validateSpecializations(specializations) {
    const availableSpecs = Trainer.getAvailableSpecializations();
    
    // Must have at least one level specialization
    const levelSpecs = ['beginner', 'intermediate', 'advanced'];
    const hasLevel = specializations.some(spec => levelSpecs.includes(spec));
    
    if (!hasLevel) {
      return { 
        valid: false, 
        reason: 'Trainer must have at least one level specialization (beginner, intermediate, or advanced)' 
      };
    }

    // Must have at least one equipment/style specialization
    const equipmentSpecs = ['mat_pilates', 'reformer', 'tower', 'chair'];
    const hasEquipment = specializations.some(spec => equipmentSpecs.includes(spec));
    
    if (!hasEquipment) {
      return { 
        valid: false, 
        reason: 'Trainer must have at least one equipment specialization (mat_pilates, reformer, tower, or chair)' 
      };
    }

    // Check for invalid specializations
    const invalidSpecs = specializations.filter(spec => !availableSpecs.includes(spec));
    if (invalidSpecs.length > 0) {
      return { 
        valid: false, 
        reason: `Invalid specializations: ${invalidSpecs.join(', ')}` 
      };
    }

    return { valid: true };
  }

  /**
   * Generate session token (simplified - use JWT in production)
   */
  static generateSessionToken(trainerId) {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substr(2, 9);
    return `trainer_${trainerId}_${timestamp}_${random}`;
  }

  /**
   * Get trainer permissions based on role
   */
  static getTrainerPermissions(role) {
    const basePermissions = [
      'view_dashboard',
      'view_own_schedule',
      'view_own_classes',
      'mark_attendance',
      'view_client_profiles',
      'update_own_profile'
    ];

    const ownerPermissions = [
      ...basePermissions,
      'manage_trainers',
      'manage_classes',
      'manage_clients',
      'manage_packages',
      'view_analytics',
      'system_settings',
      'financial_reports'
    ];

    return role === 'owner' ? ownerPermissions : basePermissions;
  }

  /**
   * Enrich trainer data with related information
   */
  static async enrichTrainerData(trainer, summaryOnly = false) {
    const baseData = trainer.toJSON();

    if (summaryOnly) {
      const assignedClasses = Trainer.getAssignedClasses(trainer.id);
      return {
        ...baseData,
        totalAssignedClasses: assignedClasses.length,
        currentWorkload: trainer.getWorkload(),
        canAcceptMoreClasses: trainer.canAcceptMoreClasses()
      };
    }

    // Full enrichment
    const assignedClasses = Trainer.getAssignedClasses(trainer.id);
    const stats = await Trainer.getTrainerStats(trainer.id);
    const schedule = Trainer.getWeeklySchedule(trainer.id);

    return {
      ...baseData,
      assignedClasses,
      stats,
      schedule: schedule.schedule,
      workloadAnalysis: {
        totalClasses: assignedClasses.length,
        weeklyHours: TrainerService.calculateWeeklyHours(assignedClasses),
        busyDays: TrainerService.identifyBusyDays(schedule.schedule),
        availability: TrainerService.calculateAvailability(trainer.id)
      }
    };
  }

  /**
   * Calculate weekly workload
   */
  static calculateWeeklyWorkload(schedule) {
    let totalClasses = 0;
    let totalHours = 0;

    Object.values(schedule).forEach(dayClasses => {
      totalClasses += dayClasses.length;
      dayClasses.forEach(classInfo => {
        const duration = TrainerService.calculateClassDuration(classInfo.startTime, classInfo.endTime);
        totalHours += duration;
      });
    });

    return {
      totalClasses,
      totalHours: Math.round(totalHours * 100) / 100,
      averageClassesPerDay: Math.round((totalClasses / 7) * 100) / 100,
      averageHoursPerDay: Math.round((totalHours / 7) * 100) / 100
    };
  }

  /**
   * Calculate class duration in hours
   */
  static calculateClassDuration(startTime, endTime) {
    const start = new Date(`2000-01-01 ${startTime}`);
    const end = new Date(`2000-01-01 ${endTime}`);
    return (end - start) / (1000 * 60 * 60); // Convert to hours
  }

  /**
   * Generate schedule insights
   */
  static generateScheduleInsights(schedule) {
    const insights = [];

    // Check for overloaded days
    Object.entries(schedule).forEach(([day, classes]) => {
      if (classes.length >= 6) {
        insights.push({
          type: 'warning',
          message: `${day} is at maximum capacity (${classes.length} classes)`
        });
      } else if (classes.length >= 4) {
        insights.push({
          type: 'info',
          message: `${day} has high class load (${classes.length} classes)`
        });
      }
    });

    // Check for gaps in schedule
    const daysWithClasses = Object.values(schedule).filter(classes => classes.length > 0).length;
    if (daysWithClasses < 3) {
      insights.push({
        type: 'opportunity',
        message: 'Schedule has potential for additional classes on available days'
      });
    }

    return insights;
  }

  /**
   * Generate performance insights
   */
  static generatePerformanceInsights(stats, attendanceStats, classPerformance) {
    const insights = [];

    // Attendance rate insights
    if (stats.attendanceRate >= 90) {
      insights.push({
        type: 'positive',
        category: 'attendance',
        message: 'Excellent class attendance rates - clients are highly engaged'
      });
    } else if (stats.attendanceRate < 75) {
      insights.push({
        type: 'concern',
        category: 'attendance',
        message: 'Attendance rates could be improved - consider engagement strategies'
      });
    }

    // Class performance insights
    const lowPerformingClasses = classPerformance.filter(c => c.performance.utilization.currentUtilization < 60);
    if (lowPerformingClasses.length > 0) {
      insights.push({
        type: 'optimization',
        category: 'classes',
        message: `${lowPerformingClasses.length} classes have low utilization - consider schedule adjustments`
      });
    }

    // Client engagement insights
    if (stats.uniqueClients >= 20) {
      insights.push({
        type: 'achievement',
        category: 'reach',
        message: 'Strong client base - excellent community building'
      });
    }

    return insights;
  }

  /**
   * Calculate performance score
   */
  static calculatePerformanceScore(stats, attendanceStats) {
    let score = 0;
    const factors = [];

    // Attendance rate factor (40% weight)
    const attendanceScore = (stats.attendanceRate / 100) * 40;
    score += attendanceScore;
    factors.push({ name: 'Attendance Rate', score: attendanceScore, weight: '40%' });

    // Client reach factor (30% weight)
    const reachScore = Math.min(stats.uniqueClients / 25, 1) * 30;
    score += reachScore;
    factors.push({ name: 'Client Reach', score: reachScore, weight: '30%' });

    // Class consistency factor (20% weight)
    const consistencyScore = Math.min(stats.totalClasses / 20, 1) * 20;
    score += consistencyScore;
    factors.push({ name: 'Class Consistency', score: consistencyScore, weight: '20%' });

    // Professional development factor (10% weight)
    const developmentScore = 10; // Base score, could be enhanced with certifications
    score += developmentScore;
    factors.push({ name: 'Professional Development', score: developmentScore, weight: '10%' });

    return {
      totalScore: Math.round(score),
      maxScore: 100,
      factors,
      rating: TrainerService.getPerformanceRating(score)
    };
  }

  /**
   * Get performance rating
   */
  static getPerformanceRating(score) {
    if (score >= 90) return 'Excellent';
    if (score >= 80) return 'Very Good';
    if (score >= 70) return 'Good';
    if (score >= 60) return 'Satisfactory';
    return 'Needs Improvement';
  }

  /**
   * Get today's schedule for trainer
   */
  static async getTodaySchedule(trainerId) {
    const today = new Date();
    const dayOfWeek = today.getDay();
    
    const assignedClasses = Trainer.getAssignedClasses(trainerId);
    const todayClasses = assignedClasses.filter(c => c.dayOfWeek === dayOfWeek);

    // Enrich with current enrollment data
    const enrichedClasses = await Promise.all(
      todayClasses.map(async (classInfo) => {
        const classStats = await Class.getClassStats(classInfo.id);
        return {
          ...classInfo,
          enrollment: classStats.enrollment,
          attendance: await TrainerService.getTodayAttendance(classInfo.id)
        };
      })
    );

    return {
      date: today.toISOString().split('T')[0],
      dayName: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dayOfWeek],
      classes: enrichedClasses.sort((a, b) => a.startTime.localeCompare(b.startTime))
    };
  }

  /**
   * Get today's attendance for a class
   */
  static async getTodayAttendance(classId) {
    const today = new Date().toISOString().split('T')[0];
    return await Attendance.getClassAttendanceForDate(classId, today);
  }

  /**
   * Get upcoming classes with issues
   */
  static async getUpcomingClassesWithIssues(trainerId) {
    const assignedClasses = Trainer.getAssignedClasses(trainerId);
    const issues = [];

    for (const classInfo of assignedClasses) {
      const classStats = await Class.getClassStats(classInfo.id);
      
      // Check for low enrollment
      if (classStats.utilization.currentUtilization < 50) {
        issues.push({
          classId: classInfo.id,
          className: classInfo.name,
          issue: 'Low Enrollment',
          description: `Only ${classStats.enrollment.currentEnrolled} of ${classInfo.maxCapacity} spots filled`,
          severity: 'medium',
          suggestion: 'Consider promotion or class time adjustment'
        });
      }

      // Check for waitlist
      if (classStats.enrollment.waitlistCount > 0) {
        issues.push({
          classId: classInfo.id,
          className: classInfo.name,
          issue: 'Waitlist Present',
          description: `${classStats.enrollment.waitlistCount} clients on waitlist`,
          severity: 'low',
          suggestion: 'Consider additional class time or larger capacity'
        });
      }
    }

    return issues;
  }

  /**
   * Get available quick actions for trainer
   */
  static getAvailableQuickActions(trainer) {
    const actions = [
      {
        id: 'mark_attendance',
        title: 'Mark Attendance',
        description: 'Record attendance for today\'s classes',
        icon: 'check-circle',
        priority: 'high'
      },
      {
        id: 'view_schedule',
        title: 'View Weekly Schedule',
        description: 'See your complete class schedule',
        icon: 'calendar',
        priority: 'medium'
      },
      {
        id: 'client_progress',
        title: 'Client Progress',
        description: 'Review client progress and notes',
        icon: 'trending-up',
        priority: 'medium'
      }
    ];

    // Add owner-specific actions
    if (trainer.role === 'owner') {
      actions.push(
        {
          id: 'studio_analytics',
          title: 'Studio Analytics',
          description: 'View studio performance metrics',
          icon: 'bar-chart',
          priority: 'high'
        },
        {
          id: 'manage_trainers',
          title: 'Manage Trainers',
          description: 'Add or update trainer information',
          icon: 'users',
          priority: 'medium'
        }
      );
    }

    return actions;
  }

  /**
   * Get trainer notifications
   */
  static async getTrainerNotifications(trainerId) {
    const notifications = [];
    
    // Check for today's classes without attendance marked
    const todaySchedule = await TrainerService.getTodaySchedule(trainerId);
    const currentTime = new Date();
    
    for (const classInfo of todaySchedule.classes) {
      const classTime = new Date(`${todaySchedule.date} ${classInfo.startTime}`);
      if (classTime < currentTime && (!classInfo.attendance || classInfo.attendance.length === 0)) {
        notifications.push({
          type: 'attendance_reminder',
          message: `Attendance not marked for ${classInfo.name} (${classInfo.startTime})`,
          priority: 'high',
          action: 'MARK_ATTENDANCE',
          classId: classInfo.id
        });
      }
    }

    return notifications;
  }

  /**
   * Analyze schedule optimization
   */
  static analyzeScheduleOptimization(schedule, params = {}) {
    const analysis = {
      efficiency: 0,
      recommendations: [],
      improvements: [],
      workloadBalance: {}
    };

    // Calculate current efficiency
    const workload = TrainerService.calculateWeeklyWorkload(schedule.schedule);
    analysis.efficiency = Math.min((workload.totalHours / 40) * 100, 100); // Max 40 hours per week

    // Analyze workload balance
    const dailyWorkloads = Object.entries(schedule.schedule).map(([day, classes]) => ({
      day,
      classes: classes.length,
      hours: classes.reduce((sum, c) => sum + TrainerService.calculateClassDuration(c.startTime, c.endTime), 0)
    }));

    analysis.workloadBalance = {
      daily: dailyWorkloads,
      variance: TrainerService.calculateWorkloadVariance(dailyWorkloads)
    };

    // Generate recommendations
    if (analysis.workloadBalance.variance > 2) {
      analysis.recommendations.push({
        type: 'balance',
        message: 'Consider redistributing classes for better work-life balance',
        impact: 'medium'
      });
    }

    if (workload.totalHours < 20) {
      analysis.recommendations.push({
        type: 'capacity',
        message: 'Schedule has capacity for additional classes',
        impact: 'high'
      });
    }

    return analysis;
  }

  /**
   * Calculate workload variance
   */
  static calculateWorkloadVariance(dailyWorkloads) {
    const hours = dailyWorkloads.map(d => d.hours);
    const mean = hours.reduce((sum, h) => sum + h, 0) / hours.length;
    const variance = hours.reduce((sum, h) => sum + Math.pow(h - mean, 2), 0) / hours.length;
    return Math.sqrt(variance);
  }

  /**
   * Calculate trainer suitability for a class
   */
  static calculateTrainerSuitability(trainer, classInfo) {
    let score = 0;

    // Specialization match (50% weight)
    const levelMatch = trainer.specializations.includes(classInfo.level) ? 25 : 10;
    const typeMatch = trainer.specializations.includes(classInfo.classType) ? 25 : 10;
    score += levelMatch + typeMatch;

    // Workload factor (30% weight)
    const workloadScore = Math.max(0, 30 - trainer.getWorkload());
    score += workloadScore;

    // Experience factor (20% weight) - simplified
    const experienceScore = Math.min(trainer.specializations.length * 5, 20);
    score += experienceScore;

    return Math.min(score, 100);
  }

  /**
   * Generate trainer recommendations
   */
  static generateTrainerRecommendations(rankedTrainers, classInfo) {
    const recommendations = [];

    if (rankedTrainers.length === 0) {
      recommendations.push({
        type: 'no_availability',
        message: 'No trainers available for this class time and requirements',
        suggestion: 'Consider adjusting class time or requirements'
      });
    } else {
      const topTrainer = rankedTrainers[0];
      recommendations.push({
        type: 'best_match',
        message: `${topTrainer.firstName} ${topTrainer.lastName} is the best match with ${topTrainer.suitabilityScore}% suitability`,
        trainer: topTrainer
      });

      if (rankedTrainers.length > 1) {
        recommendations.push({
          type: 'alternatives',
          message: `${rankedTrainers.length - 1} other qualified trainers available`,
          count: rankedTrainers.length - 1
        });
      }
    }

    return recommendations;
  }

  /**
   * Calculate weekly hours from assigned classes
   */
  static calculateWeeklyHours(assignedClasses) {
    return assignedClasses.reduce((total, classInfo) => {
      const duration = TrainerService.calculateClassDuration(classInfo.startTime, classInfo.endTime);
      return total + duration;
    }, 0);
  }

  /**
   * Identify busy days in schedule
   */
  static identifyBusyDays(schedule) {
    return Object.entries(schedule)
      .filter(([day, classes]) => classes.length >= 4)
      .map(([day, classes]) => ({ day, classCount: classes.length }));
  }

  /**
   * Calculate trainer availability
   */
  static calculateAvailability(trainerId) {
    const maxClassesPerDay = 6;
    const daysPerWeek = 7;
    const maxWeeklyClasses = maxClassesPerDay * daysPerWeek;
    
    const currentWorkload = Trainer.getAssignedClasses(trainerId).length;
    const availabilityPercentage = ((maxWeeklyClasses - currentWorkload) / maxWeeklyClasses) * 100;
    
    return {
      currentClasses: currentWorkload,
      maxPossibleClasses: maxWeeklyClasses,
      availableSlots: maxWeeklyClasses - currentWorkload,
      availabilityPercentage: Math.round(availabilityPercentage)
    };
  }
}

module.exports = { TrainerService };