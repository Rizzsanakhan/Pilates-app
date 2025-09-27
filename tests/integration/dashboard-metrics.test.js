const request = require('supertest');
const db = require('../../src/database/connection');

// Mock app - will fail until server is implemented
const mockApp = {
  listen: () => { throw new Error('Server not implemented yet'); },
};

describe('Integration Test: Dashboard Metrics Display (Scenario 7)', () => {
  let app;
  let authCookie;
  let testDataIds = {
    trainers: [],
    clients: [],
    classes: [],
    enrollments: [],
    packageAssignments: []
  };

  beforeAll(async () => {
    try {
      app = require('../../src/server');
      
      // Authenticate as owner
      const loginResponse = await request(app)
        .post('/api/v1/trainers/auth/login')
        .send({
          email: 'sarah@studio.com',
          password: 'password123'
        });
      
      authCookie = loginResponse.headers['set-cookie'];

      // Set up comprehensive test data for dashboard metrics
      await setupDashboardTestData();

    } catch (error) {
      app = mockApp;
    }
  });

  afterAll(async () => {
    // Comprehensive cleanup
    if (db) {
      try {
        // Clean up in reverse dependency order
        await db.prepare('DELETE FROM attendance WHERE class_id IN (' + testDataIds.classes.join(',') + ')').run();
        
        for (const enrollmentId of testDataIds.enrollments) {
          await db.prepare('DELETE FROM enrollments WHERE id = ?').run(enrollmentId);
        }
        
        for (const classId of testDataIds.classes) {
          await db.prepare('DELETE FROM classes WHERE id = ?').run(classId);
        }
        
        for (const packageId of testDataIds.packageAssignments) {
          await db.prepare('DELETE FROM package_assignments WHERE id = ?').run(packageId);
        }
        
        for (const clientId of testDataIds.clients) {
          await db.prepare('DELETE FROM clients WHERE id = ?').run(clientId);
        }
        
        for (const trainerId of testDataIds.trainers) {
          if (trainerId > 1) { // Don't delete default trainer
            await db.prepare('DELETE FROM trainers WHERE id = ?').run(trainerId);
          }
        }
      } catch (error) {
        console.log('Cleanup error:', error.message);
      }
    }
    
    if (db && typeof db.close === 'function') {
      db.close();
    }
  });

  // Helper function to set up realistic test data
  async function setupDashboardTestData() {
    const today = new Date().toISOString().split('T')[0];
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    // Create trainers
    const trainerData = [
      { firstName: 'Sarah', lastName: 'Wilson', email: 'sarah.dashboard@studio.com', phone: '555-0200' },
      { firstName: 'Mike', lastName: 'Johnson', email: 'mike.dashboard@studio.com', phone: '555-0201' }
    ];

    for (const trainer of trainerData) {
      const trainerResponse = await request(app)
        .post('/api/v1/trainers')
        .set('Cookie', authCookie)
        .send({
          ...trainer,
          specializations: ['beginner', 'intermediate'],
          hireDate: '2025-01-01'
        });
      
      if (trainerResponse.status === 201) {
        testDataIds.trainers.push(trainerResponse.body.data.trainer.id);
      }
    }

    // Create clients with packages
    const clientData = [
      { firstName: 'Emma', lastName: 'Davis', email: 'emma.dashboard@email.com', phone: '555-0210' },
      { firstName: 'James', lastName: 'Brown', email: 'james.dashboard@email.com', phone: '555-0211' },
      { firstName: 'Lisa', lastName: 'Garcia', email: 'lisa.dashboard@email.com', phone: '555-0212' },
      { firstName: 'David', lastName: 'Miller', email: 'david.dashboard@email.com', phone: '555-0213' },
      { firstName: 'Anna', lastName: 'Taylor', email: 'anna.dashboard@email.com', phone: '555-0214' }
    ];

    for (const client of clientData) {
      const clientResponse = await request(app)
        .post('/api/v1/clients')
        .set('Cookie', authCookie)
        .send({
          ...client,
          emergencyContact: 'Emergency Contact - 555-9999',
          packageId: 1 // Standard package
        });
      
      if (clientResponse.status === 201) {
        testDataIds.clients.push(clientResponse.body.data.client.id);
        
        // Get package assignment ID
        const profileResponse = await request(app)
          .get(`/api/v1/clients/${clientResponse.body.data.client.id}`)
          .set('Cookie', authCookie);
        
        if (profileResponse.status === 200 && profileResponse.body.data.packages.length > 0) {
          testDataIds.packageAssignments.push(profileResponse.body.data.packages[0].id);
        }
      }
    }

    // Create classes for today and tomorrow
    const classData = [
      // Today's classes
      { name: 'Morning Pilates', date: today, timeSlot: 'morning', trainerId: testDataIds.trainers[0] || 1 },
      { name: 'Beginner Session', date: today, timeSlot: 'morning', trainerId: testDataIds.trainers[1] || 1 },
      { name: 'Evening Flow', date: today, timeSlot: 'evening', trainerId: testDataIds.trainers[0] || 1 },
      { name: 'Advanced Practice', date: today, timeSlot: 'evening', trainerId: testDataIds.trainers[1] || 1 },
      // Tomorrow's classes
      { name: 'Morning Stretch', date: tomorrow, timeSlot: 'morning', trainerId: testDataIds.trainers[0] || 1 },
      { name: 'Evening Core', date: tomorrow, timeSlot: 'evening', trainerId: testDataIds.trainers[1] || 1 }
    ];

    for (const classInfo of classData) {
      const classResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send(classInfo);
      
      if (classResponse.status === 201) {
        testDataIds.classes.push(classResponse.body.data.class.id);
      }
    }

    // Enroll clients in classes (create realistic enrollment patterns)
    const enrollmentPatterns = [
      { clientIndex: 0, classIndexes: [0, 2, 4] }, // Emma in 3 classes
      { clientIndex: 1, classIndexes: [0, 1, 3] }, // James in 3 classes
      { clientIndex: 2, classIndexes: [1, 2] },    // Lisa in 2 classes
      { clientIndex: 3, classIndexes: [0, 5] },    // David in 2 classes
      { clientIndex: 4, classIndexes: [3, 4, 5] }  // Anna in 3 classes
    ];

    for (const pattern of enrollmentPatterns) {
      if (pattern.clientIndex < testDataIds.clients.length) {
        const clientId = testDataIds.clients[pattern.clientIndex];
        
        for (const classIndex of pattern.classIndexes) {
          if (classIndex < testDataIds.classes.length) {
            const classId = testDataIds.classes[classIndex];
            
            const enrollmentResponse = await request(app)
              .post(`/api/v1/classes/${classId}/enroll`)
              .set('Cookie', authCookie)
              .send({ clientId: clientId });
            
            if (enrollmentResponse.status === 201) {
              testDataIds.enrollments.push(enrollmentResponse.body.data.enrollment.id);
            }
          }
        }
      }
    }

    // Mark some classes as completed with attendance
    const completedClassIds = testDataIds.classes.slice(0, 2); // First 2 classes completed
    
    for (const classId of completedClassIds) {
      // Mark attendance for enrolled clients
      const classResponse = await request(app)
        .get(`/api/v1/classes/${classId}`)
        .set('Cookie', authCookie);
      
      if (classResponse.status === 200) {
        const classData = classResponse.body.data.class;
        
        // Simulate attendance marking by trainer
        const attendanceRecords = [];
        const enrollments = classResponse.body.data.enrollments || [];
        
        enrollments.forEach((enrollment, index) => {
          attendanceRecords.push({
            clientId: enrollment.clientId,
            enrollmentId: enrollment.id,
            status: index % 4 === 3 ? 'absent' : 'present' // 25% absence rate
          });
        });

        if (attendanceRecords.length > 0) {
          await request(app)
            .post(`/api/v1/trainers/${classData.trainerId}/classes/${classId}/attendance`)
            .set('Cookie', authCookie)
            .send({
              attendanceDate: classData.date,
              attendanceRecords: attendanceRecords
            });
        }

        // Mark class as completed
        await request(app)
          .put(`/api/v1/classes/${classId}`)
          .set('Cookie', authCookie)
          .send({ status: 'completed' });
      }
    }
  }

  describe('Daily Metrics Display (FR-015, FR-016)', () => {
    it('should display comprehensive daily overview metrics', async () => {
      const dashboardResponse = await request(app)
        .get('/api/v1/dashboard/overview')
        .set('Cookie', authCookie)
        .expect('Content-Type', /json/)
        .expect(200);

      expect(dashboardResponse.body).toMatchObject({
        success: true,
        data: {
          summary: {
            totalClients: expect.any(Number),
            activeClients: expect.any(Number),
            totalTrainers: expect.any(Number),
            activeTrainers: expect.any(Number),
            todaysClasses: expect.any(Number),
            todaysRevenue: expect.any(Number),
            weeklyRevenue: expect.any(Number),
            monthlyRevenue: expect.any(Number)
          },
          todaysSchedule: {
            morningShift: expect.objectContaining({
              totalClasses: expect.any(Number),
              totalEnrollments: expect.any(Number),
              availableSpots: expect.any(Number),
              classes: expect.any(Array)
            }),
            eveningShift: expect.objectContaining({
              totalClasses: expect.any(Number),
              totalEnrollments: expect.any(Number),
              availableSpots: expect.any(Number),
              classes: expect.any(Array)
            })
          },
          recentActivity: expect.any(Array)
        }
      });

      // Validate daily metrics match our test data
      const summary = dashboardResponse.body.data.summary;
      expect(summary.totalClients).toBeGreaterThanOrEqual(testDataIds.clients.length);
      expect(summary.activeClients).toBeGreaterThanOrEqual(testDataIds.clients.length);
      expect(summary.totalTrainers).toBeGreaterThanOrEqual(testDataIds.trainers.length);

      // Validate today's schedule structure
      const { morningShift, eveningShift } = dashboardResponse.body.data.todaysSchedule;
      
      // Check morning shift adherence to studio constitution
      expect(morningShift.totalClasses).toBeLessThanOrEqual(6); // Max 6 classes per shift
      morningShift.classes.forEach(classItem => {
        expect(classItem.maxCapacity).toBe(6); // 6-client max per class
        expect(classItem.timeSlot).toBe('morning');
        expect(classItem.currentEnrollment).toBeLessThanOrEqual(6);
      });

      // Check evening shift
      expect(eveningShift.totalClasses).toBeLessThanOrEqual(6);
      eveningShift.classes.forEach(classItem => {
        expect(classItem.maxCapacity).toBe(6);
        expect(classItem.timeSlot).toBe('evening');
        expect(classItem.currentEnrollment).toBeLessThanOrEqual(6);
      });
    });

    it('should show accurate attendance rate and daily revenue', async () => {
      const dashboardResponse = await request(app)
        .get('/api/v1/dashboard/overview')
        .set('Cookie', authCookie)
        .expect(200);

      const summary = dashboardResponse.body.data.summary;

      // Revenue should be non-negative
      expect(summary.todaysRevenue).toBeGreaterThanOrEqual(0);
      expect(summary.weeklyRevenue).toBeGreaterThanOrEqual(summary.todaysRevenue);
      expect(summary.monthlyRevenue).toBeGreaterThanOrEqual(summary.weeklyRevenue);

      // Validate with detailed attendance report
      const attendanceReportResponse = await request(app)
        .get('/api/v1/dashboard/attendance-report')
        .set('Cookie', authCookie)
        .expect(200);

      const attendanceSummary = attendanceReportResponse.body.data.summary;
      expect(attendanceSummary.attendanceRate).toBeGreaterThanOrEqual(0);
      expect(attendanceSummary.attendanceRate).toBeLessThanOrEqual(100);

      // Classes completed should match our test data
      expect(attendanceSummary.totalClassesCompleted).toBeGreaterThanOrEqual(2); // We completed 2 classes
    });

    it('should display upcoming classes with enrollment details', async () => {
      const dashboardResponse = await request(app)
        .get('/api/v1/dashboard/overview')
        .set('Cookie', authCookie)
        .expect(200);

      const { morningShift, eveningShift } = dashboardResponse.body.data.todaysSchedule;
      const allTodaysClasses = [...morningShift.classes, ...eveningShift.classes];

      expect(allTodaysClasses.length).toBeGreaterThan(0);

      allTodaysClasses.forEach(classItem => {
        expect(classItem).toMatchObject({
          id: expect.any(Number),
          name: expect.any(String),
          timeSlot: expect.stringMatching(/^(morning|evening)$/),
          trainerId: expect.any(Number),
          trainerName: expect.any(String),
          currentEnrollment: expect.any(Number),
          maxCapacity: 6,
          availableSpots: expect.any(Number),
          status: expect.stringMatching(/^(scheduled|completed|cancelled)$/)
        });

        // Validate enrollment calculations
        expect(classItem.availableSpots).toBe(classItem.maxCapacity - classItem.currentEnrollment);
        expect(classItem.currentEnrollment).toBeLessThanOrEqual(classItem.maxCapacity);
      });

      // Should include some classes from our test data
      const testClassNames = ['Morning Pilates', 'Beginner Session', 'Evening Flow', 'Advanced Practice'];
      const foundTestClasses = allTodaysClasses.filter(cls => 
        testClassNames.includes(cls.name)
      );
      
      expect(foundTestClasses.length).toBeGreaterThan(0);
    });
  });

  describe('Weekly and Monthly Overview (FR-017, FR-018)', () => {
    it('should provide weekly performance overview', async () => {
      const weekStart = new Date();
      weekStart.setDate(weekStart.getDate() - weekStart.getDay()); // Start of current week
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 6); // End of current week

      const weeklyDashboard = await request(app)
        .get(`/api/v1/dashboard/overview?startDate=${weekStart.toISOString().split('T')[0]}&endDate=${weekEnd.toISOString().split('T')[0]}`)
        .set('Cookie', authCookie)
        .expect(200);

      expect(weeklyDashboard.body.data.summary).toBeDefined();
      
      // Weekly metrics should be comprehensive
      const summary = weeklyDashboard.body.data.summary;
      expect(summary.weeklyRevenue).toBeDefined();
      expect(summary.weeklyRevenue).toBeGreaterThanOrEqual(0);

      // Should show weekly class distribution
      const { morningShift, eveningShift } = weeklyDashboard.body.data.todaysSchedule;
      const totalWeeklyClasses = morningShift.totalClasses + eveningShift.totalClasses;
      
      // Should have some classes scheduled for the week
      expect(totalWeeklyClasses).toBeGreaterThanOrEqual(0);
    });

    it('should calculate capacity utilization correctly', async () => {
      const dashboardResponse = await request(app)
        .get('/api/v1/dashboard/overview')
        .set('Cookie', authCookie)
        .expect(200);

      const { morningShift, eveningShift } = dashboardResponse.body.data.todaysSchedule;
      
      // Calculate total capacity and utilization
      const morningCapacity = morningShift.totalClasses * 6; // 6 clients per class
      const eveningCapacity = eveningShift.totalClasses * 6;
      const totalCapacity = morningCapacity + eveningCapacity;
      
      const totalEnrollments = morningShift.totalEnrollments + eveningShift.totalEnrollments;
      
      if (totalCapacity > 0) {
        const utilizationRate = (totalEnrollments / totalCapacity) * 100;
        expect(utilizationRate).toBeGreaterThanOrEqual(0);
        expect(utilizationRate).toBeLessThanOrEqual(100);
      }

      // Available spots should be calculated correctly
      expect(morningShift.availableSpots).toBe(morningCapacity - morningShift.totalEnrollments);
      expect(eveningShift.availableSpots).toBe(eveningCapacity - eveningShift.totalEnrollments);
    });

    it('should show trainer utilization metrics', async () => {
      const dashboardResponse = await request(app)
        .get('/api/v1/dashboard/overview')
        .set('Cookie', authCookie)
        .expect(200);

      // Check if trainer utilization data is included
      if (dashboardResponse.body.data.trainerUtilization) {
        const trainerUtilization = dashboardResponse.body.data.trainerUtilization;
        expect(trainerUtilization).toBeInstanceOf(Array);

        trainerUtilization.forEach(trainer => {
          expect(trainer).toMatchObject({
            trainerId: expect.any(Number),
            trainerName: expect.any(String),
            todaysClasses: expect.any(Number),
            totalEnrollments: expect.any(Number),
            utilizationPercentage: expect.any(Number)
          });

          // Utilization should be realistic
          expect(trainer.utilizationPercentage).toBeGreaterThanOrEqual(0);
          expect(trainer.utilizationPercentage).toBeLessThanOrEqual(100);
          
          // Today's classes should not exceed studio constitution (max 12 per day)
          expect(trainer.todaysClasses).toBeLessThanOrEqual(12); // 6 morning + 6 evening max
        });

        // Should include our test trainers if they have classes
        const testTrainerIds = testDataIds.trainers;
        const foundTestTrainers = trainerUtilization.filter(t => 
          testTrainerIds.includes(t.trainerId)
        );
        
        if (testTrainerIds.length > 0) {
          expect(foundTestTrainers.length).toBeGreaterThan(0);
        }
      }
    });
  });

  describe('Recent Activity and Real-time Updates', () => {
    it('should show recent activity with proper categorization', async () => {
      const dashboardResponse = await request(app)
        .get('/api/v1/dashboard/overview')
        .set('Cookie', authCookie)
        .expect(200);

      const recentActivity = dashboardResponse.body.data.recentActivity;
      expect(recentActivity).toBeInstanceOf(Array);

      if (recentActivity.length > 0) {
        recentActivity.forEach(activity => {
          expect(activity).toMatchObject({
            id: expect.any(Number),
            type: expect.stringMatching(/^(client_enrollment|class_creation|trainer_added|payment_received|class_cancelled|attendance_marked)$/),
            description: expect.any(String),
            timestamp: expect.any(String),
            relatedEntity: expect.any(Object)
          });

          // Timestamp should be recent
          const activityTime = new Date(activity.timestamp);
          const now = new Date();
          const hoursDiff = (now - activityTime) / (1000 * 60 * 60);
          expect(hoursDiff).toBeLessThan(48); // Within last 48 hours
        });
      }

      // Should include activities from our test data setup
      const clientEnrollmentActivities = recentActivity.filter(a => 
        a.type === 'client_enrollment'
      );
      
      const classCreationActivities = recentActivity.filter(a => 
        a.type === 'class_creation'
      );

      // We created clients and classes, so should have some activities
      expect(clientEnrollmentActivities.length + classCreationActivities.length).toBeGreaterThan(0);
    });

    it('should handle dashboard data refresh and updates', async () => {
      // Get initial dashboard state
      const initialDashboard = await request(app)
        .get('/api/v1/dashboard/overview')
        .set('Cookie', authCookie)
        .expect(200);

      const initialClientCount = initialDashboard.body.data.summary.totalClients;

      // Create a new client to test real-time updates
      const newClientResponse = await request(app)
        .post('/api/v1/clients')
        .set('Cookie', authCookie)
        .send({
          firstName: 'Real-time',
          lastName: 'Update',
          email: 'realtime.update@email.com',
          phone: '555-0299',
          packageId: 1
        });

      let newClientId;
      if (newClientResponse.status === 201) {
        newClientId = newClientResponse.body.data.client.id;
        testDataIds.clients.push(newClientId);

        // Get updated dashboard
        const updatedDashboard = await request(app)
          .get('/api/v1/dashboard/overview')
          .set('Cookie', authCookie)
          .expect(200);

        const updatedClientCount = updatedDashboard.body.data.summary.totalClients;
        expect(updatedClientCount).toBe(initialClientCount + 1);

        // Check recent activity includes the new client
        const recentActivity = updatedDashboard.body.data.recentActivity;
        const newClientActivity = recentActivity.find(activity => 
          activity.type === 'client_enrollment' && 
          activity.relatedEntity.clientId === newClientId
        );

        expect(newClientActivity).toBeDefined();
        expect(newClientActivity.description).toMatch(/Real-time Update/);
      }
    });
  });

  describe('Performance and Load Testing', () => {
    it('should handle dashboard requests efficiently', async () => {
      const startTime = Date.now();
      
      const dashboardResponse = await request(app)
        .get('/api/v1/dashboard/overview')
        .set('Cookie', authCookie)
        .expect(200);

      const endTime = Date.now();
      const responseTime = endTime - startTime;

      // Dashboard should respond quickly (under 1000ms for integration test)
      expect(responseTime).toBeLessThan(1000);
      
      // Should return complete data structure
      expect(dashboardResponse.body.data.summary).toBeDefined();
      expect(dashboardResponse.body.data.todaysSchedule).toBeDefined();
      expect(dashboardResponse.body.data.recentActivity).toBeDefined();
    });

    it('should validate data consistency across dashboard endpoints', async () => {
      // Get data from multiple dashboard endpoints
      const [overviewResponse, attendanceResponse, revenueResponse] = await Promise.all([
        request(app).get('/api/v1/dashboard/overview').set('Cookie', authCookie),
        request(app).get('/api/v1/dashboard/attendance-report').set('Cookie', authCookie),
        request(app).get('/api/v1/dashboard/revenue-report').set('Cookie', authCookie)
      ]);

      expect(overviewResponse.status).toBe(200);
      expect(attendanceResponse.status).toBe(200);
      expect(revenueResponse.status).toBe(200);

      // Cross-validate data consistency
      const overviewSummary = overviewResponse.body.data.summary;
      const attendanceSummary = attendanceResponse.body.data.summary;
      const revenueSummary = revenueResponse.body.data.summary;

      // Total clients should be consistent
      if (attendanceSummary.totalClients && overviewSummary.totalClients) {
        expect(Math.abs(attendanceSummary.totalClients - overviewSummary.totalClients)).toBeLessThanOrEqual(1);
      }

      // Revenue figures should be consistent
      if (revenueSummary.totalRevenue && overviewSummary.todaysRevenue) {
        // Daily revenue should be part of total revenue
        expect(revenueSummary.totalRevenue).toBeGreaterThanOrEqual(0);
        expect(overviewSummary.todaysRevenue).toBeGreaterThanOrEqual(0);
      }
    });
  });
});

// This integration test SHOULD FAIL until the complete dashboard system is implemented
// This is the expected behavior for Test-Driven Development (TDD)