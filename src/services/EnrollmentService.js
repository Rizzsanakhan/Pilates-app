/**
 * EnrollmentService - Pilates Studio Management App
 * 
 * Purpose: Business logic layer for class enrollment, waitlist management, and automatic promotions
 * Handles: Enrollment workflows, capacity validation, waitlist processing, analytics, and business rules
 * 
 * Generated: 2025-09-27
 */

const { ClassEnrollment } = require('../models/ClassEnrollment');
const { Class } = require('../models/Class');
const { Client } = require('../models/Client');
const { PackageAssignment } = require('../models/PackageAssignment');

/**
 * EnrollmentService Class
 * Encapsulates all business logic related to class enrollment and waitlist management
 */
class EnrollmentService {

  /**
   * Enroll client in class with comprehensive validation
   */
  static async enrollClient(enrollmentData) {
    try {
      const { clientId, classId, enrollmentType = 'regular' } = enrollmentData;

      // Validate client exists and is active
      const client = await Client.findById(clientId);
      if (!client) {
        return {
          success: false,
          error: 'Client not found',
          code: 'CLIENT_NOT_FOUND'
        };
      }

      if (!client.isActive) {
        return {
          success: false,
          error: 'Cannot enroll inactive client',
          code: 'CLIENT_INACTIVE'
        };
      }

      // Validate class exists and is active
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
          error: 'Cannot enroll in inactive class',
          code: 'CLASS_INACTIVE'
        };
      }

      // Check for existing enrollment
      const existingEnrollment = await ClassEnrollment.findByClientAndClass(clientId, classId);
      if (existingEnrollment) {
        return {
          success: false,
          error: 'Client is already enrolled in this class',
          code: 'ALREADY_ENROLLED',
          data: { existingEnrollment: existingEnrollment.toJSON() }
        };
      }

      // Business rule: Check client eligibility
      const eligibilityCheck = await EnrollmentService.checkEnrollmentEligibility(client, classInfo);
      if (!eligibilityCheck.eligible) {
        return {
          success: false,
          error: eligibilityCheck.reason,
          code: eligibilityCheck.code,
          data: eligibilityCheck.details
        };
      }

      // Check capacity and determine enrollment status
      const capacityInfo = await EnrollmentService.checkClassCapacity(classInfo);
      const finalEnrollmentType = capacityInfo.hasSpots ? 'enrolled' : 'waitlisted';

      // Validate package sessions if enrolled (not waitlisted)
      let packageValidation = null;
      if (finalEnrollmentType === 'enrolled') {
        packageValidation = await EnrollmentService.validateAndReservePackageSession(client, classInfo);
        if (!packageValidation.success) {
          return {
            success: false,
            error: packageValidation.error,
            code: packageValidation.code,
            data: packageValidation.data
          };
        }
      }

      const enrollmentDataWithStatus = {
        ...enrollmentData,
        enrollmentStatus: finalEnrollmentType,
        waitlistPosition: finalEnrollmentType === 'waitlisted' ? capacityInfo.waitlistPosition : null
      };

      const enrollment = await ClassEnrollment.create(enrollmentDataWithStatus);

      // Update class enrollment count if enrolled
      if (finalEnrollmentType === 'enrolled') {
        await Class.updateEnrollmentCount(classId, 1);
      }

      // Generate enrollment insights
      const insights = await EnrollmentService.generateEnrollmentInsights(enrollment, classInfo, client);

