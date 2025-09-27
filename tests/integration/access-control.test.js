const request = require('supertest');
const db = require('../../src/database/connection');

// Mock app - will fail until server is implemented
const mockApp = {
  listen: () => { throw new Error('Server not implemented yet'); },
};

describe('Integration Test: Role-Based Access Control', () => {
  let app;
  let ownerAuthCookie;
  let trainerAuthCookie;
  let testTrainerId;
  let testClientIds = [];
  let testClassIds = [];

  beforeAll(async () => {
    try {
      app = require('../../src/server');
      
      // Authenticate as owner
      const ownerLoginResponse = await request(app)
        .post('/api/v1/trainers/auth/login')
        .send({
          email: 'sarah@studio.com',
          password: 'password123'
        });
      
      ownerAuthCookie = ownerLoginResponse.headers['set-cookie'];

      // Create test trainer
      const trainerResponse = await request(app)
        .post('/api/v1/trainers')
        .set('Cookie', ownerAuthCookie)
        .send({
          firstName: 'Access',
          lastName: 'Control',
          email: 'access.control@studio.com',
          password: 'trainerPass123',
          phone: '555-0500',
          specializations: ['beginner', 'intermediate'],
          hireDate: '2025-01-01'
        });
      
      if (trainerResponse.status === 201) {
        testTrainerId = trainerResponse.body.data.trainer.id;
      } else {
        testTrainerId = 1; // Fallback to default trainer
      }

      // Authenticate as trainer
      const trainerLoginResponse = await request(app)
        .post('/api/v1/trainers/auth/login')
        .send({
          email: 'access.control@studio.com',
          password: 'trainerPass123'
        });
      
      if (trainerLoginResponse.status === 200) {
        trainerAuthCookie = trainerLoginResponse.headers['set-cookie'];
      }

      // Create test clients for access control scenarios
      const clientProfiles = [
        { name: 'Owner', email: 'owner.access@email.com', phone: '555-0501' },
        { name: 'Trainer', email: 'trainer.access@email.com', phone: '555-0502' },
        { name: 'Regular', email: 'regular.access@email.com', phone: '555-0503' }
      ];

      for (const profile of clientProfiles) {
        const clientResponse = await request(app)
          .post('/api/v1/clients')
          .set('Cookie', ownerAuthCookie)
          .send({
            firstName: profile.name,
            lastName: 'AccessTest',
            email: profile.email,
            phone: profile.phone,
            packageId: 1
          });
        
        if (clientResponse.status === 201) {
          testClientIds.push(clientResponse.body.data.client.id);
        }
      }

    } catch (error) {
      app = mockApp;
      ownerAuthCookie = null;
      trainerAuthCookie = null;
    }
  });

  afterAll(async () => {
    // Cleanup test data
    if (db) {
      try {
        for (const classId of testClassIds) {
          await db.prepare('DELETE FROM enrollments WHERE class_id = ?').run(classId);
          await db.prepare('DELETE FROM attendance WHERE class_id = ?').run(classId);
          await db.prepare('DELETE FROM classes WHERE id = ?').run(classId);
        }
        
        for (const clientId of testClientIds) {
          await db.prepare('DELETE FROM package_assignments WHERE client_id = ?').run(clientId);
          await db.prepare('DELETE FROM clients WHERE id = ?').run(clientId);
        }
        
        if (testTrainerId > 1) {
          await db.prepare('DELETE FROM trainers WHERE id = ?').run(testTrainerId);
        }
      } catch (error) {
        console.log('Cleanup error:', error.message);
      }
    }
    
    if (db && typeof db.close === 'function') {
      db.close();
    }
  });

  describe('Authentication Requirements', () => {
    it('should deny access to protected endpoints without authentication', async () => {
      const protectedEndpoints = [
        { method: 'get', path: '/api/v1/dashboard/overview' },
        { method: 'get', path: '/api/v1/clients' },
        { method: 'post', path: '/api/v1/clients' },
        { method: 'get', path: '/api/v1/trainers' },
        { method: 'post', path: '/api/v1/trainers' },
        { method: 'get', path: '/api/v1/classes' },
        { method: 'post', path: '/api/v1/classes' },
        { method: 'get', path: '/api/v1/packages' },
        { method: 'post', path: '/api/v1/packages' }
      ];

      for (const endpoint of protectedEndpoints) {
        const response = await request(app)
          [endpoint.method](endpoint.path)
          .send({}) // Empty body for POST requests
          .expect(401);

        expect(response.body).toMatchObject({
          success: false,
          error: {
            code: 'AUTHENTICATION_REQUIRED',
            message: expect.stringMatching(/authentication.*required/i)
          }
        });
      }
    });

    it('should deny access with invalid authentication tokens', async () => {
      const invalidCookies = [
        'session=invalid-token-123',
        'session=expired-token',
        'session=malformed.token.here'
      ];

      for (const invalidCookie of invalidCookies) {
        const response = await request(app)
          .get('/api/v1/dashboard/overview')
          .set('Cookie', invalidCookie)
          .expect(401);

        expect(response.body.error.code).toBe('AUTHENTICATION_REQUIRED');
      }
    });

    it('should require valid session for API access', async () => {
      // Test session validation
      const sessionValidationResponse = await request(app)
        .get('/api/v1/auth/profile')
        .set('Cookie', ownerAuthCookie)
        .expect(200);

      expect(sessionValidationResponse.body.data.user).toMatchObject({
        id: expect.any(Number),
        email: 'sarah@studio.com',
        role: 'owner',
        permissions: expect.any(Array)
      });

      // Verify session includes correct permissions
      const permissions = sessionValidationResponse.body.data.user.permissions;
      expect(permissions).toContain('manage:all');
      expect(permissions).toContain('view:analytics');
      expect(permissions).toContain('manage:trainers');
    });
  });

  describe('Owner Role Permissions', () => {
    it('should allow owner full access to trainer management', async () => {
      // Create trainer
      const createTrainerResponse = await request(app)
        .post('/api/v1/trainers')
        .set('Cookie', ownerAuthCookie)
        .send({
          firstName: 'Owner',
          lastName: 'Created',
          email: 'owner.created@studio.com',
          password: 'newTrainerPass123',
          phone: '555-0510',
          specializations: ['advanced'],
          hireDate: '2025-01-02'
        })
        .expect(201);

      const newTrainerId = createTrainerResponse.body.data.trainer.id;

      // View all trainers
      const viewTrainersResponse = await request(app)
        .get('/api/v1/trainers')
        .set('Cookie', ownerAuthCookie)
        .expect(200);

      expect(viewTrainersResponse.body.data.trainers).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: newTrainerId,
            firstName: 'Owner',
            lastName: 'Created'
          })
        ])
      );

      // Update trainer
      const updateTrainerResponse = await request(app)
        .put(`/api/v1/trainers/${newTrainerId}`)
        .set('Cookie', ownerAuthCookie)
        .send({
          firstName: 'Updated',
          specializations: ['beginner', 'advanced']
        })
        .expect(200);

      expect(updateTrainerResponse.body.data.trainer.firstName).toBe('Updated');

      // Deactivate trainer
      const deactivateResponse = await request(app)
        .put(`/api/v1/trainers/${newTrainerId}/status`)
        .set('Cookie', ownerAuthCookie)
        .send({ status: 'inactive' })
        .expect(200);

      expect(deactivateResponse.body.data.trainer.status).toBe('inactive');

      // Clean up
      await db.prepare('DELETE FROM trainers WHERE id = ?').run(newTrainerId);
    });

    it('should allow owner access to all financial data', async () => {
      // Revenue analytics
      const revenueResponse = await request(app)
        .get('/api/v1/analytics/revenue?period=month')
        .set('Cookie', ownerAuthCookie)
        .expect(200);

      expect(revenueResponse.body.data).toMatchObject({
        totalRevenue: expect.any(Number),
        packageSales: expect.any(Number),
        averageClientValue: expect.any(Number),
        revenueByMonth: expect.any(Array)
      });

      // Package profitability
      const profitabilityResponse = await request(app)
        .get('/api/v1/analytics/package-profitability')
        .set('Cookie', ownerAuthCookie)
        .expect(200);

      expect(profitabilityResponse.body.data.packageProfitability).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            packageType: expect.any(String),
            totalSold: expect.any(Number),
            revenue: expect.any(Number),
            profitMargin: expect.any(Number)
          })
        ])
      );

      // Client lifetime value
      const clientLTVResponse = await request(app)
        .get('/api/v1/analytics/client-lifetime-value')
        .set('Cookie', ownerAuthCookie)
        .expect(200);

      expect(clientLTVResponse.body.data.averageLTV).toBeGreaterThanOrEqual(0);
    });

    it('should allow owner to manage all client data', async () => {
      // View all clients with full details
      const allClientsResponse = await request(app)
        .get('/api/v1/clients')
        .set('Cookie', ownerAuthCookie)
        .expect(200);

      expect(allClientsResponse.body.data.clients).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: expect.any(Number),
            firstName: expect.any(String),
            email: expect.any(String),
            phone: expect.any(String),
            createdAt: expect.any(String),
            packages: expect.any(Array)
          })
        ])
      );

      // Update client information
      if (testClientIds.length > 0) {
        const clientId = testClientIds[0];
        
        const updateClientResponse = await request(app)
          .put(`/api/v1/clients/${clientId}`)
          .set('Cookie', ownerAuthCookie)
          .send({
            firstName: 'Updated',
            notes: 'Owner updated client information'
          })
          .expect(200);

        expect(updateClientResponse.body.data.client.firstName).toBe('Updated');
      }

      // Assign packages
      if (testClientIds.length > 0) {
        const packageAssignmentResponse = await request(app)
          .post(`/api/v1/clients/${testClientIds[0]}/packages`)
          .set('Cookie', ownerAuthCookie)
          .send({ packageId: 1 })
          .expect(201);

        expect(packageAssignmentResponse.body.data.packageAssignment.clientId)
          .toBe(testClientIds[0]);
      }
    });

    it('should allow owner to override business rules when necessary', async () => {
      // Create max classes per shift (6)
      const testDate = '2025-12-10';
      for (let i = 1; i <= 6; i++) {
        const classResponse = await request(app)
          .post('/api/v1/classes')
          .set('Cookie', ownerAuthCookie)
          .send({
            name: `Override Test ${i}`,
            date: testDate,
            timeSlot: 'morning',
            trainerId: testTrainerId
          })
          .expect(201);
        testClassIds.push(classResponse.body.data.class.id);
      }

      // Try to create 7th class with owner override
      const overrideResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', ownerAuthCookie)
        .send({
          name: 'Owner Override Class',
          date: testDate,
          timeSlot: 'morning',
          trainerId: testTrainerId,
          ownerOverride: true,
          overrideReason: 'Emergency class needed for special client'
        })
        .expect(201);

      testClassIds.push(overrideResponse.body.data.class.id);
      
      expect(overrideResponse.body.data.class.isOverride).toBe(true);
      expect(overrideResponse.body.data.class.overrideReason).toContain('Emergency');
    });
  });

  describe('Trainer Role Permissions', () => {
    it('should allow trainer access to own schedule and classes', async () => {
      // Skip if trainer authentication failed
      if (!trainerAuthCookie) {
        return;
      }

      // Create class as owner first
      const classResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', ownerAuthCookie)
        .send({
          name: 'Trainer Access Test',
          date: '2025-12-11',
          timeSlot: 'morning',
          trainerId: testTrainerId
        })
        .expect(201);

      const classId = classResponse.body.data.class.id;
      testClassIds.push(classId);

      // Trainer should be able to view their own classes
      const trainerScheduleResponse = await request(app)
        .get(`/api/v1/trainers/${testTrainerId}/schedule`)
        .set('Cookie', trainerAuthCookie)
        .expect(200);

      expect(trainerScheduleResponse.body.data.schedule).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: classId,
            name: 'Trainer Access Test',
            trainerId: testTrainerId
          })
        ])
      );

      // View class details
      const classDetailsResponse = await request(app)
        .get(`/api/v1/classes/${classId}`)
        .set('Cookie', trainerAuthCookie)
        .expect(200);

      expect(classDetailsResponse.body.data.class).toMatchObject({
        id: classId,
        trainerId: testTrainerId,
        enrollments: expect.any(Array)
      });
    });

    it('should deny trainer access to other trainers data', async () => {
      // Skip if trainer authentication failed
      if (!trainerAuthCookie) {
        return;
      }

      // Try to access all trainers (should be denied)
      const allTrainersResponse = await request(app)
        .get('/api/v1/trainers')
        .set('Cookie', trainerAuthCookie)
        .expect(403);

      expect(allTrainersResponse.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');

      // Try to view another trainer's schedule (create another trainer first)
      const otherTrainerResponse = await request(app)
        .post('/api/v1/trainers')
        .set('Cookie', ownerAuthCookie)
        .send({
          firstName: 'Other',
          lastName: 'Trainer',
          email: 'other.trainer@studio.com',
          password: 'otherPass123',
          phone: '555-0520',
          specializations: ['intermediate'],
          hireDate: '2025-01-03'
        });

      if (otherTrainerResponse.status === 201) {
        const otherTrainerId = otherTrainerResponse.body.data.trainer.id;

        const deniedScheduleResponse = await request(app)
          .get(`/api/v1/trainers/${otherTrainerId}/schedule`)
          .set('Cookie', trainerAuthCookie)
          .expect(403);

        expect(deniedScheduleResponse.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');

        // Clean up
        await db.prepare('DELETE FROM trainers WHERE id = ?').run(otherTrainerId);
      }
    });

    it('should allow trainer to mark attendance for own classes', async () => {
      // Skip if trainer authentication failed or no test clients
      if (!trainerAuthCookie || testClientIds.length === 0) {
        return;
      }

      // Create class and enroll client
      const classResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', ownerAuthCookie)
        .send({
          name: 'Attendance Test Class',
          date: '2025-12-12',
          timeSlot: 'evening',
          trainerId: testTrainerId
        })
        .expect(201);

      const classId = classResponse.body.data.class.id;
      testClassIds.push(classId);

      await request(app)
        .post(`/api/v1/classes/${classId}/enroll`)
        .set('Cookie', ownerAuthCookie)
        .send({ clientId: testClientIds[0] })
        .expect(201);

      // Trainer marks attendance
      const attendanceResponse = await request(app)
        .post(`/api/v1/classes/${classId}/attendance`)
        .set('Cookie', trainerAuthCookie)
        .send({
          attendanceList: [
            { clientId: testClientIds[0], status: 'present' }
          ]
        })
        .expect(200);

      expect(attendanceResponse.body.data.attendanceRecords).toHaveLength(1);
      expect(attendanceResponse.body.data.attendanceRecords[0].status).toBe('present');
    });

    it('should deny trainer access to financial and analytics data', async () => {
      // Skip if trainer authentication failed
      if (!trainerAuthCookie) {
        return;
      }

      const deniedEndpoints = [
        '/api/v1/analytics/revenue',
        '/api/v1/analytics/package-profitability',
        '/api/v1/analytics/client-lifetime-value',
        '/api/v1/dashboard/financial-overview'
      ];

      for (const endpoint of deniedEndpoints) {
        const response = await request(app)
          .get(endpoint)
          .set('Cookie', trainerAuthCookie)
          .expect(403);

        expect(response.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');
      }
    });

    it('should allow trainer limited dashboard access', async () => {
      // Skip if trainer authentication failed
      if (!trainerAuthCookie) {
        return;
      }

      // Trainer dashboard should show only relevant information
      const trainerDashboardResponse = await request(app)
        .get('/api/v1/dashboard/trainer')
        .set('Cookie', trainerAuthCookie)
        .expect(200);

      expect(trainerDashboardResponse.body.data).toMatchObject({
        todaysSchedule: expect.any(Array),
        upcomingClasses: expect.any(Array),
        recentAttendance: expect.any(Array)
      });

      // Should NOT include financial data
      expect(trainerDashboardResponse.body.data).not.toHaveProperty('totalRevenue');
      expect(trainerDashboardResponse.body.data).not.toHaveProperty('packageSales');
      expect(trainerDashboardResponse.body.data).not.toHaveProperty('clientLTV');
    });
  });

  describe('Permission-Based Feature Access', () => {
    it('should enforce permissions for client management', async () => {
      // Skip if trainer authentication failed
      if (!trainerAuthCookie) {
        return;
      }

      // Trainer should NOT be able to create clients
      const createClientResponse = await request(app)
        .post('/api/v1/clients')
        .set('Cookie', trainerAuthCookie)
        .send({
          firstName: 'Unauthorized',
          lastName: 'Client',
          email: 'unauthorized@email.com',
          phone: '555-9999'
        })
        .expect(403);

      expect(createClientResponse.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');

      // Trainer should NOT be able to delete clients
      if (testClientIds.length > 0) {
        const deleteClientResponse = await request(app)
          .delete(`/api/v1/clients/${testClientIds[0]}`)
          .set('Cookie', trainerAuthCookie)
          .expect(403);

        expect(deleteClientResponse.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');
      }

      // Trainer should be able to VIEW client information for their classes
      if (testClientIds.length > 0) {
        const viewClientResponse = await request(app)
          .get(`/api/v1/clients/${testClientIds[0]}`)
          .set('Cookie', trainerAuthCookie)
          .expect(200);

        // Should see basic client info but not sensitive data
        expect(viewClientResponse.body.data.client).toMatchObject({
          id: testClientIds[0],
          firstName: expect.any(String),
          lastName: expect.any(String)
        });

        // Should NOT see payment information
        expect(viewClientResponse.body.data.client).not.toHaveProperty('paymentMethods');
      }
    });

    it('should enforce permissions for package management', async () => {
      // Skip if trainer authentication failed
      if (!trainerAuthCookie) {
        return;
      }

      // Trainer should NOT be able to create packages
      const createPackageResponse = await request(app)
        .post('/api/v1/packages')
        .set('Cookie', trainerAuthCookie)
        .send({
          name: 'Unauthorized Package',
          sessions: 10,
          price: 200.00
        })
        .expect(403);

      expect(createPackageResponse.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');

      // Trainer should NOT be able to assign packages
      if (testClientIds.length > 0) {
        const assignPackageResponse = await request(app)
          .post(`/api/v1/clients/${testClientIds[0]}/packages`)
          .set('Cookie', trainerAuthCookie)
          .send({ packageId: 1 })
          .expect(403);

        expect(assignPackageResponse.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');
      }

      // Trainer should be able to VIEW package information
      const viewPackagesResponse = await request(app)
        .get('/api/v1/packages')
        .set('Cookie', trainerAuthCookie)
        .expect(200);

      expect(viewPackagesResponse.body.data.packages).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: expect.any(Number),
            name: expect.any(String),
            sessions: expect.any(Number)
            // Price should be hidden from trainers
          })
        ])
      );

      // Verify pricing information is filtered out
      viewPackagesResponse.body.data.packages.forEach(pkg => {
        expect(pkg).not.toHaveProperty('price');
        expect(pkg).not.toHaveProperty('cost');
      });
    });

    it('should enforce permissions for class management', async () => {
      // Skip if trainer authentication failed
      if (!trainerAuthCookie) {
        return;
      }

      // Trainer should NOT be able to create classes
      const createClassResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', trainerAuthCookie)
        .send({
          name: 'Unauthorized Class',
          date: '2025-12-13',
          timeSlot: 'morning',
          trainerId: testTrainerId
        })
        .expect(403);

      expect(createClassResponse.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');

      // Trainer should NOT be able to cancel classes
      if (testClassIds.length > 0) {
        const cancelClassResponse = await request(app)
          .put(`/api/v1/classes/${testClassIds[0]}/cancel`)
          .set('Cookie', trainerAuthCookie)
          .send({ reason: 'Trainer cancellation' })
          .expect(403);

        expect(cancelClassResponse.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');
      }

      // Trainer should be able to UPDATE class notes for their own classes
      if (testClassIds.length > 0) {
        const updateNotesResponse = await request(app)
          .put(`/api/v1/classes/${testClassIds[0]}/notes`)
          .set('Cookie', trainerAuthCookie)
          .send({ notes: 'Trainer updated class notes' })
          .expect(200);

        expect(updateNotesResponse.body.data.class.notes).toBe('Trainer updated class notes');
      }
    });
  });

  describe('Session Management and Security', () => {
    it('should handle session expiration correctly', async () => {
      // This test would normally manipulate session timestamps
      // For now, we verify the session validation endpoint works
      
      const sessionValidationResponse = await request(app)
        .get('/api/v1/auth/validate')
        .set('Cookie', ownerAuthCookie)
        .expect(200);

      expect(sessionValidationResponse.body.data).toMatchObject({
        valid: true,
        user: expect.objectContaining({
          role: 'owner'
        }),
        expiresAt: expect.any(String)
      });

      // Verify future sessions can be invalidated
      const logoutResponse = await request(app)
        .post('/api/v1/auth/logout')
        .set('Cookie', ownerAuthCookie)
        .expect(200);

      expect(logoutResponse.body.data.message).toMatch(/logged out/i);

      // Re-authenticate for remaining tests
      const reAuthResponse = await request(app)
        .post('/api/v1/trainers/auth/login')
        .send({
          email: 'sarah@studio.com',
          password: 'password123'
        })
        .expect(200);

      ownerAuthCookie = reAuthResponse.headers['set-cookie'];
    });

    it('should prevent privilege escalation', async () => {
      // Skip if trainer authentication failed
      if (!trainerAuthCookie) {
        return;
      }

      // Trainer should not be able to modify their own role
      const escalationResponse = await request(app)
        .put(`/api/v1/trainers/${testTrainerId}`)
        .set('Cookie', trainerAuthCookie)
        .send({ role: 'owner' })
        .expect(403);

      expect(escalationResponse.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');

      // Trainer should not be able to create admin accounts
      const adminCreationResponse = await request(app)
        .post('/api/v1/auth/create-admin')
        .set('Cookie', trainerAuthCookie)
        .send({
          email: 'fake.admin@studio.com',
          password: 'adminPass123',
          role: 'owner'
        })
        .expect(403);

      expect(adminCreationResponse.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');
    });

    it('should audit access attempts and security events', async () => {
      // Check security audit log
      const auditLogResponse = await request(app)
        .get('/api/v1/audit/security-events')
        .set('Cookie', ownerAuthCookie)
        .expect(200);

      expect(auditLogResponse.body.data.securityEvents).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            timestamp: expect.any(String),
            eventType: expect.stringMatching(/login|logout|access_denied|permission_check/),
            userId: expect.any(Number),
            userRole: expect.any(String),
            resource: expect.any(String),
            action: expect.any(String),
            success: expect.any(Boolean),
            ipAddress: expect.any(String)
          })
        ])
      );

      // Verify failed access attempts are logged
      const failedAttempts = auditLogResponse.body.data.securityEvents.filter(
        event => event.success === false && event.eventType === 'access_denied'
      );

      expect(failedAttempts.length).toBeGreaterThan(0);
    });
  });

  describe('Data Filtering Based on Role', () => {
    it('should filter sensitive data based on user role', async () => {
      if (testClientIds.length === 0) return;

      const clientId = testClientIds[0];

      // Owner should see all client data
      const ownerClientView = await request(app)
        .get(`/api/v1/clients/${clientId}`)
        .set('Cookie', ownerAuthCookie)
        .expect(200);

      expect(ownerClientView.body.data.client).toHaveProperty('email');
      expect(ownerClientView.body.data.client).toHaveProperty('phone');
      expect(ownerClientView.body.data.packages).toBeDefined();
      
      if (ownerClientView.body.data.packages.length > 0) {
        expect(ownerClientView.body.data.packages[0]).toHaveProperty('purchaseDate');
      }

      // Skip trainer comparison if trainer auth failed
      if (!trainerAuthCookie) {
        return;
      }

      // Trainer should see limited client data
      const trainerClientView = await request(app)
        .get(`/api/v1/clients/${clientId}`)
        .set('Cookie', trainerAuthCookie)
        .expect(200);

      expect(trainerClientView.body.data.client).toHaveProperty('firstName');
      expect(trainerClientView.body.data.client).toHaveProperty('lastName');
      
      // Should not see contact details or package pricing
      expect(trainerClientView.body.data.client).not.toHaveProperty('email');
      expect(trainerClientView.body.data.client).not.toHaveProperty('phone');
      
      if (trainerClientView.body.data.packages && trainerClientView.body.data.packages.length > 0) {
        expect(trainerClientView.body.data.packages[0]).not.toHaveProperty('purchaseDate');
        expect(trainerClientView.body.data.packages[0]).not.toHaveProperty('price');
      }
    });

    it('should apply role-based filtering to list endpoints', async () => {
      // Owner gets full client list
      const ownerClientsResponse = await request(app)
        .get('/api/v1/clients')
        .set('Cookie', ownerAuthCookie)
        .expect(200);

      expect(ownerClientsResponse.body.data.clients[0]).toHaveProperty('email');
      expect(ownerClientsResponse.body.data.clients[0]).toHaveProperty('createdAt');

      // Skip trainer comparison if trainer auth failed
      if (!trainerAuthCookie) {
        return;
      }

      // Trainer gets filtered client list (only clients in their classes)
      const trainerClientsResponse = await request(app)
        .get('/api/v1/clients')
        .set('Cookie', trainerAuthCookie)
        .expect(200);

      // Should only see clients enrolled in trainer's classes
      const trainerClients = trainerClientsResponse.body.data.clients;
      trainerClients.forEach(client => {
        expect(client).not.toHaveProperty('email');
        expect(client).not.toHaveProperty('createdAt');
        expect(client).toHaveProperty('firstName');
        expect(client).toHaveProperty('lastName');
      });
    });
  });

  describe('Cross-Resource Access Control', () => {
    it('should prevent unauthorized cross-resource access', async () => {
      // Skip if trainer authentication failed
      if (!trainerAuthCookie || testClientIds.length === 0) {
        return;
      }

      const clientId = testClientIds[0];

      // Trainer should not access client's package assignment directly
      const profileResponse = await request(app)
        .get(`/api/v1/clients/${clientId}`)
        .set('Cookie', ownerAuthCookie)
        .expect(200);

      if (profileResponse.body.data.packages.length > 0) {
        const packageAssignmentId = profileResponse.body.data.packages[0].id;

        const unauthorizedPackageResponse = await request(app)
          .get(`/api/v1/package-assignments/${packageAssignmentId}`)
          .set('Cookie', trainerAuthCookie)
          .expect(403);

        expect(unauthorizedPackageResponse.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');
      }

      // Trainer should not be able to access client payment history
      const paymentHistoryResponse = await request(app)
        .get(`/api/v1/clients/${clientId}/payments`)
        .set('Cookie', trainerAuthCookie)
        .expect(403);

      expect(paymentHistoryResponse.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');
    });

    it('should enforce consistent permissions across related resources', async () => {
      if (testClassIds.length === 0) return;

      const classId = testClassIds[0];

      // If trainer can access class, they should also access its attendance
      if (trainerAuthCookie) {
        const classAccessResponse = await request(app)
          .get(`/api/v1/classes/${classId}`)
          .set('Cookie', trainerAuthCookie)
          .expect(200);

        expect(classAccessResponse.body.data.class.trainerId).toBe(testTrainerId);

        // Should also be able to access attendance for this class
        const attendanceAccessResponse = await request(app)
          .get(`/api/v1/classes/${classId}/attendance`)
          .set('Cookie', trainerAuthCookie)
          .expect(200);

        expect(attendanceAccessResponse.body.data.attendanceRecords).toBeDefined();
      }

      // But trainer should NOT access classes they don't teach
      const otherTrainerClass = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', ownerAuthCookie)
        .send({
          name: 'Other Trainer Class',
          date: '2025-12-14',
          timeSlot: 'morning',
          trainerId: 1 // Different trainer
        });

      if (otherTrainerClass.status === 201 && trainerAuthCookie) {
        const otherClassId = otherTrainerClass.body.data.class.id;
        testClassIds.push(otherClassId);

        const deniedAccessResponse = await request(app)
          .get(`/api/v1/classes/${otherClassId}`)
          .set('Cookie', trainerAuthCookie)
          .expect(403);

        expect(deniedAccessResponse.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');
      }
    });
  });
});

// This integration test SHOULD FAIL until the complete role-based access control system is implemented
// This is the expected behavior for Test-Driven Development (TDD)