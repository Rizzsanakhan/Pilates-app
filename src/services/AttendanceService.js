/**
 * AttendanceService - Pilates Studio Management App
 * 
 * Purpose: Business logic layer for attendance tracking, analytics, and reporting
 * Handles: Attendance recording, analytics, performance insights, and business intelligence
 * 
 * Generated: 2025-09-27
 */

const { Attendance } = require('../models/Attendance');
const { ClassEnrollment } = require('../models/ClassEnrollment');
const { Class } = require('../models/Class');
const { Client } = require('../models/Client');

/**
 * AttendanceService Class
 * Encapsulates all business logic related to attendance tracking and analytics
 */
class AttendanceService {

  /**
   * Record attendance with comprehensive validation
   */
  static async recordAttendance(attendanceData) {
    try {
      const { clientId, classId, attendanceStatus, notes } = attendanceData;

      // Validate enrollment exists
      const enrollment = await ClassEnrollment.findByClientAndClass(clientId, classId);
      if (!enrollment) {
        return {
          success: false,
          error: 'Client is not enrolled in this class',
          code: 'NOT_ENROLLED'
        };
      }

      if (enrollment.enrollmentStatus !== 'enrolled') {
        return {
          success: false,
          error: 'Client is not actively enrolled (may be waitlisted)',
          code: 'NOT_ACTIVE_ENROLLMENT'
        };
      }

      // Check for existing attendance record
      const existingAttendance = await Attendance.findByClientAndClass(clientId, classId);
      if (existingAttendance) {
        return {
          success: false,
          error: 'Attendance already recorded for this client and class',
          code: 'ATTENDANCE_EXISTS',
          data: { existingAttendance: existingAttendance.toJSON() }
        };
      }

      // Get class and client information for validation
      const [classInfo, client] = await Promise.all([
        Class.findById(classId),
        Client.findById(clientId)
      ]);

      // Business rule validations
      const validation = AttendanceService.validateAttendanceRecording(classInfo, client, attendanceData);
      if (!validation.valid) {
        return {
          success: false,
          error: validation.reason,
          code: validation.code
        };
      }

      const attendance = await Attendance.create({
        clientId,
        classId,
        enrollmentId: enrollment.id,
        attendanceStatus,
        notes,
        recordedAt: new Date()
      });

      // Update attendance metrics
      await AttendanceService.updateAttendanceMetrics(clientId, classId, attendanceStatus);

      // Generate attendance insights
      const insights = await AttendanceService.generateAttendanceInsights(
        attendance, 
        classInfo, 
        client, 
        enrollment
      );

      return {
        success: true,
        data: {
          attendance: attendance.toJSON(),
          insights,
          recommendations: AttendanceService.generatePostAttendanceRecommendations(
            attendance, 
            classInfo, 
            client
          )
        },
        message: `Attendance recorded: ${attendanceStatus}`
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'ATTENDANCE_RECORDING_FAILED'
      };
    }
  }

  /**
   * Update existing attendance record
   */
  static async updateAttendance(attendanceId, updates) {
    try {
      const attendance = await Attendance.findById(attendanceId);
      if (!attendance) {
        return {
          success: false,
          error: 'Attendance record not found',
          code: 'ATTENDANCE_NOT_FOUND'
        };
      }

      const oldStatus = attendance.attendanceStatus;
      const updatedAttendance = await Attendance.update(attendanceId, updates);

      // If status changed, update metrics
      if (updates.attendanceStatus && updates.attendanceStatus !== oldStatus) {
        await AttendanceService.adjustAttendanceMetrics(
          attendance.clientId, 
          attendance.classId, 
          oldStatus, 
          updates.attendanceStatus
        );
      }

      return {
        success: true,
        data: {
          attendance: updatedAttendance.toJSON(),
          changes: AttendanceService.generateChangesSummary(attendance, updates)
        },
        message: 'Attendance updated successfully'
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'ATTENDANCE_UPDATE_FAILED'
      };
    }
  }