      return {
        success: true,
        data: {
          enrollment: enrollment.toJSON(),
          status: finalEnrollmentType,
          packageSession: packageValidation ? packageValidation.session : null,
          waitlistPosition: enrollmentDataWithStatus.waitlistPosition,
          insights,
          recommendations: EnrollmentService.generatePostEnrollmentRecommendations(enrollment, classInfo, client)
        },
        message: finalEnrollmentType === 'enrolled' ? 
          'Client enrolled successfully' : 
          `Client added to waitlist (position ${enrollmentDataWithStatus.waitlistPosition})`
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'ENROLLMENT_FAILED'
      };
    }
  }

  /**
   * Cancel enrollment with business rule handling
   */
  static async cancelEnrollment(enrollmentId, reason = null, initiatedBy = 'client') {
    try {
      const enrollment = await ClassEnrollment.findById(enrollmentId);
      if (!enrollment) {
        return {
          success: false,
          error: 'Enrollment not found',
          code: 'ENROLLMENT_NOT_FOUND'
        };
      }

      const classInfo = await Class.findById(enrollment.classId);
      const client = await Client.findById(enrollment.clientId);

      // Business rule: Check cancellation timing
      const cancellationCheck = EnrollmentService.checkCancellationPolicy(enrollment, classInfo);
      if (!cancellationCheck.allowed && initiatedBy === 'client') {
        return {
          success: false,
          error: cancellationCheck.reason,
          code: 'CANCELLATION_NOT_ALLOWED',
          data: { 
            policy: cancellationCheck.policy,
            timeRemaining: cancellationCheck.timeRemaining
          }
        };
      }

      const wasEnrolled = enrollment.enrollmentStatus === 'enrolled';
      
      // Cancel the enrollment
      const cancelledEnrollment = await ClassEnrollment.cancel(enrollmentId, reason, initiatedBy);

      // Handle package session refund if was enrolled
      let sessionRefund = null;
      if (wasEnrolled) {
        sessionRefund = await EnrollmentService.refundPackageSession(client, classInfo, cancellationCheck);
        
        // Update class enrollment count
        await Class.updateEnrollmentCount(enrollment.classId, -1);
      }

      // Process waitlist promotions if spot became available
      let waitlistPromotion = null;
      if (wasEnrolled) {
        waitlistPromotion = await EnrollmentService.processWaitlistPromotion(enrollment.classId);
      }

      return {
        success: true,
        data: {
          cancelledEnrollment: cancelledEnrollment.toJSON(),
          sessionRefund,
          waitlistPromotion,
          impact: {
            freedSpot: wasEnrolled,
            refundIssued: sessionRefund ? sessionRefund.success : false,
            waitlistPromoted: waitlistPromotion ? waitlistPromotion.promoted : false
          }
        },
        message: 'Enrollment cancelled successfully'
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'CANCELLATION_FAILED'
      };
    }
  }

  /**
   * Get client's enrollment history with analytics
   */
  static async getClientEnrollments(clientId, options = {}) {
    try {
      const client = await Client.findById(clientId);
      if (!client) {
        return {
          success: false,
          error: 'Client not found',
          code: 'CLIENT_NOT_FOUND'
        };
      }

      const result = await ClassEnrollment.getClientEnrollments(clientId, options);
      
      // Enrich with analytics
      const analytics = await EnrollmentService.generateClientEnrollmentAnalytics(result.enrollments);
      
      // Add current status summary
      const currentStatus = await EnrollmentService.getClientCurrentEnrollmentStatus(clientId);

      return {
        success: true,
        data: {
          client: client.toSummaryJSON(),
          enrollments: result.enrollments.map(e => e.toJSON()),
          pagination: result.pagination,
          analytics,
          currentStatus,
          insights: EnrollmentService.generateClientEnrollmentInsights(result.enrollments, analytics)
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'ENROLLMENT_HISTORY_FAILED'
      };
    }
  }

  /**
   * Get class enrollment details with waitlist
   */
  static async getClassEnrollments(classId, includeHistory = false) {
    try {
      const classInfo = await Class.findById(classId);
      if (!classInfo) {
        return {
          success: false,
          error: 'Class not found',
          code: 'CLASS_NOT_FOUND'
        };
      }

      const [enrolledStudents, waitlistedStudents] = await Promise.all([
        ClassEnrollment.getEnrolledStudents(classId),
        ClassEnrollment.getWaitlist(classId)
      ]);

      let enrollmentHistory = null;
      if (includeHistory) {
        enrollmentHistory = await ClassEnrollment.getClassEnrollmentHistory(classId);
      }

      // Generate enrollment analytics
      const analytics = await EnrollmentService.generateClassEnrollmentAnalytics(
        classId, 
        enrolledStudents, 
        waitlistedStudents
      );

      return {
        success: true,
        data: {
          class: classInfo.toJSON(),
          enrollment: {
            enrolled: enrolledStudents.map(e => e.toJSON()),
            waitlisted: waitlistedStudents.map(w => w.toJSON()),
            capacity: {
              current: enrolledStudents.length,
              maximum: classInfo.maxCapacity,
              available: classInfo.maxCapacity - enrolledStudents.length,
              waitlistCount: waitlistedStudents.length
            }
          },
          analytics,
          history: enrollmentHistory,
          insights: EnrollmentService.generateClassEnrollmentInsights(analytics, classInfo)
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'CLASS_ENROLLMENT_FAILED'
      };
    }
  }

  /**
   * Process waitlist promotions automatically
   */
  static async processWaitlistPromotions(classId = null) {
    try {
      let classesToProcess = [];
      
      if (classId) {
        classesToProcess = [await Class.findById(classId)];
      } else {
        // Get all classes with available spots and waitlists
        classesToProcess = await Class.search({ 
          hasWaitlist: true, 
          hasAvailableSpots: true 
        }).then(result => result.classes);
      }

      const promotionResults = [];

      for (const classInfo of classesToProcess) {
        if (!classInfo) continue;

        const availableSpots = classInfo.maxCapacity - classInfo.currentEnrollment;
        if (availableSpots <= 0) continue;

        const waitlist = await ClassEnrollment.getWaitlist(classInfo.id);
        if (waitlist.length === 0) continue;

        const promotionsToProcess = Math.min(availableSpots, waitlist.length);
        const processedPromotions = [];

        for (let i = 0; i < promotionsToProcess; i++) {
          const waitlistedEnrollment = waitlist[i];
          
          // Validate client still eligible and has package sessions
          const client = await Client.findById(waitlistedEnrollment.clientId);
          const eligibilityCheck = await EnrollmentService.checkEnrollmentEligibility(client, classInfo);
          
          if (eligibilityCheck.eligible) {
            // Reserve package session
            const packageValidation = await EnrollmentService.validateAndReservePackageSession(client, classInfo);
            
            if (packageValidation.success) {
              // Promote from waitlist to enrolled
              const promotion = await ClassEnrollment.promoteFromWaitlist(waitlistedEnrollment.id);
              await Class.updateEnrollmentCount(classInfo.id, 1);
              
              processedPromotions.push({
                enrollment: promotion.toJSON(),
                client: client.toSummaryJSON(),
                packageSession: packageValidation.session
              });
            }
          }
        }

        if (processedPromotions.length > 0) {
          promotionResults.push({
            classId: classInfo.id,
            className: classInfo.getDisplayName(),
            promotions: processedPromotions,
            spotsRemaining: availableSpots - processedPromotions.length
          });
        }
      }

      return {
        success: true,
        data: {
          promotionResults,
          summary: {
            classesProcessed: promotionResults.length,
            totalPromotions: promotionResults.reduce((sum, r) => sum + r.promotions.length, 0)
          }
        },
        message: `Processed ${promotionResults.reduce((sum, r) => sum + r.promotions.length, 0)} waitlist promotions`
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'WAITLIST_PROMOTION_FAILED'
      };
    }
  }

  /**
   * Get enrollment analytics for reporting
   */
  static async getEnrollmentAnalytics(analyticsParams = {}) {
    try {
      const { 
        dateRange = {}, 
        groupBy = 'month',
        includeProjections = false 
      } = analyticsParams;

      const startDate = dateRange.startDate || new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
      const endDate = dateRange.endDate || new Date();

      // Get enrollment trends
      const enrollmentTrends = await ClassEnrollment.getEnrollmentTrends({ 
        startDate, 
        endDate, 
        groupBy 
      });

      // Get waitlist analytics
      const waitlistAnalytics = await ClassEnrollment.getWaitlistAnalytics({ 
        startDate, 
        endDate 
      });

      // Get cancellation analytics
      const cancellationAnalytics = await ClassEnrollment.getCancellationAnalytics({ 
        startDate, 
        endDate 
      });

      // Generate insights
      const insights = EnrollmentService.generateEnrollmentAnalyticsInsights(
        enrollmentTrends,
        waitlistAnalytics,
        cancellationAnalytics
      );

      let projections = null;
      if (includeProjections) {
        projections = EnrollmentService.generateEnrollmentProjections(enrollmentTrends);
      }

      return {
        success: true,
        data: {
          period: { startDate, endDate },
          trends: enrollmentTrends,
          waitlist: waitlistAnalytics,
          cancellations: cancellationAnalytics,
          insights,
          projections,
          kpis: EnrollmentService.calculateEnrollmentKPIs(
            enrollmentTrends, 
            waitlistAnalytics, 
            cancellationAnalytics
          )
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
   * Bulk enrollment operations
   */
  static async bulkEnrollClients(bulkEnrollmentData) {
    try {
      const { clientIds, classId, enrollmentType = 'regular' } = bulkEnrollmentData;

      if (!Array.isArray(clientIds) || clientIds.length === 0) {
        return {
          success: false,
          error: 'No client IDs provided',
          code: 'INVALID_CLIENT_LIST'
        };
      }

      const results = {
        successful: [],
        failed: [],
        waitlisted: []
      };

      for (const clientId of clientIds) {
        const enrollmentResult = await EnrollmentService.enrollClient({
          clientId,
          classId,
          enrollmentType
        });

        if (enrollmentResult.success) {
          if (enrollmentResult.data.status === 'enrolled') {
            results.successful.push({
              clientId,
              enrollment: enrollmentResult.data.enrollment
            });
          } else {
            results.waitlisted.push({
              clientId,
              enrollment: enrollmentResult.data.enrollment,
              waitlistPosition: enrollmentResult.data.waitlistPosition
            });
          }
        } else {
          results.failed.push({
            clientId,
            error: enrollmentResult.error,
            code: enrollmentResult.code
          });
        }
      }

      return {
        success: true,
        data: {
          results,
          summary: {
            total: clientIds.length,
            enrolled: results.successful.length,
            waitlisted: results.waitlisted.length,
            failed: results.failed.length
          }
        },
        message: `Bulk enrollment completed: ${results.successful.length} enrolled, ${results.waitlisted.length} waitlisted, ${results.failed.length} failed`
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'BULK_ENROLLMENT_FAILED'
      };
    }
  }

  /**
   * Helper Methods
   */

  /**
   * Check enrollment eligibility
   */
  static async checkEnrollmentEligibility(client, classInfo) {
    // Check client package assignments
    const packageAssignments = await PackageAssignment.getClientActivePackages(client.id);
    
    if (packageAssignments.length === 0) {
      return {
        eligible: false,
        reason: 'Client has no active packages',
        code: 'NO_ACTIVE_PACKAGES',
        details: { suggestedAction: 'PURCHASE_PACKAGE' }
      };
    }

    // Check for compatible package with available sessions
    const compatiblePackages = packageAssignments.filter(pkg => {
      return pkg.sessionsRemaining > 0 && 
             (pkg.package.classLevel === 'all' || pkg.package.classLevel === classInfo.level);
    });

    if (compatiblePackages.length === 0) {
      return {
        eligible: false,
        reason: 'No compatible packages with available sessions',
        code: 'NO_COMPATIBLE_SESSIONS',
        details: { 
          packages: packageAssignments.map(pkg => ({
            name: pkg.package.name,
            sessionsRemaining: pkg.sessionsRemaining,
            level: pkg.package.classLevel
          })),
          suggestedAction: 'PURCHASE_COMPATIBLE_PACKAGE'
        }
      };
    }

    // Check class level compatibility
    const hasCompatibleLevel = compatiblePackages.some(pkg => 
      pkg.package.classLevel === 'all' || pkg.package.classLevel === classInfo.level
    );

    if (!hasCompatibleLevel) {
      return {
        eligible: false,
        reason: 'No packages compatible with class level',
        code: 'INCOMPATIBLE_LEVEL',
        details: {
          classLevel: classInfo.level,
          availableLevels: compatiblePackages.map(pkg => pkg.package.classLevel),
          suggestedAction: 'PURCHASE_LEVEL_APPROPRIATE_PACKAGE'
        }
      };
    }

    return {
      eligible: true,
      compatiblePackages: compatiblePackages.map(pkg => ({
        id: pkg.id,
        name: pkg.package.name,
        sessionsRemaining: pkg.sessionsRemaining
      }))
    };
  }

  /**
   * Check class capacity
   */
  static async checkClassCapacity(classInfo) {
    const currentEnrollment = classInfo.currentEnrollment || 0;
    const hasSpots = currentEnrollment < classInfo.maxCapacity;
    
    let waitlistPosition = null;
    if (!hasSpots) {
      const waitlist = await ClassEnrollment.getWaitlist(classInfo.id);
      waitlistPosition = waitlist.length + 1;
    }

    return {
      hasSpots,
      spotsAvailable: Math.max(0, classInfo.maxCapacity - currentEnrollment),
      waitlistPosition
    };
  }

  /**
   * Validate and reserve package session
   */
  static async validateAndReservePackageSession(client, classInfo) {
    try {
      const packageAssignments = await PackageAssignment.getClientActivePackages(client.id);
      
      // Find best package for this class
      const bestPackage = EnrollmentService.selectBestPackageForClass(packageAssignments, classInfo);
      
      if (!bestPackage) {
        return {
          success: false,
          error: 'No suitable package found',
          code: 'NO_SUITABLE_PACKAGE'
        };
      }

      // Reserve session (deduct from package)
      const sessionReservation = await PackageAssignment.useSession(bestPackage.id, {
        classId: classInfo.id,
        classLevel: classInfo.level,
        reason: 'Class enrollment'
      });

      return {
        success: true,
        session: sessionReservation,
        package: bestPackage.package
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'SESSION_RESERVATION_FAILED'
      };
    }
  }

  /**
   * Select best package for class
   */
  static selectBestPackageForClass(packageAssignments, classInfo) {
    const compatiblePackages = packageAssignments.filter(pkg => {
      return pkg.sessionsRemaining > 0 && 
             (pkg.package.classLevel === 'all' || pkg.package.classLevel === classInfo.level);
    });

    if (compatiblePackages.length === 0) return null;

    // Prioritize: exact level match > expiring soon > most sessions remaining
    return compatiblePackages.sort((a, b) => {
      // Exact level match first
      const aExactMatch = a.package.classLevel === classInfo.level ? 1 : 0;
      const bExactMatch = b.package.classLevel === classInfo.level ? 1 : 0;
      if (aExactMatch !== bExactMatch) return bExactMatch - aExactMatch;

      // Then expiring soon
      const aDaysLeft = a.getDaysUntilExpiry();
      const bDaysLeft = b.getDaysUntilExpiry();
      if (aDaysLeft <= 30 || bDaysLeft <= 30) {
        return aDaysLeft - bDaysLeft;
      }

      // Finally most sessions remaining
      return b.sessionsRemaining - a.sessionsRemaining;
    })[0];
  }

  /**
   * Check cancellation policy
   */
  static checkCancellationPolicy(enrollment, classInfo) {
    const now = new Date();
    const classDateTime = classInfo.getNextClassDateTime();
    const hoursUntilClass = (classDateTime - now) / (1000 * 60 * 60);

    // Studio policy: 24 hours notice required
    const cancellationDeadlineHours = 24;

    if (hoursUntilClass >= cancellationDeadlineHours) {
      return {
        allowed: true,
        fullRefund: true,
        reason: 'Cancellation within policy window'
      };
    } else if (hoursUntilClass >= 2) {
      return {
        allowed: true,
        fullRefund: false,
        reason: 'Late cancellation - credit issued instead of refund',
        policy: 'LATE_CANCELLATION'
      };
    } else {
      return {
        allowed: false,
        reason: 'Cannot cancel within 2 hours of class time',
        policy: 'NO_CANCELLATION_WINDOW',
        timeRemaining: `${Math.round(hoursUntilClass * 60)} minutes`
      };
    }
  }

  /**
   * Refund package session
   */
  static async refundPackageSession(client, classInfo, cancellationPolicy) {
    try {
      // Find the package assignment used for this enrollment
      const recentUsage = await PackageAssignment.getRecentUsage(client.id, {
        classId: classInfo.id,
        limit: 1
      });

      if (recentUsage.length === 0) {
        return {
          success: false,
          reason: 'No package usage found for refund'
        };
      }

      const usage = recentUsage[0];
      
      if (cancellationPolicy.fullRefund) {
        // Full refund - add session back to package
        await PackageAssignment.refundSession(usage.packageAssignmentId, {
          reason: 'Class cancellation - full refund',
          classId: classInfo.id
        });

        return {
          success: true,
          type: 'full_refund',
          sessionsRefunded: 1,
          package: usage.packageName
        };
      } else {
        // Late cancellation - convert to credit
        await PackageAssignment.convertToCredit(usage.packageAssignmentId, {
          reason: 'Late cancellation - converted to credit',
          classId: classInfo.id
        });

        return {
          success: true,
          type: 'credit',
          creditIssued: 1,
          package: usage.packageName
        };
      }
    } catch (error) {
      return {
        success: false,
        reason: error.message
      };
    }
  }

  /**
   * Process waitlist promotion for single class
   */
  static async processWaitlistPromotion(classId) {
    try {
      const classInfo = await Class.findById(classId);
      const availableSpots = classInfo.maxCapacity - classInfo.currentEnrollment;
      
      if (availableSpots <= 0) {
        return { promoted: false, reason: 'No available spots' };
      }

      const waitlist = await ClassEnrollment.getWaitlist(classId);
      if (waitlist.length === 0) {
        return { promoted: false, reason: 'No waitlisted students' };
      }

      const nextInLine = waitlist[0];
      const client = await Client.findById(nextInLine.clientId);
      
      // Validate eligibility and reserve session
      const eligibilityCheck = await EnrollmentService.checkEnrollmentEligibility(client, classInfo);
      if (!eligibilityCheck.eligible) {
        return { 
          promoted: false, 
          reason: `Student not eligible: ${eligibilityCheck.reason}`,
          client: client.toSummaryJSON()
        };
      }

      const packageValidation = await EnrollmentService.validateAndReservePackageSession(client, classInfo);
      if (!packageValidation.success) {
        return { 
          promoted: false, 
          reason: `Package validation failed: ${packageValidation.error}`,
          client: client.toSummaryJSON()
        };
      }

      // Promote from waitlist
      const promotion = await ClassEnrollment.promoteFromWaitlist(nextInLine.id);
      await Class.updateEnrollmentCount(classId, 1);

      return {
        promoted: true,
        enrollment: promotion.toJSON(),
        client: client.toSummaryJSON(),
        packageSession: packageValidation.session
      };
    } catch (error) {
      return {
        promoted: false,
        reason: error.message
      };
    }
  }

  /**
   * Generate enrollment insights
   */
  static generateEnrollmentInsights(enrollment, classInfo, client) {
    const insights = [];

    if (enrollment.enrollmentStatus === 'waitlisted') {
      insights.push({
        type: 'waitlist',
        message: `Client added to waitlist at position ${enrollment.waitlistPosition}`,
        suggestion: 'Monitor for cancellations and automatic promotion'
      });
    } else {
      insights.push({
        type: 'success',
        message: 'Successful enrollment with session reserved',
        suggestion: 'Send class preparation information to client'
      });
    }

    // Class popularity insight
    const utilizationRate = (classInfo.currentEnrollment + 1) / classInfo.maxCapacity;
    if (utilizationRate >= 0.9) {
      insights.push({
        type: 'popularity',
        message: 'This class is very popular - high demand',
        suggestion: 'Consider adding similar time slots'
      });
    }

    return insights;
  }

  /**
   * Generate post-enrollment recommendations
   */
  static generatePostEnrollmentRecommendations(enrollment, classInfo, client) {
    const recommendations = [];

    if (enrollment.enrollmentStatus === 'enrolled') {
      recommendations.push({
        type: 'preparation',
        title: 'Send Class Information',
        description: 'Email client with class details, what to bring, and arrival instructions',
        priority: 'high'
      });

      recommendations.push({
        type: 'follow_up',
        title: 'Post-Class Follow-up',
        description: 'Schedule follow-up after first class to gather feedback',
        priority: 'medium'
      });
    } else {
      recommendations.push({
        type: 'waitlist',
        title: 'Waitlist Communication',
        description: 'Inform client about waitlist position and promotion process',
        priority: 'high'
      });

      recommendations.push({
        type: 'alternatives',
        title: 'Suggest Alternative Classes',
        description: 'Recommend similar classes with available spots',
        priority: 'medium'
      });
    }

    return recommendations;
  }

  /**
   * Generate client enrollment analytics
   */
  static async generateClientEnrollmentAnalytics(enrollments) {
    const analytics = {
      totalEnrollments: enrollments.length,
      statusDistribution: {},
      levelPreferences: {},
      monthlyActivity: {},
      averageEnrollmentDuration: 0
    };

    enrollments.forEach(enrollment => {
      // Status distribution
      const status = enrollment.enrollmentStatus || 'enrolled';
      analytics.statusDistribution[status] = (analytics.statusDistribution[status] || 0) + 1;

      // Level preferences (would need class info)
      const level = enrollment.classLevel || 'unknown';
      analytics.levelPreferences[level] = (analytics.levelPreferences[level] || 0) + 1;

      // Monthly activity
      const month = enrollment.createdAt.toISOString().substring(0, 7);
      analytics.monthlyActivity[month] = (analytics.monthlyActivity[month] || 0) + 1;
    });

    return analytics;
  }

  /**
   * Get client current enrollment status
   */
  static async getClientCurrentEnrollmentStatus(clientId) {
    const activeEnrollments = await ClassEnrollment.getClientActiveEnrollments(clientId);
    
    return {
      activeClasses: activeEnrollments.filter(e => e.enrollmentStatus === 'enrolled').length,
      waitlistedClasses: activeEnrollments.filter(e => e.enrollmentStatus === 'waitlisted').length,
      totalActive: activeEnrollments.length,
      upcomingClasses: activeEnrollments.slice(0, 5).map(e => ({
        classId: e.classId,
        className: e.className,
        classTime: e.classTime,
        status: e.enrollmentStatus
      }))
    };
  }

  /**
   * Generate class enrollment analytics
   */
  static async generateClassEnrollmentAnalytics(classId, enrolledStudents, waitlistedStudents) {
    const analytics = {
      enrollment: {
        current: enrolledStudents.length,
        waitlisted: waitlistedStudents.length,
        total: enrolledStudents.length + waitlistedStudents.length
      },
      demographics: {},
      enrollmentPattern: {},
      retention: {}
    };

    // Analyze enrollment patterns over time
    const allEnrollments = [...enrolledStudents, ...waitlistedStudents];
    const enrollmentDates = allEnrollments.map(e => e.createdAt.toISOString().substring(0, 10));
    
    enrollmentDates.forEach(date => {
      analytics.enrollmentPattern[date] = (analytics.enrollmentPattern[date] || 0) + 1;
    });

    return analytics;
  }

  /**
   * Generate client enrollment insights
   */
  static generateClientEnrollmentInsights(enrollments, analytics) {
    const insights = [];

    if (analytics.totalEnrollments === 0) {
      insights.push({
        type: 'engagement',
        message: 'Client has no enrollment history',
        suggestion: 'Offer trial class or beginner package'
      });
      return insights;
    }

    // Activity level insights
    if (analytics.totalEnrollments >= 20) {
      insights.push({
        type: 'loyalty',
        message: 'Highly active client with strong engagement',
        suggestion: 'Consider VIP benefits or loyalty rewards'
      });
    } else if (analytics.totalEnrollments < 5) {
      insights.push({
        type: 'engagement',
        message: 'New or low-activity client',
        suggestion: 'Focus on retention and experience quality'
      });
    }

    // Status distribution insights
    const cancelledRate = (analytics.statusDistribution.cancelled || 0) / analytics.totalEnrollments;
    if (cancelledRate > 0.3) {
      insights.push({
        type: 'concern',
        message: 'High cancellation rate - may indicate scheduling conflicts',
        suggestion: 'Discuss schedule preferences and barriers'
      });
    }

    return insights;
  }

  /**
   * Generate class enrollment insights
   */
  static generateClassEnrollmentInsights(analytics, classInfo) {
    const insights = [];

    const utilizationRate = analytics.enrollment.current / classInfo.maxCapacity;

    if (utilizationRate >= 0.9) {
      insights.push({
        type: 'demand',
        message: 'High demand class with excellent utilization',
        suggestion: 'Consider adding similar time slot or increasing capacity'
      });
    } else if (utilizationRate < 0.5) {
      insights.push({
        type: 'utilization',
        message: 'Low enrollment - review pricing, timing, or marketing',
        suggestion: 'Analyze barriers to enrollment'
      });
    }

    if (analytics.enrollment.waitlisted > 5) {
      insights.push({
        type: 'waitlist',
        message: 'Significant waitlist indicates unmet demand',
        suggestion: 'Expand capacity or add additional classes'
      });
    }

    return insights;
  }

  /**
   * Generate enrollment analytics insights
   */
  static generateEnrollmentAnalyticsInsights(trends, waitlistAnalytics, cancellationAnalytics) {
    const insights = [];

    // Trend insights
    if (trends.growth && trends.growth.rate > 10) {
      insights.push({
        type: 'growth',
        message: `Strong enrollment growth of ${trends.growth.rate}%`,
        category: 'positive'
      });
    } else if (trends.growth && trends.growth.rate < -5) {
      insights.push({
        type: 'decline',
        message: `Enrollment decline of ${Math.abs(trends.growth.rate)}% needs attention`,
        category: 'concern'
      });
    }

    // Waitlist insights
    if (waitlistAnalytics.averageWaitTime > 7) {
      insights.push({
        type: 'waitlist',
        message: 'Long waitlist times may discourage enrollment',
        category: 'opportunity'
      });
    }

    // Cancellation insights
    if (cancellationAnalytics.rate > 0.2) {
      insights.push({
        type: 'cancellation',
        message: `High cancellation rate of ${Math.round(cancellationAnalytics.rate * 100)}%`,
        category: 'concern'
      });
    }

    return insights;
  }

  /**
   * Generate enrollment projections
   */
  static generateEnrollmentProjections(trends) {
    // Simple linear projection based on recent trends
    const projections = {
      nextMonth: {
        enrollments: Math.round(trends.currentMonth * 1.1),
        confidence: 'medium'
      },
      nextQuarter: {
        enrollments: Math.round(trends.currentMonth * 3 * 1.15),
        confidence: 'low'
      }
    };

    return projections;
  }

  /**
   * Calculate enrollment KPIs
   */
  static calculateEnrollmentKPIs(trends, waitlistAnalytics, cancellationAnalytics) {
    return {
      enrollmentGrowthRate: trends.growth ? trends.growth.rate : 0,
      averageWaitlistTime: waitlistAnalytics.averageWaitTime || 0,
      cancellationRate: cancellationAnalytics.rate || 0,
      enrollmentConversionRate: 85, // Placeholder - would calculate from actual data
      waitlistPromotionRate: waitlistAnalytics.promotionRate || 0,
      clientRetentionRate: 75 // Placeholder - would calculate from actual data
    };
  }
}

module.exports = { EnrollmentService };