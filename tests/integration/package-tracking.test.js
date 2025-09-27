const request = require('supertest');
const db = require('../../src/database/connection');

// Mock app - will fail until server is implemented
const mockApp = {
  listen: () => { throw new Error('Server not implemented yet'); },
};

describe('Integration Test: Package Usage and Expiration Tracking', () => {
  let app;
  let authCookie;
  let testTrainerId;
  let testClientIds = [];
  let testClassIds = [];
  let testPackageIds = [];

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

      // Create test trainer
      const trainerResponse = await request(app)
        .post('/api/v1/trainers')
        .set('Cookie', authCookie)
        .send({
          firstName: 'Package',
          lastName: 'Tracker',
          email: 'package.tracker@studio.com',
          phone: '555-0400',
          specializations: ['beginner'],
          hireDate: '2025-01-01'
        });
      
      if (trainerResponse.status === 201) {
        testTrainerId = trainerResponse.body.data.trainer.id;
      } else {
        testTrainerId = 1; // Fallback to default trainer
      }

      // Create test clients for package scenarios
      const clientProfiles = [
        { name: 'Active', email: 'active.package@email.com', phone: '555-0401' },
        { name: 'Expiring', email: 'expiring.package@email.com', phone: '555-0402' },
        { name: 'Exhausted', email: 'exhausted.package@email.com', phone: '555-0403' },
        { name: 'Multiple', email: 'multiple.packages@email.com', phone: '555-0404' },
        { name: 'Renewal', email: 'renewal.package@email.com', phone: '555-0405' }
      ];

      for (const profile of clientProfiles) {
        const clientResponse = await request(app)
          .post('/api/v1/clients')
          .set('Cookie', authCookie)
          .send({
            firstName: profile.name,
            lastName: 'PackageTest',
            email: profile.email,
            phone: profile.phone,
            packageId: 1 // Start with basic package
          });
        
        if (clientResponse.status === 201) {
          testClientIds.push(clientResponse.body.data.client.id);
        }
      }

    } catch (error) {
      app = mockApp;
    }
  });

  afterAll(async () => {
    // Cleanup test data
    if (db) {
      try {
        // Clean up enrollments first
        for (const classId of testClassIds) {
          await db.prepare('DELETE FROM enrollments WHERE class_id = ?').run(classId);
          await db.prepare('DELETE FROM attendance WHERE class_id = ?').run(classId);
          await db.prepare('DELETE FROM classes WHERE id = ?').run(classId);
        }
        
        // Clean up package assignments and clients
        for (const clientId of testClientIds) {
          await db.prepare('DELETE FROM package_assignments WHERE client_id = ?').run(clientId);
          await db.prepare('DELETE FROM clients WHERE id = ?').run(clientId);
        }
        
        // Clean up test trainer
        if (testTrainerId > 1) {
          await db.prepare('DELETE FROM trainers WHERE id = ?').run(testTrainerId);
        }
        
        // Clean up any created packages
        for (const packageId of testPackageIds) {
          await db.prepare('DELETE FROM packages WHERE id = ?').run(packageId);
        }
      } catch (error) {
        console.log('Cleanup error:', error.message);
      }
    }
    
    if (db && typeof db.close === 'function') {
      db.close();
    }
  });

  describe('Package Assignment and Initialization', () => {
    it('should create package assignment with correct initial values', async () => {
      const clientId = testClientIds[0]; // Active package client
      
      // Verify package was assigned during client creation
      const profileResponse = await request(app)
        .get(`/api/v1/clients/${clientId}`)
        .set('Cookie', authCookie)
        .expect(200);

      expect(profileResponse.body.data.packages).toHaveLength(1);
      
      const packageAssignment = profileResponse.body.data.packages[0];
      expect(packageAssignment).toMatchObject({
        id: expect.any(Number),
        packageId: 1,
        clientId: clientId,
        purchaseDate: expect.any(String),
        expirationDate: expect.any(String),
        sessionsTotal: expect.any(Number),
        sessionsUsed: 0,
        sessionsRemaining: expect.any(Number),
        status: 'active'
      });

      expect(packageAssignment.sessionsRemaining).toBe(packageAssignment.sessionsTotal);
      expect(new Date(packageAssignment.expirationDate)).toBeInstanceOf(Date);
      expect(new Date(packageAssignment.expirationDate) > new Date()).toBe(true);
    });

    it('should assign custom package with different session counts', async () => {
      // Create custom package type
      const customPackageResponse = await request(app)
        .post('/api/v1/packages')
        .set('Cookie', authCookie)
        .send({
          name: 'Premium 20-Session Package',
          sessions: 20,
          price: 400.00,
          validityDays: 90,
          description: 'Premium package for dedicated practitioners'
        });

      if (customPackageResponse.status === 201) {
        const customPackageId = customPackageResponse.body.data.package.id;
        testPackageIds.push(customPackageId);

        const clientId = testClientIds[3]; // Multiple packages client
        
        // Assign custom package to client
        const assignmentResponse = await request(app)
          .post(`/api/v1/clients/${clientId}/packages`)
          .set('Cookie', authCookie)
          .send({ packageId: customPackageId })
          .expect(201);

        expect(assignmentResponse.body.data.packageAssignment).toMatchObject({
          packageId: customPackageId,
          clientId: clientId,
          sessionsTotal: 20,
          sessionsUsed: 0,
          sessionsRemaining: 20,
          status: 'active'
        });

        // Verify client now has multiple packages
        const updatedProfileResponse = await request(app)
          .get(`/api/v1/clients/${clientId}`)
          .set('Cookie', authCookie)
          .expect(200);

        expect(updatedProfileResponse.body.data.packages.length).toBeGreaterThan(1);
        
        const customPackage = updatedProfileResponse.body.data.packages.find(
          pkg => pkg.packageId === customPackageId
        );
        expect(customPackage.sessionsTotal).toBe(20);
      }
    });
  });

  describe('Session Usage Tracking', () => {
    it('should decrement sessions on class attendance', async () => {
      const clientId = testClientIds[0]; // Active package client
      
      // Get initial package state
      const initialProfileResponse = await request(app)
        .get(`/api/v1/clients/${clientId}`)
        .set('Cookie', authCookie)
        .expect(200);

      const initialPackage = initialProfileResponse.body.data.packages[0];
      const initialRemaining = initialPackage.sessionsRemaining;

      // Create a class for enrollment
      const classResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send({
          name: 'Session Usage Test Class',
          date: '2025-11-30',
          timeSlot: 'morning',
          trainerId: testTrainerId
        })
        .expect(201);

      const classId = classResponse.body.data.class.id;
      testClassIds.push(classId);

      // Enroll client in class
      await request(app)
        .post(`/api/v1/classes/${classId}/enroll`)
        .set('Cookie', authCookie)
        .send({ clientId: clientId })
        .expect(201);

      // Mark attendance (this should decrement sessions)
      const attendanceResponse = await request(app)
        .post(`/api/v1/classes/${classId}/attendance`)
        .set('Cookie', authCookie)
        .send({
          attendanceList: [
            { clientId: clientId, status: 'present' }
          ]
        })
        .expect(200);

      expect(attendanceResponse.body.data.attendanceRecords).toHaveLength(1);
      expect(attendanceResponse.body.data.attendanceRecords[0].status).toBe('present');

      // Verify session was decremented
      const updatedProfileResponse = await request(app)
        .get(`/api/v1/clients/${clientId}`)
        .set('Cookie', authCookie)
        .expect(200);

      const updatedPackage = updatedProfileResponse.body.data.packages[0];
      expect(updatedPackage.sessionsUsed).toBe(initialPackage.sessionsUsed + 1);
      expect(updatedPackage.sessionsRemaining).toBe(initialRemaining - 1);
    });

    it('should not decrement sessions for absent clients', async () => {
      const clientId = testClientIds[1]; // Expiring package client
      
      // Get initial package state
      const initialProfileResponse = await request(app)
        .get(`/api/v1/clients/${clientId}`)
        .set('Cookie', authCookie)
        .expect(200);

      const initialPackage = initialProfileResponse.body.data.packages[0];

      // Create and enroll in class
      const classResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send({
          name: 'Absence Test Class',
          date: '2025-12-01',
          timeSlot: 'evening',
          trainerId: testTrainerId
        })
        .expect(201);

      const classId = classResponse.body.data.class.id;
      testClassIds.push(classId);

      await request(app)
        .post(`/api/v1/classes/${classId}/enroll`)
        .set('Cookie', authCookie)
        .send({ clientId: clientId })
        .expect(201);

      // Mark as absent
      await request(app)
        .post(`/api/v1/classes/${classId}/attendance`)
        .set('Cookie', authCookie)
        .send({
          attendanceList: [
            { clientId: clientId, status: 'absent' }
          ]
        })
        .expect(200);

      // Verify sessions were NOT decremented
      const updatedProfileResponse = await request(app)
        .get(`/api/v1/clients/${clientId}`)
        .set('Cookie', authCookie)
        .expect(200);

      const updatedPackage = updatedProfileResponse.body.data.packages[0];
      expect(updatedPackage.sessionsUsed).toBe(initialPackage.sessionsUsed);
      expect(updatedPackage.sessionsRemaining).toBe(initialPackage.sessionsRemaining);
    });

    it('should track session usage across multiple classes', async () => {
      const clientId = testClientIds[0]; // Active package client
      
      // Get current package state
      const profileResponse = await request(app)
        .get(`/api/v1/clients/${clientId}`)
        .set('Cookie', authCookie)
        .expect(200);

      const currentPackage = profileResponse.body.data.packages[0];
      const initialUsed = currentPackage.sessionsUsed;

      // Create multiple classes and attend them
      const numberOfClasses = 3;
      for (let i = 1; i <= numberOfClasses; i++) {
        const classResponse = await request(app)
          .post('/api/v1/classes')
          .set('Cookie', authCookie)
          .send({
            name: `Multiple Usage Test ${i}`,
            date: `2025-12-0${i + 1}`,
            timeSlot: i % 2 === 0 ? 'evening' : 'morning',
            trainerId: testTrainerId
          })
          .expect(201);

        const classId = classResponse.body.data.class.id;
        testClassIds.push(classId);

        // Enroll and attend
        await request(app)
          .post(`/api/v1/classes/${classId}/enroll`)
          .set('Cookie', authCookie)
          .send({ clientId: clientId })
          .expect(201);

        await request(app)
          .post(`/api/v1/classes/${classId}/attendance`)
          .set('Cookie', authCookie)
          .send({
            attendanceList: [
              { clientId: clientId, status: 'present' }
            ]
          })
          .expect(200);
      }

      // Verify cumulative session usage
      const finalProfileResponse = await request(app)
        .get(`/api/v1/clients/${clientId}`)
        .set('Cookie', authCookie)
        .expect(200);

      const finalPackage = finalProfileResponse.body.data.packages[0];
      expect(finalPackage.sessionsUsed).toBe(initialUsed + numberOfClasses);
      expect(finalPackage.sessionsRemaining).toBe(currentPackage.sessionsRemaining - numberOfClasses);
    });
  });

  describe('Package Expiration Management', () => {
    it('should detect near-expiration packages', async () => {
      const clientId = testClientIds[1]; // Expiring package client
      
      // Simulate near-expiration by updating package expiration date
      if (db) {
        try {
          const nearExpirationDate = new Date();
          nearExpirationDate.setDate(nearExpirationDate.getDate() + 7); // 1 week from now
          
          await db.prepare('UPDATE package_assignments SET expiration_date = ? WHERE client_id = ?')
            .run(nearExpirationDate.toISOString().split('T')[0], clientId);
        } catch (error) {
          console.log('Expiration simulation failed:', error.message);
        }
      }

      // Check for near-expiration packages
      const nearExpirationResponse = await request(app)
        .get('/api/v1/packages/near-expiration?days=14')
        .set('Cookie', authCookie)
        .expect(200);

      expect(nearExpirationResponse.body.data.nearExpirationPackages).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            clientId: clientId,
            daysRemaining: expect.any(Number),
            sessionsRemaining: expect.any(Number)
          })
        ])
      );

      const clientNearExpiration = nearExpirationResponse.body.data.nearExpirationPackages.find(
        pkg => pkg.clientId === clientId
      );
      
      if (clientNearExpiration) {
        expect(clientNearExpiration.daysRemaining).toBeLessThanOrEqual(14);
        expect(clientNearExpiration.daysRemaining).toBeGreaterThan(0);
      }
    });

    it('should handle expired packages correctly', async () => {
      const clientId = testClientIds[2]; // Exhausted package client
      
      // Simulate expired package
      if (db) {
        try {
          const expiredDate = new Date();
          expiredDate.setDate(expiredDate.getDate() - 10); // 10 days ago
          
          await db.prepare('UPDATE package_assignments SET expiration_date = ?, status = ? WHERE client_id = ?')
            .run(expiredDate.toISOString().split('T')[0], 'expired', clientId);
        } catch (error) {
          console.log('Expired package simulation failed:', error.message);
        }
      }

      // Verify expired package status
      const profileResponse = await request(app)
        .get(`/api/v1/clients/${clientId}`)
        .set('Cookie', authCookie)
        .expect(200);

      const expiredPackage = profileResponse.body.data.packages[0];
      expect(expiredPackage.status).toBe('expired');
      
      // Try to enroll with expired package (should fail)
      const classResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send({
          name: 'Expired Package Test',
          date: '2025-12-05',
          timeSlot: 'morning',
          trainerId: testTrainerId
        })
        .expect(201);

      const classId = classResponse.body.data.class.id;
      testClassIds.push(classId);

      const enrollmentResponse = await request(app)
        .post(`/api/v1/classes/${classId}/enroll`)
        .set('Cookie', authCookie)
        .send({ clientId: clientId })
        .expect(400);

      expect(enrollmentResponse.body).toMatchObject({
        success: false,
        error: {
          code: 'BUSINESS_RULE_VIOLATION',
          message: expect.stringMatching(/expired.*package/i)
        }
      });
    });

    it('should identify packages requiring renewal', async () => {
      const clientId = testClientIds[4]; // Renewal package client
      
      // Simulate package with few sessions and near expiration
      if (db) {
        try {
          const renewalDate = new Date();
          renewalDate.setDate(renewalDate.getDate() + 5); // 5 days from now
          
          // Get package assignment to update
          const profileResponse = await request(app)
            .get(`/api/v1/clients/${clientId}`)
            .set('Cookie', authCookie)
            .expect(200);

          const packageAssignment = profileResponse.body.data.packages[0];
          const newSessionsUsed = Math.max(0, packageAssignment.sessionsTotal - 2); // Leave only 2 sessions

          await db.prepare('UPDATE package_assignments SET expiration_date = ?, sessions_used = ?, sessions_remaining = ? WHERE id = ?')
            .run(
              renewalDate.toISOString().split('T')[0], 
              newSessionsUsed, 
              2, 
              packageAssignment.id
            );
        } catch (error) {
          console.log('Renewal simulation failed:', error.message);
        }
      }

      // Check packages needing renewal
      const renewalResponse = await request(app)
        .get('/api/v1/packages/renewal-needed?daysThreshold=7&sessionsThreshold=3')
        .set('Cookie', authCookie)
        .expect(200);

      expect(renewalResponse.body.data.renewalNeeded).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            clientId: clientId,
            renewalReason: expect.stringMatching(/expiration|sessions/i),
            daysRemaining: expect.any(Number),
            sessionsRemaining: expect.any(Number)
          })
        ])
      );
    });
  });

  describe('Package Lifecycle Management', () => {
    it('should handle package exhaustion gracefully', async () => {
      const clientId = testClientIds[2]; // Exhausted package client
      
      // First, reset package to have only 1 session remaining
      if (db) {
        try {
          const profileResponse = await request(app)
            .get(`/api/v1/clients/${clientId}`)
            .set('Cookie', authCookie)
            .expect(200);

          const packageAssignment = profileResponse.body.data.packages[0];
          
          await db.prepare('UPDATE package_assignments SET sessions_used = ?, sessions_remaining = 1, status = ? WHERE id = ?')
            .run(packageAssignment.sessionsTotal - 1, 'active', packageAssignment.id);
        } catch (error) {
          console.log('Package reset failed:', error.message);
        }
      }

      // Create class and enroll client
      const classResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send({
          name: 'Final Session Test',
          date: '2025-12-06',
          timeSlot: 'morning',
          trainerId: testTrainerId
        })
        .expect(201);

      const classId = classResponse.body.data.class.id;
      testClassIds.push(classId);

      await request(app)
        .post(`/api/v1/classes/${classId}/enroll`)
        .set('Cookie', authCookie)
        .send({ clientId: clientId })
        .expect(201);

      // Attend class (should use final session)
      const attendanceResponse = await request(app)
        .post(`/api/v1/classes/${classId}/attendance`)
        .set('Cookie', authCookie)
        .send({
          attendanceList: [
            { clientId: clientId, status: 'present' }
          ]
        })
        .expect(200);

      expect(attendanceResponse.body.data.attendanceRecords[0].packageStatus).toBe('exhausted');

      // Verify package is now exhausted
      const exhaustedProfileResponse = await request(app)
        .get(`/api/v1/clients/${clientId}`)
        .set('Cookie', authCookie)
        .expect(200);

      const exhaustedPackage = exhaustedProfileResponse.body.data.packages[0];
      expect(exhaustedPackage.sessionsRemaining).toBe(0);
      expect(exhaustedPackage.status).toBe('exhausted');

      // Try to enroll in another class (should fail)
      const nextClassResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send({
          name: 'Post-Exhaustion Test',
          date: '2025-12-07',
          timeSlot: 'evening',
          trainerId: testTrainerId
        })
        .expect(201);

      const nextClassId = nextClassResponse.body.data.class.id;
      testClassIds.push(nextClassId);

      const failedEnrollmentResponse = await request(app)
        .post(`/api/v1/classes/${nextClassId}/enroll`)
        .set('Cookie', authCookie)
        .send({ clientId: clientId })
        .expect(400);

      expect(failedEnrollmentResponse.body.error.code).toBe('BUSINESS_RULE_VIOLATION');
      expect(failedEnrollmentResponse.body.error.message).toMatch(/exhausted.*insufficient.*sessions/i);
    });

    it('should enable package renewal for clients', async () => {
      const clientId = testClientIds[4]; // Renewal package client
      
      // Renew package with new package type
      const renewalResponse = await request(app)
        .post(`/api/v1/clients/${clientId}/packages`)
        .set('Cookie', authCookie)
        .send({
          packageId: 1, // Use basic package for renewal
          renewalNotes: 'Client package renewal - extended validity'
        })
        .expect(201);

      expect(renewalResponse.body.data.packageAssignment).toMatchObject({
        clientId: clientId,
        packageId: 1,
        sessionsUsed: 0,
        sessionsRemaining: expect.any(Number),
        status: 'active',
        purchaseDate: expect.any(String)
      });

      // Verify client now has multiple active packages
      const renewedProfileResponse = await request(app)
        .get(`/api/v1/clients/${clientId}`)
        .set('Cookie', authCookie)
        .expect(200);

      const activePackages = renewedProfileResponse.body.data.packages.filter(
        pkg => pkg.status === 'active'
      );
      
      expect(activePackages.length).toBeGreaterThanOrEqual(1);
      
      // Latest package should be fresh
      const newestPackage = activePackages.sort((a, b) => 
        new Date(b.purchaseDate) - new Date(a.purchaseDate)
      )[0];
      
      expect(newestPackage.sessionsUsed).toBe(0);
    });

    it('should track package usage analytics', async () => {
      const analyticsResponse = await request(app)
        .get('/api/v1/analytics/packages?startDate=2025-11-01&endDate=2025-12-31')
        .set('Cookie', authCookie)
        .expect(200);

      expect(analyticsResponse.body.data).toMatchObject({
        packageAnalytics: {
          totalPackagesSold: expect.any(Number),
          activePackages: expect.any(Number),
          expiredPackages: expect.any(Number),
          exhaustedPackages: expect.any(Number),
          totalRevenue: expect.any(Number),
          averageSessionsUsed: expect.any(Number),
          utilizationRate: expect.any(Number)
        },
        packageBreakdown: expect.arrayContaining([
          expect.objectContaining({
            packageType: expect.any(String),
            count: expect.any(Number),
            revenue: expect.any(Number),
            averageUtilization: expect.any(Number)
          })
        ]),
        expirationForecast: expect.arrayContaining([
          expect.objectContaining({
            month: expect.any(String),
            expiringPackages: expect.any(Number),
            potentialRevenueLoss: expect.any(Number)
          })
        ])
      });

      // Verify analytics accuracy
      expect(analyticsResponse.body.data.packageAnalytics.utilizationRate)
        .toBeGreaterThanOrEqual(0);
      expect(analyticsResponse.body.data.packageAnalytics.utilizationRate)
        .toBeLessThanOrEqual(100);
    });
  });

  describe('Multi-Package Management', () => {
    it('should handle clients with multiple packages', async () => {
      const clientId = testClientIds[3]; // Multiple packages client
      
      // Verify client has multiple packages (from earlier test)
      const profileResponse = await request(app)
        .get(`/api/v1/clients/${clientId}`)
        .set('Cookie', authCookie)
        .expect(200);

      expect(profileResponse.body.data.packages.length).toBeGreaterThan(1);

      // Create class for testing package priority
      const classResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send({
          name: 'Multi-Package Priority Test',
          date: '2025-12-08',
          timeSlot: 'morning',
          trainerId: testTrainerId
        })
        .expect(201);

      const classId = classResponse.body.data.class.id;
      testClassIds.push(classId);

      // Enroll client (system should use appropriate package)
      const enrollmentResponse = await request(app)
        .post(`/api/v1/classes/${classId}/enroll`)
        .set('Cookie', authCookie)
        .send({ 
          clientId: clientId,
          preferredPackageId: profileResponse.body.data.packages[0].id
        })
        .expect(201);

      expect(enrollmentResponse.body.data.enrollment).toMatchObject({
        clientId: clientId,
        classId: classId,
        packageAssignmentId: profileResponse.body.data.packages[0].id
      });

      // Mark attendance and verify correct package is decremented
      await request(app)
        .post(`/api/v1/classes/${classId}/attendance`)
        .set('Cookie', authCookie)
        .send({
          attendanceList: [
            { clientId: clientId, status: 'present' }
          ]
        })
        .expect(200);

      // Verify package usage
      const updatedProfileResponse = await request(app)
        .get(`/api/v1/clients/${clientId}`)
        .set('Cookie', authCookie)
        .expect(200);

      const usedPackage = updatedProfileResponse.body.data.packages.find(
        pkg => pkg.id === profileResponse.body.data.packages[0].id
      );
      
      expect(usedPackage.sessionsUsed).toBeGreaterThan(
        profileResponse.body.data.packages[0].sessionsUsed
      );
    });

    it('should prioritize packages based on expiration date', async () => {
      // This test verifies the system uses packages in order of expiration
      // (closest expiration first to minimize waste)
      
      const clientId = testClientIds[3]; // Multiple packages client
      
      const profileResponse = await request(app)
        .get(`/api/v1/clients/${clientId}`)
        .set('Cookie', authCookie)
        .expect(200);

      // Should show package priority in the response
      expect(profileResponse.body.data.packages).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            priority: expect.any(Number),
            expirationDate: expect.any(String),
            recommendedForUse: expect.any(Boolean)
          })
        ])
      );

      // Packages should be sorted by priority (earliest expiration first)
      const sortedPackages = profileResponse.body.data.packages
        .filter(pkg => pkg.status === 'active')
        .sort((a, b) => a.priority - b.priority);

      for (let i = 0; i < sortedPackages.length - 1; i++) {
        expect(new Date(sortedPackages[i].expirationDate))
          .toBeLessThanOrEqual(new Date(sortedPackages[i + 1].expirationDate));
      }
    });
  });

  describe('Package Integration with Dashboard', () => {
    it('should display package metrics in dashboard', async () => {
      const dashboardResponse = await request(app)
        .get('/api/v1/dashboard/overview')
        .set('Cookie', authCookie)
        .expect(200);

      expect(dashboardResponse.body.data).toMatchObject({
        packageMetrics: {
          totalActivePackages: expect.any(Number),
          packagesNearExpiration: expect.any(Number),
          packagesExhausted: expect.any(Number),
          averageUtilization: expect.any(Number),
          renewalOpportunities: expect.any(Number)
        }
      });

      // Package alerts should be included
      if (dashboardResponse.body.data.alerts) {
        const packageAlerts = dashboardResponse.body.data.alerts.filter(
          alert => alert.type === 'package'
        );
        
        packageAlerts.forEach(alert => {
          expect(alert).toMatchObject({
            type: 'package',
            severity: expect.stringMatching(/low|medium|high/),
            message: expect.any(String),
            clientId: expect.any(Number),
            action: expect.any(String)
          });
        });
      }
    });

    it('should provide package recommendations', async () => {
      const recommendationsResponse = await request(app)
        .get('/api/v1/packages/recommendations')
        .set('Cookie', authCookie)
        .expect(200);

      expect(recommendationsResponse.body.data).toMatchObject({
        renewalRecommendations: expect.arrayContaining([
          expect.objectContaining({
            clientId: expect.any(Number),
            clientName: expect.any(String),
            currentPackage: expect.any(Object),
            recommendedAction: expect.stringMatching(/renew|upgrade|contact/i),
            priority: expect.stringMatching(/low|medium|high/),
            reasoning: expect.any(String)
          })
        ]),
        upsellOpportunities: expect.arrayContaining([
          expect.objectContaining({
            clientId: expect.any(Number),
            currentUsagePattern: expect.any(String),
            suggestedPackage: expect.any(Object),
            potentialSavings: expect.any(Number)
          })
        ])
      });
    });
  });
});

// This integration test SHOULD FAIL until the complete package tracking system is implemented
// This is the expected behavior for Test-Driven Development (TDD)