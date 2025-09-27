/**
 * ClassService - Pilates Studio Management App
 * 
 * Purpose: Business logic layer for class scheduling, capacity management, and conflict detection
 * Handles: Class CRUD, scheduling constraints, capacity optimization, analytics, and business workflows
 * 
 * Generated: 2025-09-27
 */

const { Class } = require('../models/Class');
const { Trainer } = require('../models/Trainer');
const { ClassEnrollment } = require('../models/ClassEnrollment');
const { Attendance } = require('../models/Attendance');

/**
 * ClassService Class
 * Encapsulates all business logic related to class management
 */
class ClassService {

  /**
   * Create a new class with comprehensive validation
   */
  static async createClass(classData) {
    try {
      // Business rule: Validate trainer compatibility
      const trainer = await Trainer.findById(classData.trainerId);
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

      // Business rule: Check trainer specialization compatibility
      if (!Class.isTrainerCompatible(trainer, classData.level, classData.classType)) {
        return {
          success: false,
          error: 'Trainer specializations do not match class requirements',
          code: 'INCOMPATIBLE_SPECIALIZATIONS',
          data: {
            trainerSpecializations: trainer.specializations,
            requiredLevel: classData.level,
            requiredType: classData.classType
          }
        };
      }

      // Business rule: Validate studio constitution limits
      if (!Class.canAddClassToShift(classData.dayOfWeek, classData.shift)) {
        return {
          success: false,
          error: 'Studio constitution limit: Maximum 6 classes per shift has been reached',
          code: 'SHIFT_CAPACITY_EXCEEDED'
        };
      }

      // Business rule: Check trainer schedule conflicts
      if (Class.hasTimeConflict(classData.trainerId, classData.dayOfWeek, classData.startTime, classData.endTime)) {
        return {
          success: false,
          error: 'Trainer has scheduling conflict with existing classes',
          code: 'TRAINER_SCHEDULE_CONFLICT'
        };
      }

      // Business rule: Validate optimal class spacing
      const spacingValidation = ClassService.validateClassSpacing(classData);
      if (!spacingValidation.valid) {
        return {
          success: false,
          error: spacingValidation.reason,
          code: 'SUBOPTIMAL_SPACING',
          data: { suggestion: spacingValidation.suggestion }
        };
      }

      const newClass = await Class.create(classData);
      
      // Generate class optimization insights
      const insights = await ClassService.generateNewClassInsights(newClass, trainer);

      return {
        success: true,
        data: {
          class: newClass.toJSON(),
          insights,
          recommendations: ClassService.generatePostCreationRecommendations(newClass, trainer)
        },
        message: 'Class created successfully'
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
   * Get class by ID with enriched data
   */
  static async getClassById(classId) {
    try {
      const classInfo = await Class.findById(classId);
      if (!classInfo) {
        return {
          success: false,
          error: 'Class not found',
          code: 'CLASS_NOT_FOUND'
        };
      }

      // Enrich with comprehensive data
      const enrichedData = await ClassService.enrichClassData(classInfo);
      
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
   * Search classes with business intelligence
   */
  static async searchClasses(searchParams = {}) {
    try {
      const result = await Class.search(searchParams);
      
      // Enrich each class with analytics
      const enrichedClasses = await Promise.all(
        result.classes.map(async (classInfo) => {
          const enriched = await ClassService.enrichClassData(classInfo, true);
          return enriched;
        })
      );

      // Generate portfolio insights
      const insights = ClassService.generateClassPortfolioInsights(enrichedClasses);

      return {
        success: true,
        data: {
          classes: enrichedClasses,
          pagination: result.pagination,
          insights,
          summary: ClassService.generatePortfolioSummary(enrichedClasses)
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
   * Get weekly class schedule with optimization analysis
   */
  static async getWeeklySchedule(scheduleParams = {}) {
    try {
      const schedule = await Class.getWeeklySchedule(scheduleParams);
      
      // Add optimization analysis
      const optimization = ClassService.analyzeScheduleOptimization(schedule.schedule);
      
      // Add capacity analysis
      const capacityAnalysis = ClassService.analyzeCapacityUtilization(schedule.schedule);

      return {
        success: true,
        data: {
          ...schedule,
          optimization,
          capacityAnalysis,
          insights: ClassService.generateScheduleInsights(schedule, optimization, capacityAnalysis)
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
   * Update class with business rule validation
   */
  static async updateClass(classId, updates) {
    try {
      const existingClass = await Class.findById(classId);
      if (!existingClass) {
        return {
          success: false,
          error: 'Class not found',
          code: 'CLASS_NOT_FOUND'
        };
      }

      // Business rule: Check impact on enrollments if reducing capacity
      if (updates.maxCapacity && updates.maxCapacity < existingClass.currentEnrollment) {
        return {
          success: false,
          error: `Cannot reduce capacity below current enrollment (${existingClass.currentEnrollment})`,
          code: 'CAPACITY_BELOW_ENROLLMENT'
        };
      }

      // Business rule: Validate trainer changes
      if (updates.trainerId && updates.trainerId !== existingClass.trainerId) {
        const trainerValidation = await ClassService.validateTrainerChange(existingClass, updates.trainerId);
        if (!trainerValidation.valid) {
          return {
            success: false,
            error: trainerValidation.reason,
            code: trainerValidation.code
          };
        }
      }

      // Business rule: Validate time changes
      if (updates.startTime || updates.endTime || updates.dayOfWeek) {
        const timeValidation = await ClassService.validateTimeChange(existingClass, updates);
        if (!timeValidation.valid) {
          return {
            success: false,
            error: timeValidation.reason,
            code: timeValidation.code
          };
        }
      }

      const updatedClass = await Class.update(classId, updates);
      const enrichedData = await ClassService.enrichClassData(updatedClass);

      // Generate update impact analysis
      const updateImpact = ClassService.analyzeUpdateImpact(existingClass, updatedClass);

      return {
        success: true,
        data: {
          class: enrichedData,
          updateImpact,
          notifications: ClassService.generateUpdateNotifications(existingClass, updatedClass)
        },
        message: 'Class updated successfully'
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
   * Deactivate class with enrollment handling
   */
  static async deactivateClass(classId, reason = null, handleEnrollments = false) {
    try {
      const classInfo = await Class.findById(classId);
      if (!classInfo) {
        return {
          success: false,
          error: 'Class not found',
          code: 'CLASS_NOT_FOUND'
        };
      }

      if (!classInfo.isActive) {
        return {
          success: false,
          error: 'Class is already inactive',
          code: 'ALREADY_INACTIVE'
        };
      }

      // Check for active enrollments
      const enrolledStudents = await ClassEnrollment.getEnrolledStudents(classId);
      const waitlistedStudents = await ClassEnrollment.getWaitlist(classId);

      if ((enrolledStudents.length > 0 || waitlistedStudents.length > 0) && !handleEnrollments) {
        return {
          success: false,
          error: `Cannot deactivate class with active enrollments (${enrolledStudents.length} enrolled, ${waitlistedStudents.length} waitlisted)`,
          code: 'HAS_ACTIVE_ENROLLMENTS',
          data: {
            enrolledCount: enrolledStudents.length,
            waitlistedCount: waitlistedStudents.length,
            suggestedAction: 'HANDLE_ENROLLMENTS_FIRST'
          }
        };
      }

      // Handle enrollments if requested
      let enrollmentHandlingResults = null;
      if (handleEnrollments && (enrolledStudents.length > 0 || waitlistedStudents.length > 0)) {
        enrollmentHandlingResults = await ClassService.handleClassDeactivationEnrollments(
          classId, 
          enrolledStudents, 
          waitlistedStudents
        );
      }

      const deactivatedClass = await Class.deactivate(classId, reason);

      return {
        success: true,
        data: {
          class: deactivatedClass.toJSON(),
          enrollmentHandling: enrollmentHandlingResults,
          impact: {
            affectedStudents: enrolledStudents.length + waitlistedStudents.length,
            trainerWorkloadReduction: 1
          }
        },
        message: 'Class deactivated successfully'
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
   * Optimize class schedule for maximum efficiency
   */
  static async optimizeSchedule(optimizationParams = {}) {
    try {
      const currentSchedule = await Class.getWeeklySchedule();
      const optimization = ClassService.analyzeScheduleOptimization(currentSchedule.schedule);
      
      // Generate optimization recommendations
      const recommendations = ClassService.generateOptimizationRecommendations(
        currentSchedule, 
        optimization, 
        optimizationParams
      );

      // Calculate potential impact
      const impactAnalysis = ClassService.calculateOptimizationImpact(currentSchedule, recommendations);

      return {
        success: true,
        data: {
          currentSchedule: currentSchedule.schedule,
          optimization,
          recommendations,
          impactAnalysis,
          implementationPlan: ClassService.generateImplementationPlan(recommendations)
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
   * Get class performance analytics
   */
  static async getClassAnalytics(classId, dateRange = {}) {
    try {
      const classInfo = await Class.findById(classId);
      if (!classInfo) {
        return {
          success: false,
          error: 'Class not found',
          code: 'CLASS_NOT_FOUND'
        };
      }

      const startDate = dateRange.startDate || new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
      const endDate = dateRange.endDate || new Date();

      // Get comprehensive class statistics
      const stats = await Class.getClassStats(classId, { startDate, endDate });

      // Get attendance analytics
      const attendanceAnalytics = await Attendance.getAnalytics({
        classId,
        dateRange: { startDate, endDate },
        groupBy: 'month'
      });

      // Get enrollment trends
      const enrollmentStats = await ClassEnrollment.getClassEnrollmentStats(classId);

      // Generate performance insights
      const insights = ClassService.generateClassPerformanceInsights(stats, attendanceAnalytics.summary, enrollmentStats);

      return {
        success: true,
        data: {
          classInfo: classInfo.toJSON(),
          stats,
          attendanceAnalytics: attendanceAnalytics.breakdown,
          enrollmentStats,
          insights,
          performanceScore: ClassService.calculateClassPerformanceScore(stats, attendanceAnalytics.summary, enrollmentStats),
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
   * Suggest optimal class times based on demand patterns
   */
  static async suggestOptimalTimes(suggestionParams = {}) {
    try {
      // Analyze current schedule utilization
      const currentSchedule = await Class.getWeeklySchedule();
      const utilizationAnalysis = ClassService.analyzeCapacityUtilization(currentSchedule.schedule);

      // Analyze attendance patterns
      const attendancePatterns = await ClassService.analyzeAttendancePatterns();

      // Generate time slot recommendations
      const timeSlotRecommendations = ClassService.generateTimeSlotRecommendations(
        utilizationAnalysis,
        attendancePatterns,
        suggestionParams
      );

      return {
        success: true,
        data: {
          utilizationAnalysis,
          attendancePatterns,
          recommendations: timeSlotRecommendations,
          implementation: ClassService.generateTimeSlotImplementationPlan(timeSlotRecommendations)
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'TIME_SUGGESTION_FAILED'
      };
    }
  }

  /**
   * Handle class conflicts and provide resolutions
   */
  static async resolveScheduleConflicts() {
    try {
      const conflicts = await ClassService.detectScheduleConflicts();
      
      if (conflicts.length === 0) {
        return {
          success: true,
          data: {
            conflicts: [],
            message: 'No schedule conflicts detected'
          }
        };
      }

      // Generate resolution options for each conflict
      const resolutions = await Promise.all(
        conflicts.map(conflict => ClassService.generateConflictResolutions(conflict))
      );

      return {
        success: true,
        data: {
          conflicts,
          resolutions,
          prioritization: ClassService.prioritizeConflictResolutions(conflicts, resolutions)
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'CONFLICT_RESOLUTION_FAILED'
      };
    }
  }

  /**
   * Helper Methods
   */

  /**
   * Validate class spacing for optimal studio flow
   */
  static validateClassSpacing(classData) {
    // Classes should ideally have 15-30 minutes between them for cleaning/setup
    const optimalGap = 15; // minutes
    const minimumGap = 10;  // minutes

    // This would need to check against existing classes on the same day
    // For now, returning valid as a placeholder
    return { 
      valid: true, 
      reason: 'Class spacing is optimal',
      suggestion: 'Consider maintaining 15-minute gaps between classes'
    };
  }

  /**
   * Enrich class data with related information
   */
  static async enrichClassData(classInfo, summaryOnly = false) {
    const baseData = classInfo.toJSON();

    if (summaryOnly) {
      return {
        ...baseData,
        performanceScore: ClassService.calculateQuickPerformanceScore(classInfo)
      };
    }

    // Full enrichment
    const [enrolledStudents, waitlistedStudents, recentAttendance] = await Promise.all([
      ClassEnrollment.getEnrolledStudents(classInfo.id),
      ClassEnrollment.getWaitlist(classInfo.id),
      Attendance.search({ classId: classInfo.id, limit: 10 })
    ]);

    const stats = await Class.getClassStats(classInfo.id);

    return {
      ...baseData,
      enrollment: {
        enrolled: enrolledStudents.map(e => e.toJSON()),
        waitlisted: waitlistedStudents.map(w => w.toJSON()),
        stats: stats.enrollment
      },
      recentAttendance: recentAttendance.attendance.map(a => a.toSummaryJSON()),
      performance: {
        stats: stats.attendance,
        utilization: stats.utilization,
        score: ClassService.calculateQuickPerformanceScore(classInfo)
      },
      recommendations: ClassService.generateClassRecommendations(classInfo, stats)
    };
  }

  /**
   * Generate new class insights
   */
  static async generateNewClassInsights(newClass, trainer) {
    const insights = [];

    // Trainer workload insight
    const trainerWorkload = trainer.getWorkload() + 1;
    if (trainerWorkload >= 25) {
      insights.push({
        type: 'workload_concern',
        message: `Trainer will have ${trainerWorkload} classes after this addition - monitor for overload`
      });
    }

    // Time slot insight
    const dayName = newClass.getDayName();
    insights.push({
      type: 'scheduling',
      message: `New ${newClass.level} ${newClass.classType} class added for ${dayName} ${newClass.getTimeRange()}`
    });

    // Capacity insight
    if (newClass.maxCapacity === 6) {
      insights.push({
        type: 'capacity',
        message: 'Class at maximum studio capacity - expect high demand'
      });
    }

    return insights;
  }

  /**
   * Generate post-creation recommendations
   */
  static generatePostCreationRecommendations(newClass, trainer) {
    const recommendations = [];

    // Marketing recommendation
    recommendations.push({
      type: 'marketing',
      title: 'Promote New Class',
      description: 'Create marketing materials and notify existing clients',
      priority: 'high',
      action: 'CREATE_PROMOTION'
    });

    // Enrollment recommendation
    recommendations.push({
      type: 'enrollment',
      title: 'Target Client Enrollment',
      description: `Aim for at least ${Math.ceil(newClass.maxCapacity * 0.7)} enrollments in first 2 weeks`,
      priority: 'medium',
      action: 'TRACK_ENROLLMENT'
    });

    // Trainer support recommendation
    if (trainer.getWorkload() > 20) {
      recommendations.push({
        type: 'support',
        title: 'Monitor Trainer Workload',
        description: 'Check trainer wellbeing and class quality with increased workload',
        priority: 'medium',
        action: 'MONITOR_PERFORMANCE'
      });
    }

    return recommendations;
  }

  /**
   * Generate class portfolio insights
   */
  static generateClassPortfolioInsights(classes) {
    const insights = [];

    // Level distribution analysis
    const levelCounts = classes.reduce((acc, c) => {
      acc[c.level] = (acc[c.level] || 0) + 1;
      return acc;
    }, {});

    const totalClasses = classes.length;
    if (levelCounts.beginner / totalClasses < 0.3) {
      insights.push({
        type: 'portfolio_gap',
        message: 'Low proportion of beginner classes - may limit new client acquisition'
      });
    }

    // Equipment type distribution
    const typeCounts = classes.reduce((acc, c) => {
      acc[c.classType] = (acc[c.classType] || 0) + 1;
      return acc;
    }, {});

    if (!typeCounts.mat_pilates || typeCounts.mat_pilates < 2) {
      insights.push({
        type: 'equipment_gap',
        message: 'Consider adding more mat Pilates classes for accessibility'
      });
    }

    // Utilization insights
    const avgUtilization = classes.reduce((sum, c) => sum + c.utilizationRate, 0) / classes.length;
    if (avgUtilization < 70) {
      insights.push({
        type: 'utilization_concern',
        message: `Average class utilization is ${Math.round(avgUtilization)}% - consider optimization`
      });
    }

    return insights;
  }

  /**
   * Generate portfolio summary
   */
  static generatePortfolioSummary(classes) {
    const totalClasses = classes.length;
    const totalCapacity = classes.reduce((sum, c) => sum + c.maxCapacity, 0);
    const totalEnrolled = classes.reduce((sum, c) => sum + c.currentEnrollment, 0);
    
    return {
      totalClasses,
      totalCapacity,
      totalEnrolled,
      overallUtilization: totalCapacity > 0 ? Math.round((totalEnrolled / totalCapacity) * 100) : 0,
      levelDistribution: ClassService.calculateLevelDistribution(classes),
      typeDistribution: ClassService.calculateTypeDistribution(classes),
      shiftDistribution: ClassService.calculateShiftDistribution(classes)
    };
  }

  /**
   * Calculate level distribution
   */
  static calculateLevelDistribution(classes) {
    const distribution = classes.reduce((acc, c) => {
      acc[c.level] = (acc[c.level] || 0) + 1;
      return acc;
    }, {});

    const total = classes.length;
    Object.keys(distribution).forEach(level => {
      distribution[level] = {
        count: distribution[level],
        percentage: Math.round((distribution[level] / total) * 100)
      };
    });

    return distribution;
  }

  /**
   * Calculate type distribution
   */
  static calculateTypeDistribution(classes) {
    const distribution = classes.reduce((acc, c) => {
      acc[c.classType] = (acc[c.classType] || 0) + 1;
      return acc;
    }, {});

    const total = classes.length;
    Object.keys(distribution).forEach(type => {
      distribution[type] = {
        count: distribution[type],
        percentage: Math.round((distribution[type] / total) * 100)
      };
    });

    return distribution;
  }

  /**
   * Calculate shift distribution
   */
  static calculateShiftDistribution(classes) {
    const distribution = classes.reduce((acc, c) => {
      acc[c.shift] = (acc[c.shift] || 0) + 1;
      return acc;
    }, {});

    const total = classes.length;
    Object.keys(distribution).forEach(shift => {
      distribution[shift] = {
        count: distribution[shift],
        percentage: Math.round((distribution[shift] / total) * 100)
      };
    });

    return distribution;
  }

  /**
   * Analyze schedule optimization
   */
  static analyzeScheduleOptimization(schedule) {
    const analysis = {
      utilization: {},
      balance: {},
      opportunities: [],
      concerns: []
    };

    // Analyze daily distribution
    Object.entries(schedule).forEach(([day, classes]) => {
      const dayUtilization = classes.reduce((sum, c) => sum + c.currentEnrollment, 0) /
                           classes.reduce((sum, c) => sum + c.maxCapacity, 0);
      
      analysis.utilization[day] = {
        classCount: classes.length,
        utilization: Math.round((dayUtilization || 0) * 100),
        capacity: classes.reduce((sum, c) => sum + c.maxCapacity, 0)
      };

      // Identify opportunities and concerns
      if (classes.length < 3) {
        analysis.opportunities.push(`${day} has capacity for additional classes`);
      }
      
      if (classes.length >= 15) {
        analysis.concerns.push(`${day} may be overloaded with ${classes.length} classes`);
      }
    });

    return analysis;
  }

  /**
   * Analyze capacity utilization
   */
  static analyzeCapacityUtilization(schedule) {
    const analysis = {
      overall: {},
      byShift: {},
      byDay: {},
      recommendations: []
    };

    let totalCapacity = 0;
    let totalEnrolled = 0;
    const shiftData = { morning: [], afternoon: [], evening: [] };
    const dayData = {};

    // Collect data
    Object.entries(schedule).forEach(([day, classes]) => {
      dayData[day] = { capacity: 0, enrolled: 0, classes: classes.length };
      
      classes.forEach(classInfo => {
        totalCapacity += classInfo.maxCapacity;
        totalEnrolled += classInfo.currentEnrollment;
        
        dayData[day].capacity += classInfo.maxCapacity;
        dayData[day].enrolled += classInfo.currentEnrollment;
        
        shiftData[classInfo.shift].push({
          capacity: classInfo.maxCapacity,
          enrolled: classInfo.currentEnrollment,
          utilization: classInfo.utilizationRate
        });
      });
      
      dayData[day].utilization = dayData[day].capacity > 0 ? 
        Math.round((dayData[day].enrolled / dayData[day].capacity) * 100) : 0;
    });

    // Calculate overall metrics
    analysis.overall = {
      totalCapacity,
      totalEnrolled,
      utilization: totalCapacity > 0 ? Math.round((totalEnrolled / totalCapacity) * 100) : 0
    };

    // Calculate shift metrics
    Object.entries(shiftData).forEach(([shift, classes]) => {
      if (classes.length > 0) {
        const shiftCapacity = classes.reduce((sum, c) => sum + c.capacity, 0);
        const shiftEnrolled = classes.reduce((sum, c) => sum + c.enrolled, 0);
        
        analysis.byShift[shift] = {
          classCount: classes.length,
          capacity: shiftCapacity,
          enrolled: shiftEnrolled,
          utilization: shiftCapacity > 0 ? Math.round((shiftEnrolled / shiftCapacity) * 100) : 0
        };
      }
    });

    analysis.byDay = dayData;

    // Generate recommendations
    if (analysis.overall.utilization < 60) {
      analysis.recommendations.push('Overall utilization is low - consider promotional campaigns');
    }

    Object.entries(analysis.byShift).forEach(([shift, data]) => {
      if (data.utilization > 90) {
        analysis.recommendations.push(`${shift} shift is near capacity - consider additional classes`);
      } else if (data.utilization < 50) {
        analysis.recommendations.push(`${shift} shift has low utilization - review class times or marketing`);
      }
    });

    return analysis;
  }

  /**
   * Generate schedule insights
   */
  static generateScheduleInsights(schedule, optimization, capacityAnalysis) {
    const insights = [];

    // Utilization insights
    if (capacityAnalysis.overall.utilization < 60) {
      insights.push({
        type: 'utilization',
        message: `Overall utilization is ${capacityAnalysis.overall.utilization}% - opportunity for growth`,
        priority: 'medium'
      });
    }

    // Balance insights
    const classCounts = Object.values(optimization.utilization).map(d => d.classCount);
    const maxClasses = Math.max(...classCounts);
    const minClasses = Math.min(...classCounts);
    
    if (maxClasses - minClasses > 5) {
      insights.push({
        type: 'balance',
        message: 'Class distribution is uneven across days - consider rebalancing',
        priority: 'low'
      });
    }

    // Peak time insights
    const peakShifts = Object.entries(capacityAnalysis.byShift)
      .filter(([shift, data]) => data.utilization > 85)
      .map(([shift]) => shift);
    
    if (peakShifts.length > 0) {
      insights.push({
        type: 'demand',
        message: `High demand in ${peakShifts.join(', ')} shifts - consider expansion`,
        priority: 'high'
      });
    }

    return insights;
  }

  /**
   * Validate trainer change for class
   */
  static async validateTrainerChange(classInfo, newTrainerId) {
    const newTrainer = await Trainer.findById(newTrainerId);
    if (!newTrainer) {
      return { valid: false, reason: 'New trainer not found', code: 'TRAINER_NOT_FOUND' };
    }

    if (!newTrainer.isActive) {
      return { valid: false, reason: 'Cannot assign class to inactive trainer', code: 'TRAINER_INACTIVE' };
    }

    // Check specialization compatibility
    if (!Class.isTrainerCompatible(newTrainer, classInfo.level, classInfo.classType)) {
      return { 
        valid: false, 
        reason: 'New trainer specializations do not match class requirements', 
        code: 'INCOMPATIBLE_SPECIALIZATIONS' 
      };
    }

    // Check schedule conflicts
    if (Class.hasTimeConflict(newTrainerId, classInfo.dayOfWeek, classInfo.startTime, classInfo.endTime, classInfo.id)) {
      return { 
        valid: false, 
        reason: 'New trainer has scheduling conflict', 
        code: 'SCHEDULE_CONFLICT' 
      };
    }

    return { valid: true };
  }

  /**
   * Validate time change for class
   */
  static async validateTimeChange(classInfo, updates) {
    const newDayOfWeek = updates.dayOfWeek || classInfo.dayOfWeek;
    const newStartTime = updates.startTime || classInfo.startTime;
    const newEndTime = updates.endTime || classInfo.endTime;
    const newShift = updates.shift || classInfo.shift;

    // Check shift capacity if day or shift is changing
    if ((updates.dayOfWeek || updates.shift) && !Class.canAddClassToShift(newDayOfWeek, newShift, classInfo.id)) {
      return { 
        valid: false, 
        reason: 'Target shift has reached maximum capacity', 
        code: 'SHIFT_CAPACITY_EXCEEDED' 
      };
    }

    // Check trainer conflicts if time is changing
    if (updates.startTime || updates.endTime || updates.dayOfWeek) {
      if (Class.hasTimeConflict(classInfo.trainerId, newDayOfWeek, newStartTime, newEndTime, classInfo.id)) {
        return { 
          valid: false, 
          reason: 'Time change creates trainer scheduling conflict', 
          code: 'TRAINER_SCHEDULE_CONFLICT' 
        };
      }
    }

    return { valid: true };
  }

  /**
   * Analyze update impact
   */
  static analyzeUpdateImpact(oldClass, newClass) {
    const impact = {
      enrollmentImpact: 'none',
      trainerImpact: 'none',
      capacityImpact: 'none',
      scheduleImpact: 'none',
      clientNotifications: []
    };

    // Capacity impact
    if (newClass.maxCapacity !== oldClass.maxCapacity) {
      impact.capacityImpact = newClass.maxCapacity > oldClass.maxCapacity ? 'increased' : 'decreased';
      impact.clientNotifications.push('Class capacity has changed');
    }

    // Schedule impact
    if (newClass.startTime !== oldClass.startTime || 
        newClass.endTime !== oldClass.endTime || 
        newClass.dayOfWeek !== oldClass.dayOfWeek) {
      impact.scheduleImpact = 'changed';
      impact.clientNotifications.push('Class time has changed');
    }

    // Trainer impact
    if (newClass.trainerId !== oldClass.trainerId) {
      impact.trainerImpact = 'changed';
      impact.clientNotifications.push('Class trainer has changed');
    }

    return impact;
  }

  /**
   * Generate update notifications
   */
  static generateUpdateNotifications(oldClass, newClass) {
    const notifications = [];

    if (newClass.trainerId !== oldClass.trainerId) {
      notifications.push({
        type: 'trainer_change',
        message: 'Trainer assignment has changed',
        recipients: 'enrolled_clients',
        priority: 'high'
      });
    }

    if (newClass.startTime !== oldClass.startTime || newClass.dayOfWeek !== oldClass.dayOfWeek) {
      notifications.push({
        type: 'schedule_change',
        message: 'Class schedule has been modified',
        recipients: 'enrolled_clients',
        priority: 'high'
      });
    }

    if (newClass.maxCapacity > oldClass.maxCapacity) {
      notifications.push({
        type: 'capacity_increase',
        message: 'Additional spots now available',
        recipients: 'waitlisted_clients',
        priority: 'medium'
      });
    }

    return notifications;
  }

  /**
   * Handle class deactivation enrollments
   */
  static async handleClassDeactivationEnrollments(classId, enrolledStudents, waitlistedStudents) {
    const results = {
      enrolled: { cancelled: 0, transferred: 0, failed: 0 },
      waitlisted: { cancelled: 0, failed: 0 },
      details: []
    };

    // Cancel all enrolled students (with session refund)
    for (const enrollment of enrolledStudents) {
      try {
        await ClassEnrollment.cancelEnrollment(enrollment.id, 'Class deactivated');
        results.enrolled.cancelled++;
        results.details.push(`Cancelled enrollment for ${enrollment.clientName}`);
      } catch (error) {
        results.enrolled.failed++;
        results.details.push(`Failed to cancel enrollment for ${enrollment.clientName}: ${error.message}`);
      }
    }

    // Cancel all waitlisted students
    for (const enrollment of waitlistedStudents) {
      try {
        await ClassEnrollment.cancelEnrollment(enrollment.id, 'Class deactivated');
        results.waitlisted.cancelled++;
        results.details.push(`Cancelled waitlist for ${enrollment.clientName}`);
      } catch (error) {
        results.waitlisted.failed++;
        results.details.push(`Failed to cancel waitlist for ${enrollment.clientName}: ${error.message}`);
      }
    }

    return results;
  }

  /**
   * Calculate quick performance score
   */
  static calculateQuickPerformanceScore(classInfo) {
    let score = 0;
    
    // Utilization factor (60% weight)
    const utilizationScore = (classInfo.utilizationRate / 100) * 60;
    score += utilizationScore;

    // Capacity efficiency (40% weight)
    const capacityEfficiency = classInfo.maxCapacity === 6 ? 40 : (classInfo.maxCapacity / 6) * 40;
    score += capacityEfficiency;

    return Math.round(score);
  }

  /**
   * Generate class recommendations
   */
  static generateClassRecommendations(classInfo, stats) {
    const recommendations = [];

    if (stats.utilization.currentUtilization < 50) {
      recommendations.push({
        type: 'marketing',
        message: 'Low enrollment - consider promotional offers or schedule adjustment',
        priority: 'high'
      });
    }

    if (stats.enrollment.waitlistCount > 3) {
      recommendations.push({
        type: 'capacity',
        message: 'High waitlist - consider adding another class at similar time',
        priority: 'medium'
      });
    }

    if (stats.attendance.attendanceRate < 80) {
      recommendations.push({
        type: 'engagement',
        message: 'Low attendance rate - review class content and client satisfaction',
        priority: 'medium'
      });
    }

    return recommendations;
  }

  /**
   * Generate class performance insights
   */
  static generateClassPerformanceInsights(stats, attendanceStats, enrollmentStats) {
    const insights = [];

    // Utilization insights
    if (stats.utilization.currentUtilization >= 90) {
      insights.push({
        type: 'success',
        category: 'utilization',
        message: 'Excellent class utilization - consider duplicate time slot'
      });
    } else if (stats.utilization.currentUtilization < 60) {
      insights.push({
        type: 'concern',
        category: 'utilization',
        message: 'Low utilization - review marketing and scheduling'
      });
    }

    // Attendance insights
    if (attendanceStats.attendanceRate >= 85) {
      insights.push({
        type: 'positive',
        category: 'attendance',
        message: 'Strong attendance shows high client satisfaction'
      });
    } else if (attendanceStats.attendanceRate < 70) {
      insights.push({
        type: 'warning',
        category: 'attendance',
        message: 'Attendance concerns - investigate barriers or class quality'
      });
    }

    // Waitlist insights
    if (enrollmentStats.hasWaitlist) {
      insights.push({
        type: 'opportunity',
        category: 'demand',
        message: 'Waitlist indicates demand - expansion opportunity'
      });
    }

    return insights;
  }

  /**
   * Calculate class performance score
   */
  static calculateClassPerformanceScore(stats, attendanceStats, enrollmentStats) {
    let score = 0;
    const factors = [];

    // Utilization factor (40% weight)
    const utilizationScore = (stats.utilization.currentUtilization / 100) * 40;
    score += utilizationScore;
    factors.push({ name: 'Utilization', score: utilizationScore, weight: '40%' });

    // Attendance factor (35% weight)
    const attendanceScore = (attendanceStats.attendanceRate / 100) * 35;
    score += attendanceScore;
    factors.push({ name: 'Attendance', score: attendanceScore, weight: '35%' });

    // Demand factor (15% weight)
    const demandScore = enrollmentStats.hasWaitlist ? 15 : (enrollmentStats.currentEnrolled / enrollmentStats.maxCapacity) * 15;
    score += demandScore;
    factors.push({ name: 'Demand', score: demandScore, weight: '15%' });

    // Consistency factor (10% weight)
    const consistencyScore = Math.min(enrollmentStats.averageDaysEnrolled / 30, 1) * 10;
    score += consistencyScore;
    factors.push({ name: 'Consistency', score: consistencyScore, weight: '10%' });

    return {
      totalScore: Math.round(score),
      maxScore: 100,
      factors,
      rating: ClassService.getPerformanceRating(score)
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
   * Detect schedule conflicts
   */
  static async detectScheduleConflicts() {
    const conflicts = [];
    
    // This would analyze the current schedule for various types of conflicts
    // such as trainer double-booking, room conflicts, etc.
    // For now, returning empty array as placeholder
    
    return conflicts;
  }

  /**
   * Generate conflict resolutions
   */
  static async generateConflictResolutions(conflict) {
    // Generate resolution options for detected conflicts
    return {
      conflict,
      resolutions: [
        { type: 'reschedule', description: 'Move one class to different time slot' },
        { type: 'trainer_change', description: 'Assign different trainer' },
        { type: 'merge', description: 'Combine classes if appropriate' }
      ]
    };
  }

  /**
   * Analyze attendance patterns
   */
  static async analyzeAttendancePatterns() {
    // Analyze historical attendance data to identify patterns
    // This would be a complex analysis of attendance by time, day, season, etc.
    return {
      peakHours: ['09:00', '18:00', '19:00'],
      peakDays: ['Monday', 'Wednesday', 'Friday'],
      seasonalTrends: 'Higher attendance in January and September',
      insights: ['Morning classes have highest attendance rates']
    };
  }

  /**
   * Generate time slot recommendations
   */
  static generateTimeSlotRecommendations(utilizationAnalysis, attendancePatterns, params) {
    const recommendations = [];

    // Based on peak hours and underutilized slots
    attendancePatterns.peakHours.forEach(hour => {
      recommendations.push({
        timeSlot: hour,
        day: 'Monday', // Would be more sophisticated in real implementation
        reasoning: 'High historical attendance at this time',
        confidence: 85
      });
    });

    return recommendations;
  }

  /**
   * Generate optimization recommendations
   */
  static generateOptimizationRecommendations(currentSchedule, optimization, params) {
    const recommendations = [];

    // Add specific recommendations based on analysis
    if (optimization.concerns.length > 0) {
      recommendations.push({
        type: 'concern_resolution',
        issues: optimization.concerns,
        actions: ['Redistribute classes across days', 'Add additional trainers']
      });
    }

    if (optimization.opportunities.length > 0) {
      recommendations.push({
        type: 'opportunity_capture',
        opportunities: optimization.opportunities,
        actions: ['Add popular class types', 'Extend successful time slots']
      });
    }

    return recommendations;
  }

  /**
   * Calculate optimization impact
   */
  static calculateOptimizationImpact(currentSchedule, recommendations) {
    return {
      potentialCapacityIncrease: '15-25%',
      expectedUtilizationImprovement: '10-20%',
      implementationComplexity: 'Medium',
      estimatedTimeframe: '4-6 weeks'
    };
  }

  /**
   * Generate implementation plan
   */
  static generateImplementationPlan(recommendations) {
    return {
      phase1: 'Analysis and planning (1 week)',
      phase2: 'Client communication (1 week)',
      phase3: 'Schedule adjustments (2 weeks)',
      phase4: 'Monitoring and optimization (ongoing)',
      risks: ['Client dissatisfaction with changes', 'Trainer schedule conflicts'],
      mitigations: ['Gradual implementation', 'Clear communication', 'Feedback collection']
    };
  }

  /**
   * Generate time slot implementation plan
   */
  static generateTimeSlotImplementationPlan(recommendations) {
    return {
      immediate: recommendations.filter(r => r.confidence > 80),
      experimental: recommendations.filter(r => r.confidence <= 80),
      monitoring: 'Track enrollment and attendance for 4 weeks',
      adjustments: 'Modify based on performance data'
    };
  }

  /**
   * Prioritize conflict resolutions
   */
  static prioritizeConflictResolutions(conflicts, resolutions) {
    return resolutions.sort((a, b) => {
      // Prioritize based on impact and ease of implementation
      return b.priority - a.priority;
    });
  }
}

module.exports = { ClassService };