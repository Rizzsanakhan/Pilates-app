/**
 * DashboardService - Pilates Studio Management App
 * 
 * Purpose: Business logic layer for dashboard metrics, KPI calculations, and business intelligence
 * Handles: Comprehensive metrics, reporting, analytics aggregation, and executive insights
 * 
 * Generated: 2025-09-27
 */

const { Class } = require('../models/Class');
const { Client } = require('../models/Client');
const { Trainer } = require('../models/Trainer');
const { Package } = require('../models/Package');
const { PackageAssignment } = require('../models/PackageAssignment');
const { ClassEnrollment } = require('../models/ClassEnrollment');
const { Attendance } = require('../models/Attendance');

/**
 * DashboardService Class
 * Encapsulates all business logic for dashboard metrics and business intelligence
 */
class DashboardService {

  /**
   * Get comprehensive dashboard overview
   */
  static async getDashboardOverview(dashboardParams = {}) {
    try {
      const { 
        dateRange = {},
        includeProjections = true,
        includeComparisons = true 
      } = dashboardParams;

      const startDate = dateRange.startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const endDate = dateRange.endDate || new Date();

      // Get all core metrics in parallel
      const [
        businessMetrics,
        operationalMetrics,
        financialMetrics,
        clientMetrics,
        classMetrics,
        trainerMetrics
      ] = await Promise.all([
        DashboardService.getBusinessMetrics(startDate, endDate),
        DashboardService.getOperationalMetrics(startDate, endDate),
        DashboardService.getFinancialMetrics(startDate, endDate),
        DashboardService.getClientMetrics(startDate, endDate),
        DashboardService.getClassMetrics(startDate, endDate),
        DashboardService.getTrainerMetrics(startDate, endDate)
      ]);

      // Generate executive insights
      const insights = DashboardService.generateExecutiveInsights({
        business: businessMetrics,
        operational: operationalMetrics,
        financial: financialMetrics,
        client: clientMetrics,
        class: classMetrics,
        trainer: trainerMetrics
      });

      // Calculate health score
      const healthScore = DashboardService.calculateBusinessHealthScore({
        business: businessMetrics,
        operational: operationalMetrics,
        financial: financialMetrics
      });

      let projections = null;
      if (includeProjections) {
        projections = await DashboardService.generateBusinessProjections({
          business: businessMetrics,
          financial: financialMetrics,
          client: clientMetrics
        });
      }

      let comparisons = null;
      if (includeComparisons) {
        comparisons = await DashboardService.generatePeriodComparisons(startDate, endDate);
      }

      return {
        success: true,
        data: {
          period: { startDate, endDate },
          overview: {
            businessMetrics,
            operationalMetrics,
            financialMetrics
          },
          detailed: {
            clientMetrics,
            classMetrics,
            trainerMetrics
          },
          insights,
          healthScore,
          projections,
          comparisons,
          alerts: DashboardService.generateBusinessAlerts(insights, healthScore),
          recommendations: DashboardService.generateExecutiveRecommendations(insights, healthScore)
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'DASHBOARD_OVERVIEW_FAILED'
      };
    }
  }

  /**
   * Get real-time studio status
   */
  static async getStudioStatus() {
    try {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);

      // Get current day metrics
      const [
        todayClasses,
        activeClients,
        currentEnrollments,
        todayAttendance,
        systemHealth
      ] = await Promise.all([
        Class.search({ 
          dateRange: { startDate: today, endDate: tomorrow },
          isActive: true 
        }),
        Client.search({ isActive: true, limit: 1 }),
        ClassEnrollment.search({ 
          dateRange: { startDate: today, endDate: tomorrow },
          enrollmentStatus: 'enrolled'
        }),
        Attendance.search({ 
          dateRange: { startDate: today, endDate: tomorrow }
        }),
        DashboardService.checkSystemHealth()
      ]);

      // Calculate real-time metrics
      const realTimeMetrics = {
        todayClasses: todayClasses.pagination.total,
        activeClients: activeClients.pagination.total,
        todayEnrollments: currentEnrollments.pagination.total,
        todayAttendance: todayAttendance.pagination.total,
        utilizationRate: DashboardService.calculateCurrentUtilization(todayClasses.classes)
      };

      // Get upcoming classes (next 4 hours)
      const upcomingClasses = await DashboardService.getUpcomingClasses(4);

      // Get recent activity
      const recentActivity = await DashboardService.getRecentActivity();

      return {
        success: true,
        data: {
          timestamp: now,
          realTimeMetrics,
          upcomingClasses,
          recentActivity,
          systemHealth,
          quickActions: DashboardService.generateQuickActions(realTimeMetrics, upcomingClasses)
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'STUDIO_STATUS_FAILED'
      };
    }
  }

  /**
   * Get comprehensive KPI dashboard
   */
  static async getKPIDashboard(kpiParams = {}) {
    try {
      const { 
        dateRange = {},
        kpiCategories = ['all'],
        includeTargets = true 
      } = kpiParams;

      const startDate = dateRange.startDate || new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
      const endDate = dateRange.endDate || new Date();

      // Get all KPI categories
      const kpis = {
        financial: await DashboardService.getFinancialKPIs(startDate, endDate),
        operational: await DashboardService.getOperationalKPIs(startDate, endDate),
        client: await DashboardService.getClientKPIs(startDate, endDate),
        quality: await DashboardService.getQualityKPIs(startDate, endDate),
        growth: await DashboardService.getGrowthKPIs(startDate, endDate)
      };

      // Filter by requested categories
      const filteredKPIs = kpiCategories.includes('all') ? 
        kpis : 
        Object.fromEntries(
          Object.entries(kpis).filter(([key]) => kpiCategories.includes(key))
        );

      // Add targets if requested
      let targets = null;
      if (includeTargets) {
        targets = DashboardService.getKPITargets();
      }

      // Calculate KPI scores
      const kpiScores = DashboardService.calculateKPIScores(filteredKPIs, targets);

      // Generate KPI insights
      const insights = DashboardService.generateKPIInsights(filteredKPIs, kpiScores);

      return {
        success: true,
        data: {
          period: { startDate, endDate },
          kpis: filteredKPIs,
          targets,
          scores: kpiScores,
          insights,
          summary: DashboardService.generateKPISummary(kpiScores),
          recommendations: DashboardService.generateKPIRecommendations(kpiScores, insights)
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'KPI_DASHBOARD_FAILED'
      };
    }
  }

  /**
   * Get financial dashboard
   */
  static async getFinancialDashboard(financialParams = {}) {
    try {
      const { 
        dateRange = {},
        includeForecasting = true,
        includeProfitability = true 
      } = financialParams;

      const startDate = dateRange.startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const endDate = dateRange.endDate || new Date();

      // Get comprehensive financial metrics
      const [
        revenueMetrics,
        packageMetrics,
        profitabilityMetrics,
        cashFlowMetrics
      ] = await Promise.all([
        DashboardService.getRevenueMetrics(startDate, endDate),
        DashboardService.getPackageFinancialMetrics(startDate, endDate),
        includeProfitability ? DashboardService.getProfitabilityMetrics(startDate, endDate) : null,
        DashboardService.getCashFlowMetrics(startDate, endDate)
      ]);

      // Generate financial insights
      const insights = DashboardService.generateFinancialInsights({
        revenue: revenueMetrics,
        packages: packageMetrics,
        profitability: profitabilityMetrics,
        cashFlow: cashFlowMetrics
      });

      let forecasting = null;
      if (includeForecasting) {
        forecasting = DashboardService.generateFinancialForecasting({
          revenue: revenueMetrics,
          packages: packageMetrics
        });
      }

      return {
        success: true,
        data: {
          period: { startDate, endDate },
          revenue: revenueMetrics,
          packages: packageMetrics,
          profitability: profitabilityMetrics,
          cashFlow: cashFlowMetrics,
          insights,
          forecasting,
          recommendations: DashboardService.generateFinancialRecommendations(insights, forecasting)
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'FINANCIAL_DASHBOARD_FAILED'
      };
    }
  }

  /**
   * Get client analytics dashboard
   */
  static async getClientDashboard(clientParams = {}) {
    try {
      const { 
        dateRange = {},
        includeSegmentation = true,
        includeLifecycle = true 
      } = clientParams;

      const startDate = dateRange.startDate || new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
      const endDate = dateRange.endDate || new Date();

      // Get client analytics
      const [
        clientMetrics,
        acquisitionMetrics,
        retentionMetrics,
        engagementMetrics
      ] = await Promise.all([
        DashboardService.getClientMetrics(startDate, endDate),
        DashboardService.getClientAcquisitionMetrics(startDate, endDate),
        DashboardService.getClientRetentionMetrics(startDate, endDate),
        DashboardService.getClientEngagementMetrics(startDate, endDate)
      ]);

      let segmentation = null;
      if (includeSegmentation) {
        segmentation = await DashboardService.getClientSegmentation();
      }

      let lifecycle = null;
      if (includeLifecycle) {
        lifecycle = await DashboardService.getClientLifecycleAnalysis();
      }

      // Generate client insights
      const insights = DashboardService.generateClientInsights({
        metrics: clientMetrics,
        acquisition: acquisitionMetrics,
        retention: retentionMetrics,
        engagement: engagementMetrics,
        segmentation,
        lifecycle
      });

      return {
        success: true,
        data: {
          period: { startDate, endDate },
          metrics: clientMetrics,
          acquisition: acquisitionMetrics,
          retention: retentionMetrics,
          engagement: engagementMetrics,
          segmentation,
          lifecycle,
          insights,
          recommendations: DashboardService.generateClientRecommendations(insights)
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'CLIENT_DASHBOARD_FAILED'
      };
    }
  }

  /**
   * Generate executive report
   */
  static async generateExecutiveReport(reportParams = {}) {
    try {
      const { 
        dateRange = {},
        reportType = 'monthly',
        includeRecommendations = true 
      } = reportParams;

      let startDate, endDate;
      
      switch (reportType) {
        case 'weekly':
          endDate = new Date();
          startDate = new Date(endDate.getTime() - 7 * 24 * 60 * 60 * 1000);
          break;
        case 'monthly':
          endDate = new Date();
          startDate = new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
          break;
        case 'quarterly':
          endDate = new Date();
          startDate = new Date(endDate.getTime() - 90 * 24 * 60 * 60 * 1000);
          break;
        default:
          startDate = dateRange.startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
          endDate = dateRange.endDate || new Date();
      }

      // Get comprehensive data for executive summary
      const [
        overview,
        kpiDashboard,
        financialDashboard,
        clientDashboard
      ] = await Promise.all([
        DashboardService.getDashboardOverview({ 
          dateRange: { startDate, endDate }, 
          includeProjections: true, 
          includeComparisons: true 
        }),
        DashboardService.getKPIDashboard({ 
          dateRange: { startDate, endDate } 
        }),
        DashboardService.getFinancialDashboard({ 
          dateRange: { startDate, endDate } 
        }),
        DashboardService.getClientDashboard({ 
          dateRange: { startDate, endDate } 
        })
      ]);

      // Generate executive summary
      const executiveSummary = DashboardService.generateExecutiveSummary({
        overview: overview.data,
        kpis: kpiDashboard.data,
        financial: financialDashboard.data,
        client: clientDashboard.data
      });

      // Generate key achievements and concerns
      const achievements = DashboardService.identifyKeyAchievements({
        overview: overview.data,
        kpis: kpiDashboard.data,
        financial: financialDashboard.data
      });

      const concerns = DashboardService.identifyKeyConcerns({
        overview: overview.data,
        kpis: kpiDashboard.data,
        financial: financialDashboard.data
      });

      let strategicRecommendations = null;
      if (includeRecommendations) {
        strategicRecommendations = DashboardService.generateStrategicRecommendations({
          achievements,
          concerns,
          trends: overview.data.comparisons
        });
      }

      return {
        success: true,
        data: {
          reportType,
          period: { startDate, endDate },
          generatedAt: new Date(),
          executiveSummary,
          achievements,
          concerns,
          strategicRecommendations,
          appendices: {
            detailedMetrics: {
              kpis: kpiDashboard.data.kpis,
              financial: financialDashboard.data,
              client: clientDashboard.data.metrics
            },
            recommendations: {
              kpi: kpiDashboard.data.recommendations,
              financial: financialDashboard.data.recommendations,
              client: clientDashboard.data.recommendations
            }
          }
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: 'EXECUTIVE_REPORT_FAILED'
      };
    }
  }

  /**
   * Helper Methods for Metrics Calculation
   */

  /**
   * Get business metrics
   */
  static async getBusinessMetrics(startDate, endDate) {
    const [
      totalClients,
      activeClients,
      totalClasses,
      totalEnrollments,
      totalAttendance
    ] = await Promise.all([
      Client.search({ limit: 1 }),
      Client.search({ isActive: true, limit: 1 }),
      Class.search({ isActive: true, limit: 1 }),
      ClassEnrollment.search({ 
        dateRange: { startDate, endDate },
        limit: 1 
      }),
      Attendance.search({ 
        dateRange: { startDate, endDate },
        limit: 1 
      })
    ]);

    return {
      totalClients: totalClients.pagination.total,
      activeClients: activeClients.pagination.total,
      totalClasses: totalClasses.pagination.total,
      periodEnrollments: totalEnrollments.pagination.total,
      periodAttendance: totalAttendance.pagination.total,
      clientActivationRate: totalClients.pagination.total > 0 ? 
        Math.round((activeClients.pagination.total / totalClients.pagination.total) * 100) : 0,
      averageEnrollmentsPerClient: activeClients.pagination.total > 0 ? 
        Math.round(totalEnrollments.pagination.total / activeClients.pagination.total) : 0
    };
  }

  /**
   * Get operational metrics
   */
  static async getOperationalMetrics(startDate, endDate) {
    const [
      classUtilization,
      attendanceRate,
      trainerWorkload,
      capacityAnalysis
    ] = await Promise.all([
      DashboardService.calculateClassUtilization(startDate, endDate),
      DashboardService.calculateAttendanceRate(startDate, endDate),
      DashboardService.calculateTrainerWorkload(),
      DashboardService.calculateCapacityAnalysis()
    ]);

    return {
      classUtilization,
      attendanceRate,
      trainerWorkload,
      capacityAnalysis,
      operationalEfficiency: DashboardService.calculateOperationalEfficiency({
        utilization: classUtilization,
        attendance: attendanceRate,
        capacity: capacityAnalysis
      })
    };
  }

  /**
   * Get financial metrics
   */
  static async getFinancialMetrics(startDate, endDate) {
    const [
      packageSales,
      revenueData,
      sessionUtilization
    ] = await Promise.all([
      PackageAssignment.search({ 
        dateRange: { startDate, endDate },
        limit: 1000 
      }),
      DashboardService.calculateRevenue(startDate, endDate),
      DashboardService.calculateSessionUtilization(startDate, endDate)
    ]);

    const totalRevenue = packageSales.packageAssignments.reduce(
      (sum, assignment) => sum + (assignment.package?.price || 0), 0
    );

    return {
      totalRevenue,
      averagePackageValue: packageSales.pagination.total > 0 ? 
        Math.round(totalRevenue / packageSales.pagination.total) : 0,
      packagesSold: packageSales.pagination.total,
      sessionUtilization,
      revenuePerClient: revenueData.activeClients > 0 ? 
        Math.round(totalRevenue / revenueData.activeClients) : 0,
      revenueGrowthRate: revenueData.growthRate || 0
    };
  }

  /**
   * Get client metrics
   */
  static async getClientMetrics(startDate, endDate) {
    const [
      newClients,
      retentionData,
      engagementData
    ] = await Promise.all([
      Client.search({ 
        dateRange: { startDate, endDate },
        limit: 1 
      }),
      DashboardService.calculateClientRetention(startDate, endDate),
      DashboardService.calculateClientEngagement(startDate, endDate)
    ]);

    return {
      newClientsAcquired: newClients.pagination.total,
      clientRetentionRate: retentionData.retentionRate,
      averageClientLifespan: retentionData.averageLifespan,
      clientEngagementScore: engagementData.engagementScore,
      clientSatisfactionScore: 85, // Placeholder - would come from surveys
      clientReferralRate: 15 // Placeholder - would track referrals
    };
  }

  /**
   * Get class metrics
   */
  static async getClassMetrics(startDate, endDate) {
    const [
      classData,
      popularityData,
      performanceData
    ] = await Promise.all([
      Class.search({ isActive: true }),
      DashboardService.calculateClassPopularity(startDate, endDate),
      DashboardService.calculateClassPerformance(startDate, endDate)
    ]);

    return {
      totalActiveClasses: classData.pagination.total,
      averageClassSize: performanceData.averageSize,
      mostPopularClass: popularityData.mostPopular,
      classUtilizationRate: performanceData.utilizationRate,
      classVariety: DashboardService.calculateClassVariety(classData.classes),
      newClassesAdded: 0 // Would track newly added classes in period
    };
  }

  /**
   * Get trainer metrics
   */
  static async getTrainerMetrics(startDate, endDate) {
    const [
      trainerData,
      workloadData,
      performanceData
    ] = await Promise.all([
      Trainer.search({ isActive: true }),
      DashboardService.calculateTrainerWorkload(),
      DashboardService.calculateTrainerPerformance(startDate, endDate)
    ]);

    return {
      totalActiveTrainers: trainerData.pagination.total,
      averageTrainerWorkload: workloadData.average,
      trainerUtilizationRate: workloadData.utilizationRate,
      topPerformingTrainer: performanceData.topPerformer,
      trainerRetentionRate: 95, // Placeholder - would track trainer retention
      averageTrainerExperience: performanceData.averageExperience
    };
  }

  /**
   * Calculate class utilization
   */
  static async calculateClassUtilization(startDate, endDate) {
    const classes = await Class.search({ 
      isActive: true,
      dateRange: { startDate, endDate }
    });

    if (classes.classes.length === 0) {
      return { rate: 0, totalCapacity: 0, totalEnrolled: 0 };
    }

    const totalCapacity = classes.classes.reduce((sum, c) => sum + c.maxCapacity, 0);
    const totalEnrolled = classes.classes.reduce((sum, c) => sum + c.currentEnrollment, 0);

    return {
      rate: totalCapacity > 0 ? Math.round((totalEnrolled / totalCapacity) * 100) : 0,
      totalCapacity,
      totalEnrolled,
      availableSpots: totalCapacity - totalEnrolled
    };
  }

  /**
   * Calculate attendance rate
   */
  static async calculateAttendanceRate(startDate, endDate) {
    const attendance = await Attendance.search({ 
      dateRange: { startDate, endDate }
    });

    if (attendance.attendance.length === 0) {
      return { rate: 0, totalSessions: 0, attended: 0 };
    }

    const totalSessions = attendance.attendance.length;
    const attended = attendance.attendance.filter(a => 
      ['present', 'late'].includes(a.attendanceStatus)
    ).length;

    return {
      rate: Math.round((attended / totalSessions) * 100),
      totalSessions,
      attended,
      noShows: totalSessions - attended
    };
  }

  /**
   * Calculate trainer workload
   */
  static async calculateTrainerWorkload() {
    const trainers = await Trainer.search({ isActive: true });
    
    if (trainers.trainers.length === 0) {
      return { average: 0, utilizationRate: 0 };
    }

    const workloads = await Promise.all(
      trainers.trainers.map(async (trainer) => {
        const classes = await Class.search({ trainerId: trainer.id });
        return classes.pagination.total;
      })
    );

    const totalWorkload = workloads.reduce((sum, w) => sum + w, 0);
    const averageWorkload = totalWorkload / trainers.trainers.length;
    
    // Assuming optimal workload is 20 classes per trainer
    const utilizationRate = Math.round((averageWorkload / 20) * 100);

    return {
      average: Math.round(averageWorkload),
      utilizationRate: Math.min(utilizationRate, 100),
      distribution: workloads
    };
  }

  /**
   * Calculate capacity analysis
   */
  static async calculateCapacityAnalysis() {
    const classes = await Class.search({ isActive: true });
    
    if (classes.classes.length === 0) {
      return { efficiency: 0, waste: 0, opportunity: 0 };
    }

    const totalCapacity = classes.classes.reduce((sum, c) => sum + c.maxCapacity, 0);
    const totalEnrolled = classes.classes.reduce((sum, c) => sum + c.currentEnrollment, 0);
    const utilizationRate = totalCapacity > 0 ? (totalEnrolled / totalCapacity) * 100 : 0;

    return {
      efficiency: Math.round(utilizationRate),
      waste: Math.round(100 - utilizationRate),
      opportunity: totalCapacity - totalEnrolled,
      totalCapacity,
      totalEnrolled
    };
  }

  /**
   * Calculate operational efficiency
   */
  static calculateOperationalEfficiency({ utilization, attendance, capacity }) {
    // Weighted average of key operational metrics
    const weights = { utilization: 0.4, attendance: 0.4, capacity: 0.2 };
    
    const efficiency = 
      (utilization.rate * weights.utilization) +
      (attendance.rate * weights.attendance) +
      (capacity.efficiency * weights.capacity);

    return {
      score: Math.round(efficiency),
      components: {
        utilization: utilization.rate,
        attendance: attendance.rate,
        capacity: capacity.efficiency
      },
      rating: DashboardService.getEfficiencyRating(efficiency)
    };
  }

  /**
   * Get efficiency rating
   */
  static getEfficiencyRating(score) {
    if (score >= 90) return 'Excellent';
    if (score >= 80) return 'Very Good';
    if (score >= 70) return 'Good';
    if (score >= 60) return 'Fair';
    return 'Needs Improvement';
  }

  /**
   * Calculate revenue
   */
  static async calculateRevenue(startDate, endDate) {
    // This would be more complex in a real implementation
    // For now, estimating based on package sales
    const packageSales = await PackageAssignment.search({ 
      dateRange: { startDate, endDate }
    });

    const activeClients = await Client.search({ isActive: true, limit: 1 });

    return {
      total: packageSales.packageAssignments.reduce(
        (sum, assignment) => sum + (assignment.package?.price || 0), 0
      ),
      activeClients: activeClients.pagination.total,
      growthRate: 10 // Placeholder - would calculate from historical data
    };
  }

  /**
   * Calculate session utilization
   */
  static async calculateSessionUtilization(startDate, endDate) {
    const [packageAssignments, attendance] = await Promise.all([
      PackageAssignment.search({ dateRange: { startDate, endDate } }),
      Attendance.search({ dateRange: { startDate, endDate } })
    ]);

    const totalSessionsPurchased = packageAssignments.packageAssignments.reduce(
      (sum, assignment) => sum + (assignment.package?.sessionsIncluded || 0), 0
    );

    const totalSessionsUsed = attendance.attendance.filter(a => 
      ['present', 'late'].includes(a.attendanceStatus)
    ).length;

    return {
      utilizationRate: totalSessionsPurchased > 0 ? 
        Math.round((totalSessionsUsed / totalSessionsPurchased) * 100) : 0,
      sessionsPurchased: totalSessionsPurchased,
      sessionsUsed: totalSessionsUsed,
      sessionsRemaining: totalSessionsPurchased - totalSessionsUsed
    };
  }

  /**
   * Calculate client retention
   */
  static async calculateClientRetention(startDate, endDate) {
    // Simplified retention calculation
    const [totalClients, activeClients] = await Promise.all([
      Client.search({ limit: 1 }),
      Client.search({ isActive: true, limit: 1 })
    ]);

    return {
      retentionRate: totalClients.pagination.total > 0 ? 
        Math.round((activeClients.pagination.total / totalClients.pagination.total) * 100) : 0,
      averageLifespan: 180 // Placeholder - days
    };
  }

  /**
   * Calculate client engagement
   */
  static async calculateClientEngagement(startDate, endDate) {
    const [enrollments, attendance] = await Promise.all([
      ClassEnrollment.search({ dateRange: { startDate, endDate } }),
      Attendance.search({ dateRange: { startDate, endDate } })
    ]);

    const attendanceRate = enrollments.pagination.total > 0 ? 
      (attendance.pagination.total / enrollments.pagination.total) * 100 : 0;

    return {
      engagementScore: Math.round(attendanceRate),
      totalEnrollments: enrollments.pagination.total,
      totalAttendance: attendance.pagination.total
    };
  }

  /**
   * Calculate class popularity
   */
  static async calculateClassPopularity(startDate, endDate) {
    const classes = await Class.search({ isActive: true });
    
    // Would analyze enrollment and attendance data to determine popularity
    // For now, returning placeholder
    return {
      mostPopular: classes.classes.length > 0 ? classes.classes[0].getDisplayName() : 'No classes',
      leastPopular: classes.classes.length > 1 ? classes.classes[classes.classes.length - 1].getDisplayName() : 'No classes'
    };
  }

  /**
   * Calculate class performance
   */
  static async calculateClassPerformance(startDate, endDate) {
    const classes = await Class.search({ isActive: true });
    
    if (classes.classes.length === 0) {
      return { averageSize: 0, utilizationRate: 0 };
    }

    const totalEnrollment = classes.classes.reduce((sum, c) => sum + c.currentEnrollment, 0);
    const totalCapacity = classes.classes.reduce((sum, c) => sum + c.maxCapacity, 0);

    return {
      averageSize: Math.round(totalEnrollment / classes.classes.length),
      utilizationRate: totalCapacity > 0 ? Math.round((totalEnrollment / totalCapacity) * 100) : 0
    };
  }

  /**
   * Calculate class variety
   */
  static calculateClassVariety(classes) {
    const types = new Set(classes.map(c => c.classType));
    const levels = new Set(classes.map(c => c.level));

    return {
      uniqueTypes: types.size,
      uniqueLevels: levels.size,
      totalCombinations: types.size * levels.size,
      varietyScore: Math.round((types.size + levels.size) / 2 * 10)
    };
  }

  /**
   * Calculate trainer performance
   */
  static async calculateTrainerPerformance(startDate, endDate) {
    const trainers = await Trainer.search({ isActive: true });
    
    if (trainers.trainers.length === 0) {
      return { topPerformer: 'No trainers', averageExperience: 0 };
    }

    // Would analyze actual performance metrics
    // For now, returning placeholder data
    return {
      topPerformer: trainers.trainers[0].getDisplayName(),
      averageExperience: Math.round(
        trainers.trainers.reduce((sum, t) => sum + (t.experienceYears || 0), 0) / 
        trainers.trainers.length
      )
    };
  }

  /**
   * Generate executive insights
   */
  static generateExecutiveInsights(metricsData) {
    const insights = [];

    // Business performance insights
    if (metricsData.business.clientActivationRate >= 90) {
      insights.push({
        type: 'success',
        category: 'business',
        message: 'Excellent client activation rate indicates strong onboarding',
        impact: 'high'
      });
    } else if (metricsData.business.clientActivationRate < 70) {
      insights.push({
        type: 'concern',
        category: 'business',
        message: 'Low client activation rate may indicate onboarding issues',
        impact: 'medium'
      });
    }

    // Operational insights
    if (metricsData.operational.operationalEfficiency.score >= 85) {
      insights.push({
        type: 'positive',
        category: 'operations',
        message: 'High operational efficiency across all metrics',
        impact: 'high'
      });
    }

    // Financial insights
    if (metricsData.financial.revenueGrowthRate > 15) {
      insights.push({
        type: 'growth',
        category: 'financial',
        message: `Strong revenue growth of ${metricsData.financial.revenueGrowthRate}%`,
        impact: 'high'
      });
    }

    return insights;
  }

  /**
   * Calculate business health score
   */
  static calculateBusinessHealthScore(metricsData) {
    const factors = [
      { metric: metricsData.business.clientActivationRate, weight: 20, max: 100 },
      { metric: metricsData.operational.operationalEfficiency.score, weight: 25, max: 100 },
      { metric: metricsData.financial.revenueGrowthRate + 100, weight: 20, max: 200 }, // Normalized to positive
      { metric: metricsData.operational.attendanceRate.rate, weight: 15, max: 100 },
      { metric: metricsData.operational.classUtilization.rate, weight: 20, max: 100 }
    ];

    let totalScore = 0;
    let totalWeight = 0;

    factors.forEach(factor => {
      const normalizedScore = Math.min(factor.metric / factor.max * 100, 100);
      totalScore += normalizedScore * factor.weight;
      totalWeight += factor.weight;
    });

    const healthScore = totalWeight > 0 ? Math.round(totalScore / totalWeight) : 0;

    return {
      score: healthScore,
      rating: DashboardService.getHealthRating(healthScore),
      factors: factors.map(f => ({
        name: f.name,
        score: Math.min(f.metric / f.max * 100, 100),
        weight: f.weight
      }))
    };
  }

  /**
   * Get health rating
   */
  static getHealthRating(score) {
    if (score >= 90) return 'Excellent';
    if (score >= 80) return 'Very Good';
    if (score >= 70) return 'Good';
    if (score >= 60) return 'Fair';
    return 'Needs Attention';
  }

  /**
   * Generate business projections
   */
  static async generateBusinessProjections(metricsData) {
    // Simple linear projections based on current trends
    const projections = {
      nextMonth: {
        revenue: Math.round(metricsData.financial.total * 1.1),
        clients: Math.round(metricsData.client.newClientsAcquired * 1.05),
        confidence: 'medium'
      },
      nextQuarter: {
        revenue: Math.round(metricsData.financial.total * 3.5),
        clients: Math.round(metricsData.client.newClientsAcquired * 3.2),
        confidence: 'low'
      }
    };

    return projections;
  }

  /**
   * Generate period comparisons
   */
  static async generatePeriodComparisons(startDate, endDate) {
    const periodLength = endDate - startDate;
    const previousEndDate = new Date(startDate - 1);
    const previousStartDate = new Date(previousEndDate - periodLength);

    const [currentMetrics, previousMetrics] = await Promise.all([
      DashboardService.getBusinessMetrics(startDate, endDate),
      DashboardService.getBusinessMetrics(previousStartDate, previousEndDate)
    ]);

    return {
      clientGrowth: currentMetrics.activeClients - previousMetrics.activeClients,
      enrollmentChange: currentMetrics.periodEnrollments - previousMetrics.periodEnrollments,
      attendanceChange: currentMetrics.periodAttendance - previousMetrics.periodAttendance,
      activationRateChange: currentMetrics.clientActivationRate - previousMetrics.clientActivationRate
    };
  }

  /**
   * Generate business alerts
   */
  static generateBusinessAlerts(insights, healthScore) {
    const alerts = [];

    // Health score alerts
    if (healthScore.score < 60) {
      alerts.push({
        type: 'critical',
        title: 'Business Health Concern',
        message: `Business health score is ${healthScore.score}% - immediate attention required`,
        priority: 'high'
      });
    }

    // Insight-based alerts
    const concernInsights = insights.filter(i => i.type === 'concern');
    if (concernInsights.length > 2) {
      alerts.push({
        type: 'warning',
        title: 'Multiple Operational Concerns',
        message: `${concernInsights.length} areas need attention`,
        priority: 'medium'
      });
    }

    return alerts;
  }

  /**
   * Generate executive recommendations
   */
  static generateExecutiveRecommendations(insights, healthScore) {
    const recommendations = [];

    if (healthScore.score < 70) {
      recommendations.push({
        type: 'strategic',
        title: 'Business Health Improvement Plan',
        description: 'Implement comprehensive improvement plan across all metrics',
        priority: 'high',
        timeframe: '30 days'
      });
    }

    // Growth opportunities
    recommendations.push({
      type: 'growth',
      title: 'Capacity Expansion Analysis',
      description: 'Evaluate opportunities for class and trainer expansion',
      priority: 'medium',
      timeframe: '60 days'
    });

    return recommendations;
  }

  /**
   * Calculate current utilization
   */
  static calculateCurrentUtilization(classes) {
    if (classes.length === 0) return 0;

    const totalCapacity = classes.reduce((sum, c) => sum + c.maxCapacity, 0);
    const totalEnrolled = classes.reduce((sum, c) => sum + c.currentEnrollment, 0);

    return totalCapacity > 0 ? Math.round((totalEnrolled / totalCapacity) * 100) : 0;
  }

  /**
   * Get upcoming classes
   */
  static async getUpcomingClasses(hours) {
    const now = new Date();
    const futureTime = new Date(now.getTime() + hours * 60 * 60 * 1000);

    const classes = await Class.search({
      dateRange: { startDate: now, endDate: futureTime },
      isActive: true,
      limit: 10
    });

    return classes.classes.map(c => ({
      id: c.id,
      name: c.getDisplayName(),
      time: c.getTimeRange(),
      enrollment: `${c.currentEnrollment}/${c.maxCapacity}`,
      trainer: c.trainerName
    }));
  }

  /**
   * Get recent activity
   */
  static async getRecentActivity() {
    const [recentEnrollments, recentAttendance] = await Promise.all([
      ClassEnrollment.search({ limit: 5, sortBy: 'createdAt', sortOrder: 'desc' }),
      Attendance.search({ limit: 5, sortBy: 'recordedAt', sortOrder: 'desc' })
    ]);

    const activities = [
      ...recentEnrollments.enrollments.map(e => ({
        type: 'enrollment',
        message: `${e.clientName} enrolled in ${e.className}`,
        timestamp: e.createdAt
      })),
      ...recentAttendance.attendance.map(a => ({
        type: 'attendance',
        message: `${a.clientName} ${a.attendanceStatus} for ${a.className}`,
        timestamp: a.recordedAt
      }))
    ].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)).slice(0, 10);

    return activities;
  }

  /**
   * Check system health
   */
  static async checkSystemHealth() {
    // Placeholder for system health checks
    return {
      database: 'healthy',
      services: 'operational',
      lastBackup: new Date(),
      uptime: '99.9%'
    };
  }

  /**
   * Generate quick actions
   */
  static generateQuickActions(metrics, upcomingClasses) {
    const actions = [];

    if (metrics.utilizationRate < 70) {
      actions.push({
        type: 'marketing',
        title: 'Boost Class Enrollment',
        description: 'Send promotional offers to increase class utilization',
        priority: 'medium'
      });
    }

    if (upcomingClasses.length > 0) {
      actions.push({
        type: 'operations',
        title: 'Review Upcoming Classes',
        description: `${upcomingClasses.length} classes starting soon`,
        priority: 'low'
      });
    }

    return actions;
  }

  /**
   * Additional helper methods would continue here...
   * Including KPI calculations, financial metrics, client analytics, etc.
   * For brevity, I'll include placeholders for the remaining methods
   */

  static async getFinancialKPIs(startDate, endDate) {
    return {
      revenue: 15000,
      profit: 3000,
      marginRate: 20,
      growthRate: 12
    };
  }

  static async getOperationalKPIs(startDate, endDate) {
    return {
      utilizationRate: 75,
      attendanceRate: 85,
      efficiency: 80,
      capacity: 90
    };
  }

  static async getClientKPIs(startDate, endDate) {
    return {
      acquisitionRate: 10,
      retentionRate: 85,
      satisfactionScore: 4.2,
      lifetimeValue: 1200
    };
  }

  static async getQualityKPIs(startDate, endDate) {
    return {
      instructorRating: 4.5,
      facilityRating: 4.3,
      programQuality: 4.4,
      customerService: 4.6
    };
  }

  static async getGrowthKPIs(startDate, endDate) {
    return {
      clientGrowthRate: 15,
      revenueGrowthRate: 12,
      classExpansionRate: 8,
      marketPenetration: 25
    };
  }

  static getKPITargets() {
    return {
      financial: { revenue: 20000, profit: 5000, marginRate: 25, growthRate: 15 },
      operational: { utilizationRate: 85, attendanceRate: 90, efficiency: 85, capacity: 95 },
      client: { acquisitionRate: 15, retentionRate: 90, satisfactionScore: 4.5, lifetimeValue: 1500 },
      quality: { instructorRating: 4.7, facilityRating: 4.5, programQuality: 4.6, customerService: 4.8 },
      growth: { clientGrowthRate: 20, revenueGrowthRate: 18, classExpansionRate: 12, marketPenetration: 35 }
    };
  }

  static calculateKPIScores(kpis, targets) {
    // Calculate performance scores against targets
    const scores = {};
    
    Object.keys(kpis).forEach(category => {
      scores[category] = {};
      Object.keys(kpis[category]).forEach(metric => {
        const actual = kpis[category][metric];
        const target = targets ? targets[category]?.[metric] : null;
        scores[category][metric] = target ? Math.round((actual / target) * 100) : 100;
      });
    });

    return scores;
  }

  static generateKPIInsights(kpis, scores) {
    const insights = [];
    
    // Analyze each category for insights
    Object.entries(scores).forEach(([category, categoryScores]) => {
      const avgScore = Object.values(categoryScores).reduce((sum, score) => sum + score, 0) / Object.values(categoryScores).length;
      
      if (avgScore >= 100) {
        insights.push({
          type: 'success',
          category,
          message: `${category} KPIs exceeding targets`,
          score: Math.round(avgScore)
        });
      } else if (avgScore < 80) {
        insights.push({
          type: 'concern',
          category,
          message: `${category} KPIs below acceptable levels`,
          score: Math.round(avgScore)
        });
      }
    });

    return insights;
  }

  static generateKPISummary(scores) {
    const allScores = Object.values(scores).flatMap(category => Object.values(category));
    const overallScore = allScores.reduce((sum, score) => sum + score, 0) / allScores.length;
    
    return {
      overallScore: Math.round(overallScore),
      categoriesAboveTarget: Object.values(scores).filter(category => 
        Object.values(category).reduce((sum, score) => sum + score, 0) / Object.values(category).length >= 100
      ).length,
      totalCategories: Object.keys(scores).length
    };
  }

  static generateKPIRecommendations(scores, insights) {
    const recommendations = [];
    
    insights.filter(i => i.type === 'concern').forEach(concern => {
      recommendations.push({
        type: 'improvement',
        category: concern.category,
        title: `Improve ${concern.category} Performance`,
        description: `Focus on underperforming ${concern.category} metrics`,
        priority: 'high'
      });
    });

    return recommendations;
  }

  // Additional placeholder methods for comprehensive dashboard functionality
  static async getRevenueMetrics(startDate, endDate) { return {}; }
  static async getPackageFinancialMetrics(startDate, endDate) { return {}; }
  static async getProfitabilityMetrics(startDate, endDate) { return {}; }
  static async getCashFlowMetrics(startDate, endDate) { return {}; }
  static generateFinancialInsights(data) { return []; }
  static generateFinancialForecasting(data) { return {}; }
  static generateFinancialRecommendations(insights, forecasting) { return []; }
  
  static async getClientAcquisitionMetrics(startDate, endDate) { return {}; }
  static async getClientRetentionMetrics(startDate, endDate) { return {}; }
  static async getClientEngagementMetrics(startDate, endDate) { return {}; }
  static async getClientSegmentation() { return {}; }
  static async getClientLifecycleAnalysis() { return {}; }
  static generateClientInsights(data) { return []; }
  static generateClientRecommendations(insights) { return []; }

  static generateExecutiveSummary(data) { return {}; }
  static identifyKeyAchievements(data) { return []; }
  static identifyKeyConcerns(data) { return []; }
  static generateStrategicRecommendations(data) { return []; }
}

module.exports = { DashboardService };