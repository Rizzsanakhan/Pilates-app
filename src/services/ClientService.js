/**
 * ClientService - Pilates Studio Management App
 * 
 * Purpose: Business logic layer for client management, package assignments, and enrollment eligibility
 * Handles: Client CRUD, package relationships, enrollment rules, analytics, and business workflows
 * 
 * Generated: 2025-09-27
 */

const { Client } = require('../models/Client');
const { Package } = require('../models/Package');
const { PackageAssignment } = require('../models/PackageAssignment');
const { ClassEnrollment } = require('../models/ClassEnrollment');
const { Attendance } = require('../models/Attendance');

/**
 * ClientService Class
 * Encapsulates all business logic related to client management
 */
class ClientService {
  
  /**
   * Create a new client with validation and business rules
   */
  static async createClient(clientData) {
    try {
      // Business rule: Check for duplicate email before creation
      const existingClient = await Client.findByEmail(clientData.email);
      if (existingClient) {
        return {
          success: false,
          error: 'A client with this email address already exists',
          code: 'DUPLICATE_EMAIL'
        };
      }

      // Business rule: Phone number uniqueness (if provided)
      if (clientData.phone) {
        const existingPhone = await Client.findByPhone(clientData.phone);
        if (existingPhone) {
          return {
            success: false,
            error: 'A client with this phone number already exists',
            code: 'DUPLICATE_PHONE'
          };
        }
      }

      const client = await Client.create(clientData);
      
      return {
        success: true,
        data: client.toJSON(),
        message: 'Client created successfully'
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
   * Get client by ID with enriched data
   */
  static async getClientById(clientId) {
    try {
      const client = await Client.findById(clientId);
      if (!client) {
        return {
          success: false,
          error: 'Client not found',
          code: 'CLIENT_NOT_FOUND'
        };
      }

      // Enrich with additional data
      const enrichedData = await ClientService.enrichClientData(client);
      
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
   * Search clients with business logic filtering
   */
  static async searchClients(searchParams = {}) {
    try {
      const result = await Client.search(searchParams);
      
      // Enrich each client with summary data
      const enrichedClients = await Promise.all(
        result.clients.map(async (client) => {
          const enriched = await ClientService.enrichClientData(client, true); // summary only
          return enriched;
        })
      );

      return {
        success: true,
        data: {
          clients: enrichedClients,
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
   * Update client with business rule validation
   */
  static async updateClient(clientId, updates) {
    try {
      // Check if client exists
      const existingClient = await Client.findById(clientId);
      if (!existingClient) {
        return {
          success: false,
          error: 'Client not found',
          code: 'CLIENT_NOT_FOUND'
        };
      }

      // Business rule: Check email uniqueness if changing email
      if (updates.email && updates.email !== existingClient.email) {
        const emailExists = await Client.findByEmail(updates.email);
        if (emailExists) {
          return {
            success: false,
            error: 'Another client already uses this email address',
            code: 'DUPLICATE_EMAIL'
          };
        }
      }

      // Business rule: Check phone uniqueness if changing phone
      if (updates.phone && updates.phone !== existingClient.phone) {
        const phoneExists = await Client.findByPhone(updates.phone);
        if (phoneExists) {
          return {
            success: false,
            error: 'Another client already uses this phone number',
            code: 'DUPLICATE_PHONE'
          };
        }
      }

      const updatedClient = await Client.update(clientId, updates);
      const enrichedData = await ClientService.enrichClientData(updatedClient);

      return {
        success: true,
        data: enrichedData,
        message: 'Client updated successfully'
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
   * Deactivate client with business rule checks
   */
  static async deactivateClient(clientId, reason = null) {
    try {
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
          error: 'Client is already inactive',
          code: 'ALREADY_INACTIVE'
        };
      }

      // Business rule: Check for active enrollments
      const activeEnrollments = await ClassEnrollment.search({
        clientId: clientId,
        status: 'enrolled',
        limit: 1
      });

      if (activeEnrollments.enrollments.length > 0) {
        return {
          success: false,
          error: 'Cannot deactivate client with active class enrollments. Please cancel enrollments first.',
          code: 'HAS_ACTIVE_ENROLLMENTS'
        };
      }

      // Business rule: Check for active packages
      const activePackages = await PackageAssignment.search({
        clientId: clientId,
        status: 'active',
        limit: 1
      });

      if (activePackages.assignments.length > 0) {
        return {
          success: false,
          error: 'Cannot deactivate client with active packages. Please handle packages first.',
          code: 'HAS_ACTIVE_PACKAGES'
        };
      }

      const deactivatedClient = await Client.update(clientId, { 
        isActive: false,
        notes: reason ? `Deactivated: ${reason}` : 'Deactivated'
      });

      return {
        success: true,
        data: deactivatedClient.toJSON(),
        message: 'Client deactivated successfully'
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
   * Assign package to client with business validation
   */
  static async assignPackage(clientId, assignmentData) {
    try {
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
          error: 'Cannot assign package to inactive client',
          code: 'CLIENT_INACTIVE'
        };
      }

      // Validate package exists and is available
      const packageInfo = await Package.findById(assignmentData.packageId);
      if (!packageInfo) {
        return {
          success: false,
          error: 'Package not found',
          code: 'PACKAGE_NOT_FOUND'
        };
      }

      if (!packageInfo.isActive) {
        return {
          success: false,
          error: 'Cannot assign inactive package',
          code: 'PACKAGE_INACTIVE'
        };
      }

      // Business rule: Check package compatibility with client
      const compatibility = await ClientService.checkPackageCompatibility(clientId, assignmentData.packageId);
      if (!compatibility.compatible) {
        return {
          success: false,
          error: compatibility.reason,
          code: 'PACKAGE_INCOMPATIBLE'
        };
      }

      // Create package assignment
      const assignment = await PackageAssignment.create({
        clientId: clientId,
        packageId: assignmentData.packageId,
        purchaseDate: assignmentData.purchaseDate,
        price: assignmentData.price,
        paymentMethod: assignmentData.paymentMethod,
        notes: assignmentData.notes
      });

      return {
        success: true,
        data: assignment.toJSON(),
        message: 'Package assigned successfully'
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
   * Get client's package history and current packages
   */
  static async getClientPackages(clientId, includeExpired = false) {
    try {
      const client = await Client.findById(clientId);
      if (!client) {
        return {
          success: false,
          error: 'Client not found',
          code: 'CLIENT_NOT_FOUND'
        };
      }

      const searchParams = { clientId };
      if (!includeExpired) {
        searchParams.status = 'active';
      }

      const result = await PackageAssignment.search(searchParams);
      
      return {
        success: true,
        data: {
          clientName: client.getFullName(),
          packages: result.assignments.map(assignment => assignment.toJSON()),
          pagination: result.pagination
        }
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
   * Get client's enrollment history and current enrollments
   */
  static async getClientEnrollments(clientId, includeHistory = false) {
    try {
      const client = await Client.findById(clientId);
      if (!client) {
        return {
          success: false,
          error: 'Client not found',
          code: 'CLIENT_NOT_FOUND'
        };
      }

      const enrollments = await ClassEnrollment.getClientEnrollmentHistory(clientId, includeHistory);
      
      // Separate current vs historical
      const current = enrollments.filter(e => e.status === 'enrolled' || e.status === 'waitlist');
      const historical = enrollments.filter(e => e.status === 'cancelled');

      return {
        success: true,
        data: {
          clientName: client.getFullName(),
          currentEnrollments: current.map(e => e.toJSON()),
          historicalEnrollments: includeHistory ? historical.map(e => e.toJSON()) : [],
          summary: {
            totalActive: current.length,
            totalHistorical: historical.length,
            enrolledCount: current.filter(e => e.status === 'enrolled').length,
            waitlistCount: current.filter(e => e.status === 'waitlist').length
          }
        }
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
   * Get client's attendance history and analytics
   */
  static async getClientAttendance(clientId, dateRange = {}) {
    try {
      const client = await Client.findById(clientId);
      if (!client) {
        return {
          success: false,
          error: 'Client not found',
          code: 'CLIENT_NOT_FOUND'
        };
      }

      // Get attendance records
      const searchParams = { clientId, ...dateRange };
      const attendanceResult = await Attendance.search(searchParams);

      // Get attendance analytics
      const analyticsParams = {
        clientId,
        dateRange: dateRange.dateRange || {
          startDate: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000), // Last 90 days
          endDate: new Date()
        }
      };
      const analytics = await Attendance.getAnalytics(analyticsParams);

      // Get attendance streak
      const streak = Attendance.getClientAttendanceStreak(clientId);

      return {
        success: true,
        data: {
          clientName: client.getFullName(),
          attendance: attendanceResult.attendance.map(a => a.toJSON()),
          pagination: attendanceResult.pagination,
          analytics: analytics.summary,
          streak,
          insights: ClientService.generateAttendanceInsights(analytics.summary, streak)
        }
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
   * Check enrollment eligibility for a client
   */
  static async checkEnrollmentEligibility(clientId, classId) {
    try {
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
          eligible: false,
          reason: 'Client account is inactive'
        };
      }

      // Check if already enrolled
      const canEnroll = ClassEnrollment.canClientEnroll(clientId, classId);
      if (!canEnroll) {
        return {
          success: true,
          eligible: false,
          reason: 'Client is already enrolled or waitlisted for this class'
        };
      }

      // Check for time conflicts
      const conflicts = ClassEnrollment.getEnrollmentConflicts(clientId, classId);
      if (conflicts.length > 0) {
        return {
          success: true,
          eligible: false,
          reason: 'Client has conflicting class enrollment at the same time',
          conflicts
        };
      }

      // Check active package with remaining sessions
      const activePackages = await PackageAssignment.search({
        clientId,
        status: 'active'
      });

      const hasActiveSessions = activePackages.assignments.some(pkg => pkg.sessionsRemaining > 0);
      
      if (!hasActiveSessions) {
        return {
          success: true,
          eligible: false,
          reason: 'Client has no active package with remaining sessions',
          suggestedAction: 'PURCHASE_PACKAGE'
        };
      }

      return {
        success: true,
        eligible: true,
        reason: 'Client is eligible for enrollment'
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'ELIGIBILITY_CHECK_FAILED'
      };
    }
  }

  /**
   * Get package recommendations for client
   */
  static async getPackageRecommendations(clientId) {
    try {
      const client = await Client.findById(clientId);
      if (!client) {
        return {
          success: false,
          error: 'Client not found',
          code: 'CLIENT_NOT_FOUND'
        };
      }

      // Get client's package and attendance history
      const packageHistory = await PackageAssignment.search({ clientId });
      const attendanceResult = await Attendance.search({ 
        clientId, 
        limit: 50 // Last 50 sessions
      });

      // Get available packages
      const availablePackages = await Package.search({ isActive: true });

      // Generate recommendations based on history and preferences
      const recommendations = Package.getRecommendations(
        client,
        packageHistory.assignments,
        attendanceResult.attendance
      );

      return {
        success: true,
        data: {
          clientName: client.getFullName(),
          recommendations,
          availablePackages: availablePackages.packages.map(p => p.toJSON()),
          insights: ClientService.generatePackageInsights(packageHistory.assignments, attendanceResult.attendance)
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'RECOMMENDATIONS_FAILED'
      };
    }
  }

  /**
   * Get client analytics and performance metrics
   */
  static async getClientAnalytics(clientId, dateRange = {}) {
    try {
      const client = await Client.findById(clientId);
      if (!client) {
        return {
          success: false,
          error: 'Client not found',
          code: 'CLIENT_NOT_FOUND'
        };
      }

      const startDate = dateRange.startDate || new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);
      const endDate = dateRange.endDate || new Date();

      // Get comprehensive analytics
      const analytics = await Client.getClientAnalytics(clientId, { startDate, endDate });

      // Get package utilization
      const packageStats = await PackageAssignment.getClientPackageStats(clientId, { startDate, endDate });

      // Get attendance trends
      const attendanceAnalytics = await Attendance.getAnalytics({
        clientId,
        dateRange: { startDate, endDate },
        groupBy: 'month'
      });

      return {
        success: true,
        data: {
          clientInfo: client.toJSON(),
          analytics,
          packageStats,
          attendanceTrends: attendanceAnalytics.breakdown,
          insights: ClientService.generateClientInsights(analytics, packageStats, attendanceAnalytics.summary),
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
   * Bulk operations for clients
   */
  static async bulkUpdateClients(clientIds, updates) {
    try {
      const results = {
        successful: [],
        failed: [],
        totalProcessed: clientIds.length
      };

      for (const clientId of clientIds) {
        try {
          const result = await ClientService.updateClient(clientId, updates);
          if (result.success) {
            results.successful.push({ clientId, data: result.data });
          } else {
            results.failed.push({ clientId, error: result.error });
          }
        } catch (error) {
          results.failed.push({ clientId, error: error.message });
        }
      }

      return {
        success: true,
        data: results,
        message: `Processed ${results.totalProcessed} clients: ${results.successful.length} successful, ${results.failed.length} failed`
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'BULK_UPDATE_FAILED'
      };
    }
  }

  /**
   * Helper Methods
   */

  /**
   * Enrich client data with related information
   */
  static async enrichClientData(client, summaryOnly = false) {
    const baseData = client.toJSON();

    if (summaryOnly) {
      // Add basic summary data
      const activePackages = await PackageAssignment.search({
        clientId: client.id,
        status: 'active',
        limit: 1
      });

      const activeEnrollments = await ClassEnrollment.search({
        clientId: client.id,
        status: 'enrolled',
        limit: 5
      });

      return {
        ...baseData,
        hasActivePackages: activePackages.assignments.length > 0,
        activeEnrollmentsCount: activeEnrollments.enrollments.length,
        nextExpiringPackage: activePackages.assignments[0]?.expirationDate || null
      };
    }

    // Full enrichment for detailed view
    const [packageResult, enrollmentResult, attendanceResult] = await Promise.all([
      PackageAssignment.search({ clientId: client.id, status: 'active' }),
      ClassEnrollment.search({ clientId: client.id, status: 'enrolled' }),
      Attendance.search({ clientId: client.id, limit: 10 })
    ]);

    const streak = Attendance.getClientAttendanceStreak(client.id);

    return {
      ...baseData,
      activePackages: packageResult.assignments.map(p => p.toJSON()),
      currentEnrollments: enrollmentResult.enrollments.map(e => e.toJSON()),
      recentAttendance: attendanceResult.attendance.map(a => a.toSummaryJSON()),
      attendanceStreak: streak,
      summary: {
        totalActivePackages: packageResult.assignments.length,
        totalCurrentEnrollments: enrollmentResult.enrollments.length,
        totalSessionsRemaining: packageResult.assignments.reduce((sum, p) => sum + p.sessionsRemaining, 0),
        currentStreak: streak.currentStreak,
        longestStreak: streak.longestStreak
      }
    };
  }

  /**
   * Check package compatibility with client
   */
  static async checkPackageCompatibility(clientId, packageId) {
    try {
      const client = await Client.findById(clientId);
      const packageInfo = await Package.findById(packageId);

      if (!client || !packageInfo) {
        return { compatible: false, reason: 'Client or package not found' };
      }

      // Business rules for package compatibility
      
      // Rule 1: Check if client already has active package of same type
      const activePackages = await PackageAssignment.search({
        clientId,
        status: 'active'
      });

      const sameTypeActive = activePackages.assignments.some(
        assignment => assignment.packageId === packageId
      );

      if (sameTypeActive) {
        return { 
          compatible: false, 
          reason: 'Client already has an active package of this type' 
        };
      }

      // Rule 2: Check session limits (max 3 active packages)
      if (activePackages.assignments.length >= 3) {
        return { 
          compatible: false, 
          reason: 'Client has reached maximum number of active packages (3)' 
        };
      }

      // Rule 3: Package-specific restrictions could be added here
      // (e.g., beginner packages for new clients, etc.)

      return { compatible: true, reason: 'Package is compatible' };
    } catch (error) {
      return { compatible: false, reason: `Compatibility check failed: ${error.message}` };
    }
  }

  /**
   * Generate attendance insights
   */
  static generateAttendanceInsights(analytics, streak) {
    const insights = [];

    if (analytics.attendanceRate >= 90) {
      insights.push({ type: 'positive', message: 'Excellent attendance rate! Keep up the great work.' });
    } else if (analytics.attendanceRate >= 75) {
      insights.push({ type: 'neutral', message: 'Good attendance rate. Consider consistency improvements.' });
    } else {
      insights.push({ type: 'warning', message: 'Attendance could be improved. Consider package adjustments.' });
    }

    if (streak.currentStreak >= 10) {
      insights.push({ type: 'achievement', message: `Amazing streak of ${streak.currentStreak} consecutive classes!` });
    }

    if (analytics.lateCount > analytics.presentCount * 0.2) {
      insights.push({ type: 'suggestion', message: 'Frequently arriving late. Consider earlier class times.' });
    }

    return insights;
  }

  /**
   * Generate package insights
   */
  static generatePackageInsights(packageHistory, attendanceHistory) {
    const insights = [];

    // Analyze package utilization
    const totalSessions = packageHistory.reduce((sum, pkg) => sum + pkg.totalSessions, 0);
    const usedSessions = packageHistory.reduce((sum, pkg) => sum + (pkg.totalSessions - pkg.sessionsRemaining), 0);
    
    if (totalSessions > 0) {
      const utilizationRate = (usedSessions / totalSessions) * 100;
      
      if (utilizationRate < 50) {
        insights.push({ 
          type: 'suggestion', 
          message: 'Low package utilization. Consider smaller packages or more frequent classes.' 
        });
      } else if (utilizationRate > 90) {
        insights.push({ 
          type: 'positive', 
          message: 'Excellent package utilization! Consider larger packages for better value.' 
        });
      }
    }

    // Analyze attendance patterns
    if (attendanceHistory.length >= 5) {
      const avgSessionsPerWeek = attendanceHistory.length / 12; // Assuming 3-month period
      
      if (avgSessionsPerWeek >= 3) {
        insights.push({ 
          type: 'recommendation', 
          message: 'High frequency attendance. Unlimited packages might offer better value.' 
        });
      } else if (avgSessionsPerWeek < 1) {
        insights.push({ 
          type: 'suggestion', 
          message: 'Infrequent attendance. Consider shorter-term packages or address barriers.' 
        });
      }
    }

    return insights;
  }

  /**
   * Generate comprehensive client insights
   */
  static generateClientInsights(analytics, packageStats, attendanceSummary) {
    const insights = [];

    // Revenue insights
    if (analytics.totalRevenue > 1000) {
      insights.push({ 
        type: 'positive', 
        category: 'revenue',
        message: 'High-value client with significant lifetime revenue.' 
      });
    }

    // Engagement insights
    if (attendanceSummary.attendanceRate >= 85 && analytics.totalSessions >= 20) {
      insights.push({ 
        type: 'achievement', 
        category: 'engagement',
        message: 'Highly engaged client with excellent attendance and session count.' 
      });
    }

    // Package optimization insights
    if (packageStats.averageUtilizationRate < 60) {
      insights.push({ 
        type: 'optimization', 
        category: 'packages',
        message: 'Package optimization opportunity - consider recommending smaller packages.' 
      });
    }

    // Retention insights
    const clientAge = Math.floor((new Date() - new Date(analytics.clientSince)) / (1000 * 60 * 60 * 24 * 30));
    if (clientAge >= 12) {
      insights.push({ 
        type: 'retention', 
        category: 'loyalty',
        message: `Long-term client (${clientAge} months) - excellent retention success.` 
      });
    }

    return insights;
  }
}

module.exports = { ClientService };