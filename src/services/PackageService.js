/**
 * PackageService - Pilates Studio Management App
 * 
 * Purpose: Business logic layer for package lifecycle management, pricing analysis, and recommendations
 * Handles: Package CRUD, pricing strategies, assignment workflow, analytics, and business optimization
 * 
 * Generated: 2025-09-27
 */

const { Package } = require('../models/Package');
const { PackageAssignment } = require('../models/PackageAssignment');
const { Client } = require('../models/Client');
const { Attendance } = require('../models/Attendance');

/**
 * PackageService Class
 * Encapsulates all business logic related to package management
 */
class PackageService {

  /**
   * Create a new package with business validation
   */
  static async createPackage(packageData) {
    try {
      // Business rule: Validate pricing strategy
      const pricingValidation = PackageService.validatePricingStrategy(packageData);
      if (!pricingValidation.valid) {
        return {
          success: false,
          error: pricingValidation.reason,
          code: 'INVALID_PRICING'
        };
      }

      // Business rule: Check for duplicate package names
      const existingPackages = await Package.search({ 
        query: packageData.name,
        isActive: true
      });
      
      const duplicateName = existingPackages.packages.find(
        pkg => pkg.name.toLowerCase() === packageData.name.toLowerCase()
      );
      
      if (duplicateName) {
        return {
          success: false,
          error: 'A package with this name already exists',
          code: 'DUPLICATE_NAME'
        };
      }

      const package = await Package.create(packageData);
      
      return {
        success: true,
        data: package.toJSON(),
        message: 'Package created successfully'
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
   * Get package by ID with enriched analytics
   */
  static async getPackageById(packageId) {
    try {
      const package = await Package.findById(packageId);
      if (!package) {
        return {
          success: false,
          error: 'Package not found',
          code: 'PACKAGE_NOT_FOUND'
        };
      }

      // Enrich with analytics data
      const enrichedData = await PackageService.enrichPackageData(package);
      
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
   * Search packages with business intelligence
   */
  static async searchPackages(searchParams = {}) {
    try {
      const result = await Package.search(searchParams);
      
      // Enrich each package with summary analytics
      const enrichedPackages = await Promise.all(
        result.packages.map(async (package) => {
          const enriched = await PackageService.enrichPackageData(package, true);
          return enriched;
        })
      );

      // Add business insights
      const insights = PackageService.generatePackagePortfolioInsights(enrichedPackages);

      return {
        success: true,
        data: {
          packages: enrichedPackages,
          pagination: result.pagination,
          insights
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
   * Update package with business rule validation
   */
  static async updatePackage(packageId, updates) {
    try {
      const existingPackage = await Package.findById(packageId);
      if (!existingPackage) {
        return {
          success: false,
          error: 'Package not found',
          code: 'PACKAGE_NOT_FOUND'
        };
      }

      // Business rule: Validate pricing changes
      if (updates.price || updates.sessions) {
        const newPricing = {
          ...existingPackage,
          ...updates
        };
        
        const pricingValidation = PackageService.validatePricingStrategy(newPricing);
        if (!pricingValidation.valid) {
          return {
            success: false,
            error: pricingValidation.reason,
            code: 'INVALID_PRICING'
          };
        }
      }

      // Business rule: Check impact on active assignments if reducing sessions
      if (updates.sessions && updates.sessions < existingPackage.sessions) {
        const activeAssignments = await PackageAssignment.search({
          packageId: packageId,
          status: 'active'
        });

        const impactedAssignments = activeAssignments.assignments.filter(
          assignment => assignment.sessionsRemaining > updates.sessions
        );

        if (impactedAssignments.length > 0) {
          return {
            success: false,
            error: `Cannot reduce sessions below current assignments. ${impactedAssignments.length} clients would be affected.`,
            code: 'ACTIVE_ASSIGNMENTS_CONFLICT',
            data: { impactedCount: impactedAssignments.length }
          };
        }
      }

      // Business rule: Check name uniqueness if changing name
      if (updates.name && updates.name !== existingPackage.name) {
        const existingPackages = await Package.search({ 
          query: updates.name,
          isActive: true
        });
        
        const duplicateName = existingPackages.packages.find(
          pkg => pkg.name.toLowerCase() === updates.name.toLowerCase() && pkg.id !== packageId
        );
        
        if (duplicateName) {
          return {
            success: false,
            error: 'Another package with this name already exists',
            code: 'DUPLICATE_NAME'
          };
        }
      }

      const updatedPackage = await Package.update(packageId, updates);
      const enrichedData = await PackageService.enrichPackageData(updatedPackage);

      return {
        success: true,
        data: enrichedData,
        message: 'Package updated successfully'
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
   * Deactivate package with business validation
   */
  static async deactivatePackage(packageId, reason = null) {
    try {
      const package = await Package.findById(packageId);
      if (!package) {
        return {
          success: false,
          error: 'Package not found',
          code: 'PACKAGE_NOT_FOUND'
        };
      }

      if (!package.isActive) {
        return {
          success: false,
          error: 'Package is already inactive',
          code: 'ALREADY_INACTIVE'
        };
      }

      // Business rule: Check for active assignments
      const activeAssignments = await PackageAssignment.search({
        packageId: packageId,
        status: 'active'
      });

      if (activeAssignments.assignments.length > 0) {
        return {
          success: false,
          error: `Cannot deactivate package with ${activeAssignments.assignments.length} active assignments. Handle assignments first.`,
          code: 'HAS_ACTIVE_ASSIGNMENTS',
          data: { 
            activeAssignmentsCount: activeAssignments.assignments.length,
            suggestedAction: 'TRANSFER_OR_EXPIRE_ASSIGNMENTS'
          }
        };
      }

      const deactivatedPackage = await Package.update(packageId, { 
        isActive: false,
        description: reason ? `${package.description} (Deactivated: ${reason})` : package.description
      });

      return {
        success: true,
        data: deactivatedPackage.toJSON(),
        message: 'Package deactivated successfully'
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
   * Get package assignments and analytics
   */
  static async getPackageAssignments(packageId, includeExpired = false) {
    try {
      const package = await Package.findById(packageId);
      if (!package) {
        return {
          success: false,
          error: 'Package not found',
          code: 'PACKAGE_NOT_FOUND'
        };
      }

      const searchParams = { packageId };
      if (!includeExpired) {
        searchParams.status = 'active';
      }

      const result = await PackageAssignment.search(searchParams);
      
      // Get analytics for this package
      const analytics = await Package.getPackageAnalytics(packageId);

      return {
        success: true,
        data: {
          packageInfo: package.toJSON(),
          assignments: result.assignments.map(assignment => assignment.toJSON()),
          pagination: result.pagination,
          analytics,
          insights: PackageService.generatePackageInsights(package, result.assignments, analytics)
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
   * Generate pricing analysis and recommendations
   */
  static async analyzePricing(packageId = null) {
    try {
      if (packageId) {
        // Single package analysis
        const package = await Package.findById(packageId);
        if (!package) {
          return {
            success: false,
            error: 'Package not found',
            code: 'PACKAGE_NOT_FOUND'
          };
        }

        const analytics = await Package.getPackageAnalytics(packageId);
        const pricingAnalysis = PackageService.calculatePricingMetrics(package, analytics);

        return {
          success: true,
          data: {
            packageInfo: package.toJSON(),
            pricingAnalysis,
            recommendations: PackageService.generatePricingRecommendations(package, pricingAnalysis),
            marketPosition: await PackageService.getMarketPosition(package)
          }
        };
      } else {
        // Portfolio-wide pricing analysis
        const allPackages = await Package.search({ isActive: true });
        const portfolioAnalysis = await PackageService.analyzePackagePortfolio(allPackages.packages);

        return {
          success: true,
          data: {
            portfolioOverview: portfolioAnalysis,
            recommendations: PackageService.generatePortfolioPricingRecommendations(portfolioAnalysis),
            marketAnalysis: await PackageService.getPortfolioMarketAnalysis(allPackages.packages)
          }
        };
      }
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'ANALYSIS_FAILED'
      };
    }
  }

  /**
   * Get package recommendations for client
   */
  static async getClientPackageRecommendations(clientId) {
    try {
      const client = await Client.findById(clientId);
      if (!client) {
        return {
          success: false,
          error: 'Client not found',
          code: 'CLIENT_NOT_FOUND'
        };
      }

      // Get client history
      const packageHistory = await PackageAssignment.search({ clientId });
      const attendanceHistory = await Attendance.search({ clientId, limit: 50 });

      // Get available packages
      const availablePackages = await Package.search({ isActive: true });

      // Generate recommendations
      const recommendations = Package.getRecommendations(
        client,
        packageHistory.assignments,
        attendanceHistory.attendance
      );

      // Add business insights
      const insights = PackageService.generateClientPackageInsights(
        client, 
        packageHistory.assignments, 
        attendanceHistory.attendance
      );

      return {
        success: true,
        data: {
          clientInfo: {
            id: client.id,
            name: client.getFullName(),
            joinDate: client.createdAt
          },
          recommendations,
          availablePackages: availablePackages.packages.map(p => p.toJSON()),
          insights,
          currentPackages: packageHistory.assignments
            .filter(a => a.status === 'active')
            .map(a => a.toJSON())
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
   * Create package assignment workflow
   */
  static async assignPackageToClient(assignmentData) {
    try {
      // Validate client
      const client = await Client.findById(assignmentData.clientId);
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

      // Validate package
      const package = await Package.findById(assignmentData.packageId);
      if (!package) {
        return {
          success: false,
          error: 'Package not found',
          code: 'PACKAGE_NOT_FOUND'
        };
      }

      if (!package.isActive) {
        return {
          success: false,
          error: 'Cannot assign inactive package',
          code: 'PACKAGE_INACTIVE'
        };
      }

      // Business rule: Check assignment limits
      const activeAssignments = await PackageAssignment.search({
        clientId: assignmentData.clientId,
        status: 'active'
      });

      if (activeAssignments.assignments.length >= 3) {
        return {
          success: false,
          error: 'Client has reached maximum number of active packages (3)',
          code: 'MAX_PACKAGES_EXCEEDED'
        };
      }

      // Business rule: Check for duplicate package types
      const samePackageActive = activeAssignments.assignments.some(
        assignment => assignment.packageId === assignmentData.packageId
      );

      if (samePackageActive) {
        return {
          success: false,
          error: 'Client already has an active assignment for this package',
          code: 'DUPLICATE_PACKAGE'
        };
      }

      // Create assignment
      const assignment = await PackageAssignment.create(assignmentData);

      // Generate assignment insights
      const insights = PackageService.generateAssignmentInsights(client, package, assignment);

      return {
        success: true,
        data: {
          assignment: assignment.toJSON(),
          insights,
          recommendations: PackageService.generatePostAssignmentRecommendations(client, assignment)
        },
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
   * Handle package expiration workflow
   */
  static async handleExpiringPackages(daysFromExpiration = 7) {
    try {
      const expiringPackages = await PackageAssignment.getExpiringPackages(daysFromExpiration);
      
      const results = {
        processed: 0,
        notifications: [],
        renewalOpportunities: [],
        expired: []
      };

      for (const assignment of expiringPackages) {
        results.processed++;

        // Get client and package info
        const client = await Client.findById(assignment.clientId);
        const package = await Package.findById(assignment.packageId);

        if (assignment.status === 'expired') {
          results.expired.push({
            clientId: assignment.clientId,
            clientName: client?.getFullName(),
            packageName: package?.name,
            assignmentId: assignment.id
          });
        } else {
          // Check if client needs notification
          const notification = {
            clientId: assignment.clientId,
            clientName: client?.getFullName(),
            packageName: package?.name,
            sessionsRemaining: assignment.sessionsRemaining,
            expirationDate: assignment.expirationDate,
            daysUntilExpiration: Math.ceil(
              (new Date(assignment.expirationDate) - new Date()) / (1000 * 60 * 60 * 24)
            )
          };

          results.notifications.push(notification);

          // Generate renewal opportunity if appropriate
          if (assignment.sessionsRemaining <= assignment.totalSessions * 0.2) {
            const renewalRecommendation = await PackageService.getClientPackageRecommendations(assignment.clientId);
            
            results.renewalOpportunities.push({
              ...notification,
              recommendedPackages: renewalRecommendation.success ? renewalRecommendation.data.recommendations : []
            });
          }
        }
      }

      return {
        success: true,
        data: results,
        message: `Processed ${results.processed} expiring packages`
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'EXPIRATION_PROCESSING_FAILED'
      };
    }
  }

  /**
   * Get package performance analytics
   */
  static async getPackagePerformance(dateRange = {}) {
    try {
      const startDate = dateRange.startDate || new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
      const endDate = dateRange.endDate || new Date();

      // Get all packages with their performance metrics
      const packages = await Package.search({ isActive: true });
      
      const performanceData = await Promise.all(
        packages.packages.map(async (package) => {
          const analytics = await Package.getPackageAnalytics(package.id, { startDate, endDate });
          const assignments = await PackageAssignment.search({ 
            packageId: package.id,
            dateRange: { startDate, endDate }
          });

          return {
            ...package.toJSON(),
            analytics,
            assignmentCount: assignments.assignments.length,
            performance: PackageService.calculatePerformanceScore(package, analytics, assignments.assignments)
          };
        })
      );

      // Sort by performance score
      performanceData.sort((a, b) => b.performance.score - a.performance.score);

      // Generate insights
      const insights = PackageService.generatePerformanceInsights(performanceData);

      return {
        success: true,
        data: {
          packages: performanceData,
          period: { startDate, endDate },
          insights,
          summary: {
            totalPackages: performanceData.length,
            topPerformer: performanceData[0],
            averageScore: performanceData.reduce((sum, p) => sum + p.performance.score, 0) / performanceData.length
          }
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'PERFORMANCE_ANALYSIS_FAILED'
      };
    }
  }

  /**
   * Helper Methods
   */

  /**
   * Validate pricing strategy
   */
  static validatePricingStrategy(packageData) {
    const { price, sessions, validityPeriod } = packageData;

    // Calculate price per session
    const pricePerSession = price / sessions;
    
    // Business rules for pricing
    if (pricePerSession < 15) {
      return { valid: false, reason: 'Price per session cannot be below $15 (minimum studio rate)' };
    }

    if (pricePerSession > 50) {
      return { valid: false, reason: 'Price per session cannot exceed $50 (maximum reasonable rate)' };
    }

    // Validate session-to-validity ratio
    const sessionsPerMonth = sessions / (validityPeriod / 30);
    if (sessionsPerMonth > 20) {
      return { valid: false, reason: 'Package allows unrealistic session frequency (max 20 per month)' };
    }

    if (sessionsPerMonth < 0.5) {
      return { valid: false, reason: 'Package session frequency too low (min 0.5 per month)' };
    }

    return { valid: true };
  }

  /**
   * Enrich package data with analytics
   */
  static async enrichPackageData(package, summaryOnly = false) {
    const baseData = package.toJSON();

    if (summaryOnly) {
      // Add basic metrics
      const assignments = await PackageAssignment.search({
        packageId: package.id,
        status: 'active',
        limit: 1
      });

      return {
        ...baseData,
        activeAssignments: assignments.pagination.total,
        popularityScore: PackageService.calculatePopularityScore(package.id, assignments.pagination.total)
      };
    }

    // Full enrichment
    const analytics = await Package.getPackageAnalytics(package.id);
    const assignments = await PackageAssignment.search({ packageId: package.id });

    return {
      ...baseData,
      analytics,
      assignments: assignments.assignments.map(a => a.toJSON()),
      insights: PackageService.generatePackageInsights(package, assignments.assignments, analytics),
      performance: PackageService.calculatePerformanceScore(package, analytics, assignments.assignments)
    };
  }

  /**
   * Calculate popularity score
   */
  static calculatePopularityScore(packageId, activeAssignments) {
    // Simple popularity score based on active assignments
    if (activeAssignments >= 20) return 5; // Very popular
    if (activeAssignments >= 10) return 4; // Popular
    if (activeAssignments >= 5) return 3;  // Moderate
    if (activeAssignments >= 2) return 2;  // Low
    return 1; // Very low
  }

  /**
   * Calculate performance score
   */
  static calculatePerformanceScore(package, analytics, assignments) {
    let score = 0;
    const factors = [];

    // Revenue factor (40% weight)
    const revenueScore = Math.min(analytics.totalRevenue / 1000, 5) * 0.4;
    score += revenueScore;
    factors.push({ name: 'Revenue', score: revenueScore, weight: '40%' });

    // Utilization factor (30% weight)
    const utilizationScore = (analytics.averageUtilizationRate / 100) * 5 * 0.3;
    score += utilizationScore;
    factors.push({ name: 'Utilization', score: utilizationScore, weight: '30%' });

    // Popularity factor (20% weight)
    const popularityScore = Math.min(assignments.length / 10, 5) * 0.2;
    score += popularityScore;
    factors.push({ name: 'Popularity', score: popularityScore, weight: '20%' });

    // Value factor (10% weight)
    const pricePerSession = package.price / package.sessions;
    const valueScore = (35 - pricePerSession) / 5 * 0.1; // Lower price = higher value score
    score += Math.max(0, valueScore);
    factors.push({ name: 'Value', score: Math.max(0, valueScore), weight: '10%' });

    return {
      score: Math.round(score * 100) / 100,
      maxScore: 5,
      factors,
      rating: PackageService.getPerformanceRating(score)
    };
  }

  /**
   * Get performance rating
   */
  static getPerformanceRating(score) {
    if (score >= 4.5) return 'Excellent';
    if (score >= 3.5) return 'Good';
    if (score >= 2.5) return 'Fair';
    if (score >= 1.5) return 'Poor';
    return 'Very Poor';
  }

  /**
   * Generate package insights
   */
  static generatePackageInsights(package, assignments, analytics) {
    const insights = [];

    // Revenue insights
    if (analytics.totalRevenue > 2000) {
      insights.push({ 
        type: 'positive', 
        category: 'revenue',
        message: 'High revenue generator - top performing package' 
      });
    }

    // Utilization insights
    if (analytics.averageUtilizationRate < 60) {
      insights.push({ 
        type: 'warning', 
        category: 'utilization',
        message: 'Low utilization rate - clients may need smaller packages' 
      });
    } else if (analytics.averageUtilizationRate > 90) {
      insights.push({ 
        type: 'positive', 
        category: 'utilization',
        message: 'Excellent utilization - well-sized package for target market' 
      });
    }

    // Popularity insights
    const activeAssignments = assignments.filter(a => a.status === 'active').length;
    if (activeAssignments === 0) {
      insights.push({ 
        type: 'warning', 
        category: 'popularity',
        message: 'No active assignments - consider promotion or pricing review' 
      });
    } else if (activeAssignments >= 15) {
      insights.push({ 
        type: 'success', 
        category: 'popularity',
        message: 'High demand package - consider capacity planning' 
      });
    }

    // Pricing insights
    const pricePerSession = package.price / package.sessions;
    if (pricePerSession < 20) {
      insights.push({ 
        type: 'optimization', 
        category: 'pricing',
        message: 'Low price point - opportunity for premium positioning' 
      });
    } else if (pricePerSession > 35) {
      insights.push({ 
        type: 'caution', 
        category: 'pricing',
        message: 'Premium pricing - ensure value proposition is clear' 
      });
    }

    return insights;
  }

  /**
   * Generate portfolio insights
   */
  static generatePackagePortfolioInsights(packages) {
    const insights = [];

    // Portfolio balance
    const priceRanges = {
      budget: packages.filter(p => (p.price / p.sessions) < 25).length,
      standard: packages.filter(p => (p.price / p.sessions) >= 25 && (p.price / p.sessions) < 35).length,
      premium: packages.filter(p => (p.price / p.sessions) >= 35).length
    };

    if (priceRanges.budget === 0) {
      insights.push({ 
        type: 'opportunity', 
        message: 'No budget-friendly options - consider adding entry-level packages' 
      });
    }

    if (priceRanges.premium === 0) {
      insights.push({ 
        type: 'opportunity', 
        message: 'No premium options - missing high-value market segment' 
      });
    }

    // Session variety
    const sessionCounts = packages.map(p => p.sessions);
    const hasShortTerm = sessionCounts.some(s => s <= 5);
    const hasLongTerm = sessionCounts.some(s => s >= 20);

    if (!hasShortTerm) {
      insights.push({ 
        type: 'gap', 
        message: 'No short-term packages - missing trial/commitment-shy clients' 
      });
    }

    if (!hasLongTerm) {
      insights.push({ 
        type: 'gap', 
        message: 'No long-term packages - missing committed/value-seeking clients' 
      });
    }

    return insights;
  }

  /**
   * Generate client package insights
   */
  static generateClientPackageInsights(client, packageHistory, attendanceHistory) {
    const insights = [];

    // Usage patterns
    const totalSessions = packageHistory.reduce((sum, pkg) => sum + pkg.totalSessions, 0);
    const usedSessions = packageHistory.reduce((sum, pkg) => sum + (pkg.totalSessions - pkg.sessionsRemaining), 0);
    
    if (totalSessions > 0) {
      const utilizationRate = (usedSessions / totalSessions) * 100;
      
      if (utilizationRate < 50) {
        insights.push({ 
          type: 'optimization', 
          message: 'Historically low package utilization - recommend smaller packages' 
        });
      } else if (utilizationRate > 90) {
        insights.push({ 
          type: 'opportunity', 
          message: 'High package utilization - client ready for larger packages' 
        });
      }
    }

    // Frequency analysis
    if (attendanceHistory.length >= 10) {
      const recentSessions = attendanceHistory.slice(0, 10);
      const avgDaysBetweenSessions = PackageService.calculateAverageSessionInterval(recentSessions);
      
      if (avgDaysBetweenSessions <= 3) {
        insights.push({ 
          type: 'recommendation', 
          message: 'High frequency client - unlimited packages may offer better value' 
        });
      } else if (avgDaysBetweenSessions >= 14) {
        insights.push({ 
          type: 'suggestion', 
          message: 'Infrequent attendance - consider flexible or longer-validity packages' 
        });
      }
    }

    // Value optimization
    const averageSpend = packageHistory.reduce((sum, pkg) => sum + pkg.price, 0) / packageHistory.length;
    if (averageSpend > 300) {
      insights.push({ 
        type: 'vip', 
        message: 'High-value client - eligible for premium packages and VIP benefits' 
      });
    }

    return insights;
  }

  /**
   * Calculate average session interval
   */
  static calculateAverageSessionInterval(sessions) {
    if (sessions.length < 2) return 0;
    
    const intervals = [];
    for (let i = 1; i < sessions.length; i++) {
      const current = new Date(sessions[i].attendanceDate);
      const previous = new Date(sessions[i-1].attendanceDate);
      const daysDiff = Math.abs((current - previous) / (1000 * 60 * 60 * 24));
      intervals.push(daysDiff);
    }
    
    return intervals.reduce((sum, interval) => sum + interval, 0) / intervals.length;
  }

  /**
   * Generate assignment insights
   */
  static generateAssignmentInsights(client, package, assignment) {
    const insights = [];

    // Package fit
    const sessionsPerMonth = package.sessions / (package.validityPeriod / 30);
    if (sessionsPerMonth >= 8) {
      insights.push({ 
        type: 'commitment', 
        message: 'High-commitment package - excellent for dedicated clients' 
      });
    } else if (sessionsPerMonth <= 2) {
      insights.push({ 
        type: 'flexibility', 
        message: 'Flexible package - perfect for clients with varying schedules' 
      });
    }

    // Value proposition
    const pricePerSession = package.price / package.sessions;
    if (pricePerSession <= 25) {
      insights.push({ 
        type: 'value', 
        message: 'Great value package - excellent price per session' 
      });
    }

    // Expiration awareness
    const daysUntilExpiration = Math.ceil(
      (new Date(assignment.expirationDate) - new Date()) / (1000 * 60 * 60 * 24)
    );
    
    if (daysUntilExpiration <= 60) {
      insights.push({ 
        type: 'urgency', 
        message: `Package expires in ${daysUntilExpiration} days - plan regular sessions` 
      });
    }

    return insights;
  }

  /**
   * Generate post-assignment recommendations
   */
  static generatePostAssignmentRecommendations(client, assignment) {
    const recommendations = [];

    // Scheduling recommendations
    const package = assignment.package;
    const optimalFrequency = Math.ceil(package.sessions / (package.validityPeriod / 7)); // sessions per week
    
    recommendations.push({
      type: 'scheduling',
      title: 'Optimal Class Frequency',
      description: `Attend ${optimalFrequency} classes per week to maximize package value`,
      action: 'SCHEDULE_CLASSES'
    });

    // Renewal planning
    const renewalDate = new Date(assignment.expirationDate);
    renewalDate.setDate(renewalDate.getDate() - 14); // 2 weeks before expiration
    
    recommendations.push({
      type: 'renewal',
      title: 'Renewal Planning',
      description: `Plan renewal around ${renewalDate.toDateString()} to avoid interruption`,
      action: 'PLAN_RENEWAL'
    });

    return recommendations;
  }

  /**
   * Calculate pricing metrics
   */
  static calculatePricingMetrics(package, analytics) {
    const pricePerSession = package.price / package.sessions;
    const pricePerMonth = package.price / (package.validityPeriod / 30);
    
    return {
      pricePerSession,
      pricePerMonth,
      totalRevenue: analytics.totalRevenue,
      averageUtilization: analytics.averageUtilizationRate,
      demandScore: analytics.totalAssignments > 10 ? 'High' : analytics.totalAssignments > 5 ? 'Medium' : 'Low',
      valueScore: pricePerSession <= 25 ? 'Excellent' : pricePerSession <= 35 ? 'Good' : 'Premium'
    };
  }

  /**
   * Generate pricing recommendations
   */
  static generatePricingRecommendations(package, pricingAnalysis) {
    const recommendations = [];

    if (pricingAnalysis.demandScore === 'High' && pricingAnalysis.pricePerSession < 30) {
      recommendations.push({
        type: 'price_increase',
        message: 'High demand suggests potential for 10-15% price increase',
        impact: 'revenue_increase'
      });
    }

    if (pricingAnalysis.demandScore === 'Low' && pricingAnalysis.pricePerSession > 30) {
      recommendations.push({
        type: 'price_reduction',
        message: 'Low demand may benefit from promotional pricing',
        impact: 'demand_increase'
      });
    }

    if (pricingAnalysis.averageUtilization < 60) {
      recommendations.push({
        type: 'package_restructure',
        message: 'Low utilization suggests package may be too large - consider smaller options',
        impact: 'utilization_improvement'
      });
    }

    return recommendations;
  }

  /**
   * Get market position
   */
  static async getMarketPosition(package) {
    const allPackages = await Package.search({ isActive: true });
    const pricePerSession = package.price / package.sessions;
    
    const prices = allPackages.packages.map(p => p.price / p.sessions);
    prices.sort((a, b) => a - b);
    
    const position = prices.indexOf(pricePerSession) / prices.length;
    
    return {
      percentile: Math.round(position * 100),
      position: position < 0.33 ? 'Budget' : position < 0.67 ? 'Standard' : 'Premium',
      comparison: {
        lowest: Math.min(...prices),
        median: prices[Math.floor(prices.length / 2)],
        highest: Math.max(...prices),
        current: pricePerSession
      }
    };
  }

  /**
   * Analyze package portfolio
   */
  static async analyzePackagePortfolio(packages) {
    const analysis = {
      totalPackages: packages.length,
      priceRange: {
        min: Math.min(...packages.map(p => p.price / p.sessions)),
        max: Math.max(...packages.map(p => p.price / p.sessions)),
        average: packages.reduce((sum, p) => sum + (p.price / p.sessions), 0) / packages.length
      },
      sessionRange: {
        min: Math.min(...packages.map(p => p.sessions)),
        max: Math.max(...packages.map(p => p.sessions)),
        average: packages.reduce((sum, p) => sum + p.sessions, 0) / packages.length
      },
      validityRange: {
        min: Math.min(...packages.map(p => p.validityPeriod)),
        max: Math.max(...packages.map(p => p.validityPeriod)),
        average: packages.reduce((sum, p) => sum + p.validityPeriod, 0) / packages.length
      }
    };

    // Calculate coverage gaps
    analysis.gaps = PackageService.identifyPortfolioGaps(packages);
    
    return analysis;
  }

  /**
   * Identify portfolio gaps
   */
  static identifyPortfolioGaps(packages) {
    const gaps = [];

    // Check for session count gaps
    const sessionCounts = packages.map(p => p.sessions).sort((a, b) => a - b);
    for (let i = 1; i < sessionCounts.length; i++) {
      if (sessionCounts[i] - sessionCounts[i-1] > 5) {
        gaps.push({
          type: 'session_gap',
          description: `Gap between ${sessionCounts[i-1]} and ${sessionCounts[i]} sessions`,
          recommendation: `Consider package with ${Math.floor((sessionCounts[i] + sessionCounts[i-1]) / 2)} sessions`
        });
      }
    }

    // Check for price gaps
    const prices = packages.map(p => p.price / p.sessions).sort((a, b) => a - b);
    for (let i = 1; i < prices.length; i++) {
      if (prices[i] - prices[i-1] > 10) {
        gaps.push({
          type: 'price_gap',
          description: `Price gap between $${prices[i-1].toFixed(2)} and $${prices[i].toFixed(2)} per session`,
          recommendation: `Consider package priced around $${((prices[i] + prices[i-1]) / 2).toFixed(2)} per session`
        });
      }
    }

    return gaps;
  }

  /**
   * Generate performance insights
   */
  static generatePerformanceInsights(performanceData) {
    const insights = [];

    const topPerformer = performanceData[0];
    const bottomPerformer = performanceData[performanceData.length - 1];

    insights.push({
      type: 'top_performer',
      message: `${topPerformer.name} is the top performing package with a score of ${topPerformer.performance.score}`,
      package: topPerformer.name
    });

    if (bottomPerformer.performance.score < 2) {
      insights.push({
        type: 'underperformer',
        message: `${bottomPerformer.name} is underperforming and may need review or discontinuation`,
        package: bottomPerformer.name
      });
    }

    // Portfolio balance insights
    const excellentCount = performanceData.filter(p => p.performance.score >= 4).length;
    const poorCount = performanceData.filter(p => p.performance.score < 2).length;

    if (excellentCount / performanceData.length < 0.3) {
      insights.push({
        type: 'portfolio_health',
        message: 'Less than 30% of packages are performing excellently - consider portfolio optimization'
      });
    }

    if (poorCount > performanceData.length * 0.2) {
      insights.push({
        type: 'portfolio_cleanup',
        message: 'More than 20% of packages are underperforming - consider pruning or improvements'
      });
    }

    return insights;
  }
}

module.exports = { PackageService };