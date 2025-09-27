const request = require('supertest');
const db = require('../../src/database/connection');

// Mock app - will fail until server is implemented
const mockApp = {
  listen: () => { throw new Error('Server not implemented yet'); },
};

describe('Integration Test: Client Management Flow (Scenario 2)', () => {
  let app;
  let authCookie;
  let testClientId;
  let testPackageAssignmentId;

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

      // Create test client for management operations
      const clientResponse = await request(app)
        .post('/api/v1/clients')
        .set('Cookie', authCookie)
        .send({
          firstName: 'Sarah',
          lastName: 'Johnson',
          email: 'sarah.johnson.mgmt@email.com',
          phone: '555-0150',
          emergencyContact: 'Mike Johnson - 555-0151',
          healthConsiderations: 'Previous back surgery - avoid deep twists',
          packageId: 1
        });
      
      if (clientResponse.status === 201) {
        testClientId = clientResponse.body.data.client.id;
        
        // Get package assignment ID
        const profileResponse = await request(app)
          .get(`/api/v1/clients/${testClientId}`)
          .set('Cookie', authCookie);
        
        if (profileResponse.status === 200 && profileResponse.body.data.packages.length > 0) {
          testPackageAssignmentId = profileResponse.body.data.packages[0].id;
        }
      }
    } catch (error) {
      app = mockApp;
    }
  });

  afterAll(async () => {
    // Cleanup test data
    if (testClientId && db) {
      try {
        await db.prepare('DELETE FROM enrollments WHERE client_id = ?').run(testClientId);
        await db.prepare('DELETE FROM package_assignments WHERE client_id = ?').run(testClientId);
        await db.prepare('DELETE FROM clients WHERE id = ?').run(testClientId);
      } catch (error) {
        console.log('Cleanup error:', error.message);
      }
    }
    
    if (db && typeof db.close === 'function') {
      db.close();
    }
  });

  describe('Client Search and Profile Management (FR-003, FR-005, FR-006)', () => {
    it('should successfully search for clients by name and retrieve profile', async () => {
      // Step 1: Search for client by first name
      const searchResponse = await request(app)
        .get('/api/v1/clients?search=Sarah')
        .set('Cookie', authCookie)
        .expect('Content-Type', /json/)
        .expect(200);

      expect(searchResponse.body.success).toBe(true);
      expect(searchResponse.body.data.clients).toBeInstanceOf(Array);
      
      // Should find our test client
      const foundClient = searchResponse.body.data.clients.find(
        client => client.firstName === 'Sarah' && client.lastName === 'Johnson'
      );
      
      expect(foundClient).toBeDefined();
      expect(foundClient.id).toBe(testClientId);

      // Step 2: Retrieve complete client profile
      const profileResponse = await request(app)
        .get(`/api/v1/clients/${testClientId}`)
        .set('Cookie', authCookie)
        .expect('Content-Type', /json/)
        .expect(200);

      // Validate complete profile structure
      expect(profileResponse.body).toMatchObject({
        success: true,
        data: {
          client: {
            id: testClientId,
            firstName: 'Sarah',
            lastName: 'Johnson',
            email: 'sarah.johnson.mgmt@email.com',
            phone: '555-0150',
            emergencyContact: 'Mike Johnson - 555-0151',
            healthConsiderations: 'Previous back surgery - avoid deep twists',
            status: 'active',
            enrollmentDate: expect.any(String)
          },
          packages: expect.any(Array),
          upcomingClasses: expect.any(Array)
        }
      });

      // Step 3: Validate package information display
      expect(profileResponse.body.data.packages).toHaveLength(1);
      const packageInfo = profileResponse.body.data.packages[0];
      
      expect(packageInfo).toMatchObject({
        id: expect.any(Number),
        packageId: 1,
        status: 'active',
        sessionsUsed: expect.any(Number),
        sessionsRemaining: expect.any(Number),
        purchaseDate: expect.any(String),
        expirationDate: expect.any(String)
      });

      // Validate session calculations
      expect(packageInfo.sessionsUsed + packageInfo.sessionsRemaining).toBeGreaterThan(0);
      expect(packageInfo.sessionsUsed).toBeGreaterThanOrEqual(0);
      expect(packageInfo.sessionsRemaining).toBeGreaterThanOrEqual(0);
    });

    it('should display health considerations prominently in profile', async () => {
      const profileResponse = await request(app)
        .get(`/api/v1/clients/${testClientId}`)
        .set('Cookie', authCookie)
        .expect(200);

      const client = profileResponse.body.data.client;
      
      // Health considerations should be prominently displayed
      expect(client.healthConsiderations).toBe('Previous back surgery - avoid deep twists');
      expect(client.healthConsiderations.length).toBeGreaterThan(10);
      
      // Should be easily accessible for trainer safety
      expect(client).toHaveProperty('healthConsiderations');
    });

    it('should support advanced search filters', async () => {
      // Search by email domain
      const emailSearchResponse = await request(app)
        .get('/api/v1/clients?search=email.com')
        .set('Cookie', authCookie)
        .expect(200);

      expect(emailSearchResponse.body.data.clients.length).toBeGreaterThanOrEqual(1);

      // Search by phone number
      const phoneSearchResponse = await request(app)
        .get('/api/v1/clients?search=555-0150')
        .set('Cookie', authCookie)
        .expect(200);

      const phoneResult = phoneSearchResponse.body.data.clients.find(
        client => client.phone === '555-0150'
      );
      expect(phoneResult).toBeDefined();

      // Filter by status
      const activeClientsResponse = await request(app)
        .get('/api/v1/clients?status=active')
        .set('Cookie', authCookie)
        .expect(200);

      activeClientsResponse.body.data.clients.forEach(client => {
        expect(client.status).toBe('active');
      });
    });

    it('should show upcoming enrolled classes in profile', async () => {
      // First create a future class
      const classResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send({
          name: 'Future Pilates Class',
          date: '2025-11-01',
          timeSlot: 'morning',
          trainerId: 1,
          notes: 'Test class for enrollment'
        });

      if (classResponse.status === 201) {
        const classId = classResponse.body.data.class.id;

        // Enroll the client in the class
        const enrollmentResponse = await request(app)
          .post(`/api/v1/classes/${classId}/enroll`)
          .set('Cookie', authCookie)
          .send({ clientId: testClientId });

        if (enrollmentResponse.status === 201) {
          // Verify client profile shows upcoming class
          const profileResponse = await request(app)
            .get(`/api/v1/clients/${testClientId}`)
            .set('Cookie', authCookie)
            .expect(200);

          expect(profileResponse.body.data.upcomingClasses).toBeInstanceOf(Array);
          
          const upcomingClass = profileResponse.body.data.upcomingClasses.find(
            cls => cls.id === classId
          );

          expect(upcomingClass).toMatchObject({
            id: classId,
            name: 'Future Pilates Class',
            date: '2025-11-01',
            timeSlot: 'morning',
            enrollmentStatus: 'confirmed'
          });
        }
      }
    });
  });

  describe('Package Management and Updates (FR-007)', () => {
    it('should allow package assignment and usage tracking', async () => {
      // Assign additional package to client
      const packageResponse = await request(app)
        .post(`/api/v1/clients/${testClientId}/packages`)
        .set('Cookie', authCookie)
        .send({
          packageId: 2,
          purchaseDate: new Date().toISOString().split('T')[0]
        })
        .expect('Content-Type', /json/)
        .expect(201);

      expect(packageResponse.body.data.packageAssignment).toMatchObject({
        id: expect.any(Number),
        packageId: 2,
        purchaseDate: expect.any(String),
        expirationDate: expect.any(String),
        sessionsUsed: 0,
        status: 'active'
      });

      // Verify client profile shows multiple packages
      const profileResponse = await request(app)
        .get(`/api/v1/clients/${testClientId}`)
        .set('Cookie', authCookie)
        .expect(200);

      expect(profileResponse.body.data.packages.length).toBeGreaterThanOrEqual(2);
      
      // Find the newly assigned package
      const newPackage = profileResponse.body.data.packages.find(
        pkg => pkg.packageId === 2
      );
      
      expect(newPackage).toBeDefined();
      expect(newPackage.status).toBe('active');
    });

    it('should track package usage correctly after class enrollment', async () => {
      // Get initial package state
      const initialProfile = await request(app)
        .get(`/api/v1/clients/${testClientId}`)
        .set('Cookie', authCookie)
        .expect(200);

      const initialPackage = initialProfile.body.data.packages[0];
      const initialSessionsUsed = initialPackage.sessionsUsed;
      const initialSessionsRemaining = initialPackage.sessionsRemaining;

      // Create and enroll in a class
      const classResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send({
          name: 'Package Usage Test Class',
          date: '2025-10-15',
          timeSlot: 'evening',
          trainerId: 1
        });

      if (classResponse.status === 201) {
        const classId = classResponse.body.data.class.id;

        // Enroll client
        const enrollmentResponse = await request(app)
          .post(`/api/v1/classes/${classId}/enroll`)
          .set('Cookie', authCookie)
          .send({ clientId: testClientId });

        if (enrollmentResponse.status === 201) {
          // Mark attendance to use a session
          const attendanceResponse = await request(app)
            .post(`/api/v1/trainers/1/classes/${classId}/attendance`)
            .set('Cookie', authCookie)
            .send({
              attendanceDate: '2025-10-15',
              attendanceRecords: [
                { 
                  clientId: testClientId, 
                  status: 'present'
                }
              ]
            });

          // Verify package usage updated
          const updatedProfile = await request(app)
            .get(`/api/v1/clients/${testClientId}`)
            .set('Cookie', authCookie)
            .expect(200);

          const updatedPackage = updatedProfile.body.data.packages.find(
            pkg => pkg.id === initialPackage.id
          );

          if (attendanceResponse.status === 200) {
            expect(updatedPackage.sessionsUsed).toBe(initialSessionsUsed + 1);
            expect(updatedPackage.sessionsRemaining).toBe(initialSessionsRemaining - 1);
          }
        }
      }
    });

    it('should handle package expiration correctly', async () => {
      // Create a package that expires soon
      const expiredPackageResponse = await request(app)
        .post(`/api/v1/clients/${testClientId}/packages`)
        .set('Cookie', authCookie)
        .send({
          packageId: 3,
          purchaseDate: '2025-01-01', // Old purchase date
          expirationDate: '2025-01-31' // Expired
        });

      if (expiredPackageResponse.status === 201) {
        const profileResponse = await request(app)
          .get(`/api/v1/clients/${testClientId}`)
          .set('Cookie', authCookie)
          .expect(200);

        const expiredPackage = profileResponse.body.data.packages.find(
          pkg => pkg.packageId === 3
        );

        // Should be marked as expired
        expect(expiredPackage.status).toBe('expired');
        
        // Should not be usable for new enrollments
        const classResponse = await request(app)
          .post('/api/v1/classes')
          .set('Cookie', authCookie)
          .send({
            name: 'Expired Package Test',
            date: '2025-11-10',
            timeSlot: 'morning',
            trainerId: 1
          });

        if (classResponse.status === 201) {
          const enrollmentResponse = await request(app)
            .post(`/api/v1/classes/${classResponse.body.data.class.id}/enroll`)
            .set('Cookie', authCookie)
            .send({ 
              clientId: testClientId,
              packageAssignmentId: expiredPackage.id
            })
            .expect(400);

          expect(enrollmentResponse.body.error.code).toBe('PACKAGE_EXPIRED');
        }
      }
    });
  });

  describe('Client Profile Updates', () => {
    it('should allow updating client information', async () => {
      const updateData = {
        phone: '555-0199',
        emergencyContact: 'Updated Emergency Contact - 555-0200',
        healthConsiderations: 'Updated health info: Recent shoulder injury',
        status: 'active'
      };

      const updateResponse = await request(app)
        .put(`/api/v1/clients/${testClientId}`)
        .set('Cookie', authCookie)
        .send(updateData)
        .expect('Content-Type', /json/)
        .expect(200);

      expect(updateResponse.body.data.client).toMatchObject({
        id: testClientId,
        phone: '555-0199',
        emergencyContact: 'Updated Emergency Contact - 555-0200',
        healthConsiderations: 'Updated health info: Recent shoulder injury',
        updatedAt: expect.any(String)
      });

      // Verify changes persist
      const profileResponse = await request(app)
        .get(`/api/v1/clients/${testClientId}`)
        .set('Cookie', authCookie)
        .expect(200);

      expect(profileResponse.body.data.client.phone).toBe('555-0199');
      expect(profileResponse.body.data.client.healthConsiderations).toBe('Updated health info: Recent shoulder injury');
    });

    it('should track client enrollment history', async () => {
      const profileResponse = await request(app)
        .get(`/api/v1/clients/${testClientId}`)
        .set('Cookie', authCookie)
        .expect(200);

      // Should have enrollment history
      expect(profileResponse.body.data).toHaveProperty('enrollmentHistory');
      
      if (profileResponse.body.data.enrollmentHistory) {
        expect(profileResponse.body.data.enrollmentHistory).toBeInstanceOf(Array);
        
        profileResponse.body.data.enrollmentHistory.forEach(enrollment => {
          expect(enrollment).toMatchObject({
            classId: expect.any(Number),
            className: expect.any(String),
            date: expect.any(String),
            status: expect.stringMatching(/^(attended|absent|cancelled)$/),
            enrollmentDate: expect.any(String)
          });
        });
      }
    });
  });

  describe('Search and Filtering Edge Cases', () => {
    it('should handle empty search results gracefully', async () => {
      const searchResponse = await request(app)
        .get('/api/v1/clients?search=NonexistentClientName')
        .set('Cookie', authCookie)
        .expect(200);

      expect(searchResponse.body.data.clients).toHaveLength(0);
      expect(searchResponse.body.meta.totalCount).toBe(0);
    });

    it('should support case-insensitive search', async () => {
      const searchResponse = await request(app)
        .get('/api/v1/clients?search=sarah')
        .set('Cookie', authCookie)
        .expect(200);

      const foundClient = searchResponse.body.data.clients.find(
        client => client.firstName.toLowerCase() === 'sarah'
      );

      expect(foundClient).toBeDefined();
    });

    it('should handle pagination correctly', async () => {
      const page1Response = await request(app)
        .get('/api/v1/clients?page=1&limit=1')
        .set('Cookie', authCookie)
        .expect(200);

      expect(page1Response.body.data.clients.length).toBeLessThanOrEqual(1);
      expect(page1Response.body.meta.page).toBe(1);
      
      if (page1Response.body.meta.totalPages > 1) {
        const page2Response = await request(app)
          .get('/api/v1/clients?page=2&limit=1')
          .set('Cookie', authCookie)
          .expect(200);

        expect(page2Response.body.meta.page).toBe(2);
      }
    });
  });
});

// This integration test SHOULD FAIL until the complete client management system is implemented
// This is the expected behavior for Test-Driven Development (TDD)