  /**
   * Get client attendance history with analytics
   */
  static async getClientAttendance(clientId, options = {}) {
    try {
      const client = await Client.findById(clientId);
      if (!client) {
        return {
          success: false,
          error: 'Client not found',
          code: 'CLIENT_NOT_FOUND'
        };
      }

      const result = await Attendance.search({ 
        clientId, 
        ...options 
      });

      // Generate comprehensive analytics
      const analytics = await AttendanceService.generateClientAttendanceAnalytics(
        clientId, 
        result.attendance
      );

      // Get attendance patterns
      const patterns = AttendanceService.analyzeClientAttendancePatterns(result.attendance);

      // Generate insights and recommendations
      const insights = AttendanceService.generateClientAttendanceInsights(analytics, patterns);

      return {
        success: true,
        data: {
          client: client.toSummaryJSON(),
          attendance: result.attendance.map(a => a.toJSON()),
          pagination: result.pagination,
          analytics,
          patterns,
          insights,
          recommendations: AttendanceService.generateClientRecommendations(analytics, patterns, client)
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'CLIENT_ATTENDANCE_FAILED'
      };
    }
  }

  /**
   * Get class attendance with detailed analytics
   */
  static async getClassAttendance(classId, options = {}) {
    try {
      const classInfo = await Class.findById(classId);
      if (!classInfo) {
        return {
          success: false,
          error: 'Class not found',
          code: 'CLASS_NOT_FOUND'
        };
      }

      const result = await Attendance.search({ 
        classId, 
        ...options 
      });

      // Get enrolled students for context
      const enrolledStudents = await ClassEnrollment.getEnrolledStudents(classId);

      // Generate attendance analytics
      const analytics = await AttendanceService.generateClassAttendanceAnalytics(
        classId, 
        result.attendance, 
        enrolledStudents
      );

      // Analyze patterns
      const patterns = AttendanceService.analyzeClassAttendancePatterns(result.attendance);

      return {
        success: true,
        data: {
          class: classInfo.toJSON(),
          attendance: result.attendance.map(a => a.toJSON()),
          enrolledCount: enrolledStudents.length,
          analytics,
          patterns,
          insights: AttendanceService.generateClassAttendanceInsights(analytics, patterns, classInfo),
          recommendations: AttendanceService.generateClassRecommendations(analytics, patterns, classInfo)
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'CLASS_ATTENDANCE_FAILED'
      };
    }
  }

  /**
   * Get comprehensive attendance analytics
   */
  static async getAttendanceAnalytics(analyticsParams = {}) {
    try {
      const { 
        dateRange = {}, 
        groupBy = 'month',
        includeProjections = false,
        includeComparisons = false 
      } = analyticsParams;

      const startDate = dateRange.startDate || new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
      const endDate = dateRange.endDate || new Date();

      // Get attendance analytics
      const analytics = await Attendance.getAnalytics({
        dateRange: { startDate, endDate },
        groupBy
      });

      // Generate insights
      const insights = AttendanceService.generateAnalyticsInsights(analytics);

      // Calculate KPIs
      const kpis = AttendanceService.calculateAttendanceKPIs(analytics);

      let projections = null;
      if (includeProjections) {
        projections = AttendanceService.generateAttendanceProjections(analytics);
      }

      let comparisons = null;
      if (includeComparisons) {
        comparisons = await AttendanceService.generatePeriodComparisons(startDate, endDate, groupBy);
      }

      return {
        success: true,
        data: {
          period: { startDate, endDate },
          analytics,
          insights,
          kpis,
          projections,
          comparisons,
          recommendations: AttendanceService.generateAnalyticsRecommendations(analytics, insights, kpis)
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
   * Generate attendance reports
   */
  static async generateAttendanceReport(reportParams = {}) {
    try {
      const { 
        reportType = 'summary',
        dateRange = {},
        groupBy = 'month',
        includeDetails = false 
      } = reportParams;

      const startDate = dateRange.startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const endDate = dateRange.endDate || new Date();

      let reportData = {};

      switch (reportType) {
        case 'summary':
          reportData = await AttendanceService.generateSummaryReport(startDate, endDate);
          break;
        case 'detailed':
          reportData = await AttendanceService.generateDetailedReport(startDate, endDate, includeDetails);
          break;
        case 'client':
          reportData = await AttendanceService.generateClientReport(startDate, endDate, reportParams.clientId);
          break;
        case 'class':
          reportData = await AttendanceService.generateClassReport(startDate, endDate, reportParams.classId);
          break;
        case 'trainer':
          reportData = await AttendanceService.generateTrainerReport(startDate, endDate, reportParams.trainerId);
          break;
        default:
          throw new Error(`Invalid report type: ${reportType}`);
      }

      return {
        success: true,
        data: {
          reportType,
          period: { startDate, endDate },
          generatedAt: new Date(),
          ...reportData
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'REPORT_GENERATION_FAILED'
      };
    }
  }

  /**
   * Track attendance patterns and predict no-shows
   */
  static async predictNoShows(predictionParams = {}) {
    try {
      const { classId, dateRange = {} } = predictionParams;

      // Get historical attendance data
      const historicalData = await AttendanceService.getHistoricalAttendanceData(classId, dateRange);

      // Analyze patterns
      const patterns = AttendanceService.analyzeNoShowPatterns(historicalData);

      // Generate predictions
      const predictions = AttendanceService.generateNoShowPredictions(patterns, classId);

      // Get enrolled students for current predictions
      let currentPredictions = [];
      if (classId) {
        const enrolledStudents = await ClassEnrollment.getEnrolledStudents(classId);
        currentPredictions = await AttendanceService.predictCurrentClassNoShows(
          enrolledStudents, 
          patterns
        );
      }

      return {
        success: true,
        data: {
          patterns,
          predictions,
          currentPredictions,
          recommendations: AttendanceService.generateNoShowRecommendations(patterns, predictions),
          accuracy: AttendanceService.calculatePredictionAccuracy(patterns)
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'NO_SHOW_PREDICTION_FAILED'
      };
    }
  }

  /**
   * Bulk attendance recording
   */
  static async recordBulkAttendance(bulkAttendanceData) {
    try {
      const { classId, attendanceRecords } = bulkAttendanceData;

      if (!Array.isArray(attendanceRecords) || attendanceRecords.length === 0) {
        return {
          success: false,
          error: 'No attendance records provided',
          code: 'INVALID_ATTENDANCE_LIST'
        };
      }

      const results = {
        successful: [],
        failed: [],
        skipped: []
      };

      for (const record of attendanceRecords) {
        const attendanceResult = await AttendanceService.recordAttendance({
          classId,
          ...record
        });

        if (attendanceResult.success) {
          results.successful.push({
            clientId: record.clientId,
            attendance: attendanceResult.data.attendance
          });
        } else if (attendanceResult.code === 'ATTENDANCE_EXISTS') {
          results.skipped.push({
            clientId: record.clientId,
            reason: 'Already recorded'
          });
        } else {
          results.failed.push({
            clientId: record.clientId,
            error: attendanceResult.error,
            code: attendanceResult.code
          });
        }
      }

      return {
        success: true,
        data: {
          results,
          summary: {
            total: attendanceRecords.length,
            recorded: results.successful.length,
            skipped: results.skipped.length,
            failed: results.failed.length
          }
        },
        message: `Bulk attendance completed: ${results.successful.length} recorded, ${results.skipped.length} skipped, ${results.failed.length} failed`
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'BULK_ATTENDANCE_FAILED'
      };
    }
  }

  /**
   * Helper Methods
   */

  /**
   * Validate attendance recording
   */
  static validateAttendanceRecording(classInfo, client, attendanceData) {
    // Check if class is active
    if (!classInfo.isActive) {
      return {
        valid: false,
        reason: 'Cannot record attendance for inactive class',
        code: 'CLASS_INACTIVE'
      };
    }

    // Check if client is active
    if (!client.isActive) {
      return {
        valid: false,
        reason: 'Cannot record attendance for inactive client',
        code: 'CLIENT_INACTIVE'
      };
    }

    // Validate attendance status
    const validStatuses = ['present', 'absent', 'late', 'left_early'];
    if (!validStatuses.includes(attendanceData.attendanceStatus)) {
      return {
        valid: false,
        reason: `Invalid attendance status. Must be one of: ${validStatuses.join(', ')}`,
        code: 'INVALID_ATTENDANCE_STATUS'
      };
    }

    return { valid: true };
  }

  /**
   * Update attendance metrics
   */
  static async updateAttendanceMetrics(clientId, classId, attendanceStatus) {
    // Update client metrics
    await Client.updateAttendanceStats(clientId, attendanceStatus);
    
    // Update class metrics
    await Class.updateAttendanceStats(classId, attendanceStatus);
  }

  /**
   * Adjust attendance metrics for status changes
   */
  static async adjustAttendanceMetrics(clientId, classId, oldStatus, newStatus) {
    // Reverse old status
    await Client.reverseAttendanceStats(clientId, oldStatus);
    await Class.reverseAttendanceStats(classId, oldStatus);
    
    // Apply new status
    await Client.updateAttendanceStats(clientId, newStatus);
    await Class.updateAttendanceStats(classId, newStatus);
  }

  /**
   * Generate attendance insights
   */
  static async generateAttendanceInsights(attendance, classInfo, client, enrollment) {
    const insights = [];

    // First attendance insight
    const clientAttendanceCount = await Attendance.getClientAttendanceCount(client.id);
    if (clientAttendanceCount === 1) {
      insights.push({
        type: 'milestone',
        message: 'First class attendance for this client',
        suggestion: 'Provide extra attention and follow up for experience feedback'
      });
    }

    // Attendance status insights
    if (attendance.attendanceStatus === 'late') {
      insights.push({
        type: 'punctuality',
        message: 'Client arrived late',
        suggestion: 'Discuss arrival time expectations and barriers'
      });
    } else if (attendance.attendanceStatus === 'left_early') {
      insights.push({
        type: 'engagement',
        message: 'Client left early',
        suggestion: 'Check for health concerns or class difficulty issues'
      });
    } else if (attendance.attendanceStatus === 'present') {
      insights.push({
        type: 'positive',
        message: 'Full attendance recorded',
        suggestion: 'Positive engagement - consider upselling or referral request'
      });
    }

    return insights;
  }

  /**
   * Generate post-attendance recommendations
   */
  static generatePostAttendanceRecommendations(attendance, classInfo, client) {
    const recommendations = [];

    if (attendance.attendanceStatus === 'present') {
      recommendations.push({
        type: 'follow_up',
        title: 'Post-Class Check-in',
        description: 'Follow up on class experience and progress',
        priority: 'medium'
      });
    } else if (attendance.attendanceStatus === 'absent') {
      recommendations.push({
        type: 'engagement',
        title: 'Absence Follow-up',
        description: 'Contact client to understand absence and prevent churn',
        priority: 'high'
      });
    }

    recommendations.push({
      type: 'analytics',
      title: 'Update Client Profile',
      description: 'Record any observations or progress notes',
      priority: 'low'
    });

    return recommendations;
  }

  /**
   * Generate client attendance analytics
   */
  static async generateClientAttendanceAnalytics(clientId, attendanceRecords) {
    const analytics = {
      totalClasses: attendanceRecords.length,
      attendanceRate: 0,
      statusDistribution: {},
      monthlyTrends: {},
      streaks: {
        current: 0,
        longest: 0
      },
      averageGap: 0
    };

    if (attendanceRecords.length === 0) return analytics;

    // Status distribution
    attendanceRecords.forEach(attendance => {
      const status = attendance.attendanceStatus;
      analytics.statusDistribution[status] = (analytics.statusDistribution[status] || 0) + 1;
    });

    // Calculate attendance rate (present + late = attended)
    const attendedCount = (analytics.statusDistribution.present || 0) + 
                         (analytics.statusDistribution.late || 0);
    analytics.attendanceRate = Math.round((attendedCount / attendanceRecords.length) * 100);

    // Monthly trends
    attendanceRecords.forEach(attendance => {
      const month = attendance.recordedAt.toISOString().substring(0, 7);
      if (!analytics.monthlyTrends[month]) {
        analytics.monthlyTrends[month] = { total: 0, attended: 0 };
      }
      analytics.monthlyTrends[month].total++;
      if (['present', 'late'].includes(attendance.attendanceStatus)) {
        analytics.monthlyTrends[month].attended++;
      }
    });

    // Calculate streaks
    analytics.streaks = AttendanceService.calculateAttendanceStreaks(attendanceRecords);

    return analytics;
  }

  /**
   * Analyze client attendance patterns
   */
  static analyzeClientAttendancePatterns(attendanceRecords) {
    const patterns = {
      preferredDays: {},
      preferredTimes: {},
      seasonalTrends: {},
      consistency: 0
    };

    attendanceRecords.forEach(attendance => {
      // Day preferences (would need class info)
      const dayOfWeek = attendance.recordedAt.getDay();
      const dayName = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dayOfWeek];
      patterns.preferredDays[dayName] = (patterns.preferredDays[dayName] || 0) + 1;

      // Seasonal trends
      const month = attendance.recordedAt.getMonth();
      const season = AttendanceService.getSeasonFromMonth(month);
      patterns.seasonalTrends[season] = (patterns.seasonalTrends[season] || 0) + 1;
    });

    // Calculate consistency score
    patterns.consistency = AttendanceService.calculateConsistencyScore(attendanceRecords);

    return patterns;
  }

  /**
   * Generate client attendance insights
   */
  static generateClientAttendanceInsights(analytics, patterns) {
    const insights = [];

    // Attendance rate insights
    if (analytics.attendanceRate >= 90) {
      insights.push({
        type: 'excellence',
        message: 'Exceptional attendance rate - highly committed client',
        category: 'positive'
      });
    } else if (analytics.attendanceRate < 70) {
      insights.push({
        type: 'concern',
        message: 'Low attendance rate may indicate barriers or disengagement',
        category: 'warning'
      });
    }

    // Pattern insights
    const mostPreferredDay = Object.entries(patterns.preferredDays)
      .sort(([,a], [,b]) => b - a)[0];
    
    if (mostPreferredDay) {
      insights.push({
        type: 'preference',
        message: `Client shows preference for ${mostPreferredDay[0]} classes`,
        category: 'insight'
      });
    }

    // Consistency insights
    if (patterns.consistency >= 80) {
      insights.push({
        type: 'consistency',
        message: 'Strong attendance consistency - predictable schedule',
        category: 'positive'
      });
    } else if (patterns.consistency < 50) {
      insights.push({
        type: 'inconsistency',
        message: 'Irregular attendance pattern - may need schedule adjustment',
        category: 'opportunity'
      });
    }

    return insights;
  }

  /**
   * Generate client recommendations
   */
  static generateClientRecommendations(analytics, patterns, client) {
    const recommendations = [];

    if (analytics.attendanceRate < 70) {
      recommendations.push({
        type: 'engagement',
        title: 'Improve Attendance',
        description: 'Schedule check-in to discuss barriers and motivations',
        priority: 'high'
      });
    }

    if (patterns.consistency < 60) {
      recommendations.push({
        type: 'scheduling',
        title: 'Schedule Optimization',
        description: 'Work with client to find more suitable class times',
        priority: 'medium'
      });
    }

    if (analytics.attendanceRate >= 85) {
      recommendations.push({
        type: 'retention',
        title: 'Loyalty Program',
        description: 'Consider offering loyalty benefits or referral incentives',
        priority: 'low'
      });
    }

    return recommendations;
  }

  /**
   * Generate class attendance analytics
   */
  static async generateClassAttendanceAnalytics(classId, attendanceRecords, enrolledStudents) {
    const analytics = {
      totalSessions: attendanceRecords.length,
      averageAttendanceRate: 0,
      enrollmentCapacity: enrolledStudents.length,
      statusDistribution: {},
      trends: {}
    };

    if (attendanceRecords.length === 0) return analytics;

    // Status distribution
    attendanceRecords.forEach(attendance => {
      const status = attendance.attendanceStatus;
      analytics.statusDistribution[status] = (analytics.statusDistribution[status] || 0) + 1;
    });

    // Calculate average attendance rate
    const attendedCount = (analytics.statusDistribution.present || 0) + 
                         (analytics.statusDistribution.late || 0);
    analytics.averageAttendanceRate = Math.round((attendedCount / attendanceRecords.length) * 100);

    return analytics;
  }

  /**
   * Analyze class attendance patterns
   */
  static analyzeClassAttendancePatterns(attendanceRecords) {
    const patterns = {
      peakAttendanceDays: {},
      noShowPatterns: {},
      seasonalVariation: {}
    };

    // Group by day and analyze
    const dayGroups = {};
    attendanceRecords.forEach(attendance => {
      const dayKey = attendance.recordedAt.toISOString().substring(0, 10);
      if (!dayGroups[dayKey]) {
        dayGroups[dayKey] = { total: 0, present: 0 };
      }
      dayGroups[dayKey].total++;
      if (['present', 'late'].includes(attendance.attendanceStatus)) {
        dayGroups[dayKey].present++;
      }
    });

    // Calculate attendance rates by day
    Object.entries(dayGroups).forEach(([day, data]) => {
      const rate = data.total > 0 ? (data.present / data.total) * 100 : 0;
      patterns.peakAttendanceDays[day] = Math.round(rate);
    });

    return patterns;
  }

  /**
   * Generate class attendance insights
   */
  static generateClassAttendanceInsights(analytics, patterns, classInfo) {
    const insights = [];

    if (analytics.averageAttendanceRate >= 85) {
      insights.push({
        type: 'success',
        message: 'Excellent class attendance rate',
        category: 'positive'
      });
    } else if (analytics.averageAttendanceRate < 70) {
      insights.push({
        type: 'concern',
        message: 'Low attendance rate needs investigation',
        category: 'warning'
      });
    }

    // No-show insights
    const noShowRate = (analytics.statusDistribution.absent || 0) / analytics.totalSessions * 100;
    if (noShowRate > 20) {
      insights.push({
        type: 'no_show',
        message: `High no-show rate of ${Math.round(noShowRate)}%`,
        category: 'concern'
      });
    }

    return insights;
  }

  /**
   * Generate class recommendations
   */
  static generateClassRecommendations(analytics, patterns, classInfo) {
    const recommendations = [];

    if (analytics.averageAttendanceRate < 70) {
      recommendations.push({
        type: 'engagement',
        title: 'Improve Class Engagement',
        description: 'Review class content, timing, and client feedback',
        priority: 'high'
      });
    }

    const noShowRate = (analytics.statusDistribution.absent || 0) / analytics.totalSessions * 100;
    if (noShowRate > 15) {
      recommendations.push({
        type: 'retention',
        title: 'Reduce No-Shows',
        description: 'Implement reminder system and investigate barriers',
        priority: 'medium'
      });
    }

    return recommendations;
  }

  /**
   * Generate analytics insights
   */
  static generateAnalyticsInsights(analytics) {
    const insights = [];

    // Overall trends
    if (analytics.trends && analytics.trends.direction === 'increasing') {
      insights.push({
        type: 'growth',
        message: 'Positive attendance trend across the studio',
        category: 'positive'
      });
    } else if (analytics.trends && analytics.trends.direction === 'decreasing') {
      insights.push({
        type: 'decline',
        message: 'Declining attendance trend requires attention',
        category: 'concern'
      });
    }

    // Rate analysis
    if (analytics.summary && analytics.summary.attendanceRate >= 80) {
      insights.push({
        type: 'performance',
        message: 'Strong overall attendance performance',
        category: 'positive'
      });
    }

    return insights;
  }

  /**
   * Calculate attendance KPIs
   */
  static calculateAttendanceKPIs(analytics) {
    return {
      overallAttendanceRate: analytics.summary ? analytics.summary.attendanceRate : 0,
      noShowRate: analytics.summary ? analytics.summary.noShowRate : 0,
      lateArrivalRate: analytics.summary ? analytics.summary.lateRate : 0,
      consistencyScore: 75, // Placeholder - would calculate from actual patterns
      engagementTrend: analytics.trends ? analytics.trends.direction : 'stable',
      predictabilityScore: 80 // Placeholder - would calculate from pattern analysis
    };
  }

  /**
   * Generate attendance projections
   */
  static generateAttendanceProjections(analytics) {
    // Simple projection based on trends
    const projections = {
      nextMonth: {
        expectedAttendance: analytics.summary ? Math.round(analytics.summary.totalSessions * 1.05) : 0,
        confidence: 'medium'
      },
      nextQuarter: {
        expectedAttendance: analytics.summary ? Math.round(analytics.summary.totalSessions * 3 * 1.1) : 0,
        confidence: 'low'
      }
    };

    return projections;
  }

  /**
   * Generate period comparisons
   */
  static async generatePeriodComparisons(startDate, endDate, groupBy) {
    // Compare with previous period
    const periodLength = endDate - startDate;
    const previousEndDate = new Date(startDate - 1);
    const previousStartDate = new Date(previousEndDate - periodLength);

    const [currentData, previousData] = await Promise.all([
      Attendance.getAnalytics({ 
        dateRange: { startDate, endDate }, 
        groupBy 
      }),
      Attendance.getAnalytics({ 
        dateRange: { startDate: previousStartDate, endDate: previousEndDate }, 
        groupBy 
      })
    ]);

    return {
      current: currentData.summary,
      previous: previousData.summary,
      change: {
        attendanceRate: currentData.summary.attendanceRate - previousData.summary.attendanceRate,
        totalSessions: currentData.summary.totalSessions - previousData.summary.totalSessions
      }
    };
  }

  /**
   * Generate analytics recommendations
   */
  static generateAnalyticsRecommendations(analytics, insights, kpis) {
    const recommendations = [];

    if (kpis.noShowRate > 15) {
      recommendations.push({
        type: 'policy',
        title: 'Implement No-Show Policy',
        description: 'Consider penalties or deposit requirements for repeated no-shows',
        priority: 'medium'
      });
    }

    if (kpis.overallAttendanceRate < 75) {
      recommendations.push({
        type: 'engagement',
        title: 'Studio-Wide Engagement Initiative',
        description: 'Launch campaign to improve overall attendance rates',
        priority: 'high'
      });
    }

    return recommendations;
  }

  /**
   * Generate summary report
   */
  static async generateSummaryReport(startDate, endDate) {
    const analytics = await Attendance.getAnalytics({
      dateRange: { startDate, endDate },
      groupBy: 'month'
    });

    return {
      summary: analytics.summary,
      trends: analytics.trends,
      topPerformingClasses: [], // Would get from actual data
      insights: AttendanceService.generateAnalyticsInsights(analytics)
    };
  }

  /**
   * Generate detailed report
   */
  static async generateDetailedReport(startDate, endDate, includeDetails) {
    const [analytics, allAttendance] = await Promise.all([
      Attendance.getAnalytics({
        dateRange: { startDate, endDate },
        groupBy: 'day'
      }),
      includeDetails ? Attendance.search({
        dateRange: { startDate, endDate },
        limit: 1000
      }) : Promise.resolve({ attendance: [] })
    ]);

    return {
      analytics,
      details: includeDetails ? allAttendance.attendance.map(a => a.toJSON()) : null,
      breakdown: analytics.breakdown
    };
  }

  /**
   * Calculate attendance streaks
   */
  static calculateAttendanceStreaks(attendanceRecords) {
    let currentStreak = 0;
    let longestStreak = 0;
    let tempStreak = 0;

    // Sort by date
    const sortedRecords = [...attendanceRecords].sort((a, b) => 
      new Date(a.recordedAt) - new Date(b.recordedAt)
    );

    sortedRecords.forEach((record, i) => {
      const attended = ['present', 'late'].includes(record.attendanceStatus);
      
      if (attended) {
        tempStreak++;
        longestStreak = Math.max(longestStreak, tempStreak);
        
        // If this is the most recent record, it's part of current streak
        if (i === sortedRecords.length - 1) {
          currentStreak = tempStreak;
        }
      } else {
        tempStreak = 0;
      }
    });

    return { current: currentStreak, longest: longestStreak };
  }

  /**
   * Get season from month
   */
  static getSeasonFromMonth(month) {
    if (month >= 2 && month <= 4) return 'Spring';
    if (month >= 5 && month <= 7) return 'Summer';
    if (month >= 8 && month <= 10) return 'Fall';
    return 'Winter';
  }

  /**
   * Calculate consistency score
   */
  static calculateConsistencyScore(attendanceRecords) {
    if (attendanceRecords.length < 3) return 0;

    // Calculate variance in attendance gaps
    const dates = attendanceRecords
      .map(r => new Date(r.recordedAt))
      .sort((a, b) => a - b);

    const gaps = [];
    for (let i = 1; i < dates.length; i++) {
      const gap = (dates[i] - dates[i-1]) / (1000 * 60 * 60 * 24); // days
      gaps.push(gap);
    }

    if (gaps.length === 0) return 0;

    const avgGap = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
    const variance = gaps.reduce((sum, gap) => sum + Math.pow(gap - avgGap, 2), 0) / gaps.length;
    const standardDeviation = Math.sqrt(variance);

    // Convert to score (lower deviation = higher consistency)
    const consistencyScore = Math.max(0, 100 - (standardDeviation / avgGap) * 100);
    return Math.round(consistencyScore);
  }

  /**
   * Generate changes summary
   */
  static generateChangesSummary(originalAttendance, updates) {
    const changes = [];

    Object.keys(updates).forEach(key => {
      if (originalAttendance[key] !== updates[key]) {
        changes.push({
          field: key,
          from: originalAttendance[key],
          to: updates[key]
        });
      }
    });

    return changes;
  }

  /**
   * Get historical attendance data
   */
  static async getHistoricalAttendanceData(classId, dateRange) {
    const searchParams = classId ? { classId } : {};
    if (dateRange.startDate) searchParams.startDate = dateRange.startDate;
    if (dateRange.endDate) searchParams.endDate = dateRange.endDate;

    const result = await Attendance.search(searchParams);
    return result.attendance;
  }

  /**
   * Analyze no-show patterns
   */
  static analyzeNoShowPatterns(historicalData) {
    const patterns = {
      riskFactors: {},
      clientRiskScores: {},
      timePatterns: {},
      overallNoShowRate: 0
    };

    const totalRecords = historicalData.length;
    const noShows = historicalData.filter(r => r.attendanceStatus === 'absent');
    
    patterns.overallNoShowRate = totalRecords > 0 ? (noShows.length / totalRecords) * 100 : 0;

    // Analyze by client
    const clientStats = {};
    historicalData.forEach(record => {
      if (!clientStats[record.clientId]) {
        clientStats[record.clientId] = { total: 0, noShows: 0 };
      }
      clientStats[record.clientId].total++;
      if (record.attendanceStatus === 'absent') {
        clientStats[record.clientId].noShows++;
      }
    });

    // Calculate risk scores
    Object.entries(clientStats).forEach(([clientId, stats]) => {
      const noShowRate = stats.total > 0 ? (stats.noShows / stats.total) * 100 : 0;
      patterns.clientRiskScores[clientId] = {
        noShowRate: Math.round(noShowRate),
        riskLevel: noShowRate > 30 ? 'high' : noShowRate > 15 ? 'medium' : 'low'
      };
    });

    return patterns;
  }

  /**
   * Generate no-show predictions
   */
  static generateNoShowPredictions(patterns, classId) {
    const predictions = {
      expectedNoShowRate: patterns.overallNoShowRate,
      riskMitigation: [],
      recommendedActions: []
    };

    if (patterns.overallNoShowRate > 20) {
      predictions.riskMitigation.push('High no-show risk class');
      predictions.recommendedActions.push('Send reminders 24 hours before');
      predictions.recommendedActions.push('Consider overbooking by 10%');
    }

    return predictions;
  }

  /**
   * Predict current class no-shows
   */
  static async predictCurrentClassNoShows(enrolledStudents, patterns) {
    const predictions = [];

    enrolledStudents.forEach(enrollment => {
      const clientRisk = patterns.clientRiskScores[enrollment.clientId];
      if (clientRisk) {
        predictions.push({
          clientId: enrollment.clientId,
          clientName: enrollment.clientName,
          riskLevel: clientRisk.riskLevel,
          noShowProbability: clientRisk.noShowRate,
          recommendation: clientRisk.riskLevel === 'high' ? 
            'Send personal reminder' : 
            'Standard reminder sufficient'
        });
      }
    });

    return predictions.sort((a, b) => b.noShowProbability - a.noShowProbability);
  }

  /**
   * Generate no-show recommendations
   */
  static generateNoShowRecommendations(patterns, predictions) {
    const recommendations = [];

    if (patterns.overallNoShowRate > 15) {
      recommendations.push({
        type: 'policy',
        title: 'Implement Reminder System',
        description: 'Send automated reminders 24 and 2 hours before class',
        priority: 'high'
      });
    }

    if (patterns.overallNoShowRate > 25) {
      recommendations.push({
        type: 'policy',
        title: 'No-Show Policy',
        description: 'Consider implementing penalties for repeated no-shows',
        priority: 'medium'
      });
    }

    return recommendations;
  }

  /**
   * Calculate prediction accuracy
   */
  static calculatePredictionAccuracy(patterns) {
    // Placeholder - would compare historical predictions with actual outcomes
    return {
      accuracy: 75,
      dataPoints: patterns.clientRiskScores ? Object.keys(patterns.clientRiskScores).length : 0,
      reliability: 'medium'
    };
  }
}

module.exports = { AttendanceService };