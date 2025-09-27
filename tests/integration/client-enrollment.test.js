const request = require('supertest');
const db = require('../../src/database/connection');

// Mock app - will fail until server is implemented
const mockApp = {
  listen: () => { throw new Error('Server not implemented yet'); },
};

describe('Integration Test: Client Enrollment Flow (Scenario 1)', () => {
  let app;
  let authCookie; // Store authentication cookie for owner
  let testClientId;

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
    } catch (error) {
      app = mockApp;
    }
  });

  afterEach(async () => {
    // Cleanup test data after each test
    if (testClientId && db) {
      try {
        // Remove test client and related data
        await db.prepare('DELETE FROM package_assignments WHERE client_id = ?').run(testClientId);
        await db.prepare('DELETE FROM clients WHERE id = ?').run(testClientId);
      } catch (error) {
        console.log('Cleanup error:', error.message);
      }
    }
  });

  afterAll(() => {
    if (db && typeof db.close === 'function') {
      db.close();
    }
  });

  describe('Complete Client Enrollment with Package Selection (FR-001, FR-002, FR-007)', () => {
    it('should successfully enroll a new client with full package assignment', async () => {
      const newClientData = {
        firstName: 'Sarah',
        lastName: 'Johnson',
        email: 'sarah.johnson@email.com',
        phone: '555-0123',
        emergencyContact: 'Mike Johnson - 555-0124',
        healthConsiderations: 'Previous lower back injury, avoid deep twists',
        packageId: 1 // 10-Session Group Package
      };

      // Step 1: Create new client with package
      const clientResponse = await request(app)
        .post('/api/v1/clients')
        .set('Cookie', authCookie)
        .send(newClientData)
        .expect('Content-Type', /json/)
        .expect(201);

      testClientId = clientResponse.body.data.client.id;

      // Validate client creation response
      expect(clientResponse.body).toMatchObject({
        success: true,
        data: {
          client: {
            id: expect.any(Number),
            firstName: 'Sarah',
            lastName: 'Johnson',
            email: 'sarah.johnson@email.com',
            phone: '555-0123',
            emergencyContact: 'Mike Johnson - 555-0124',
            healthConsiderations: 'Previous lower back injury, avoid deep twists',
            status: 'active',
            enrollmentDate: expect.any(String)
          }
        }
      });

      // Step 2: Verify client appears in client list
      const clientListResponse = await request(app)
        .get('/api/v1/clients')
        .set('Cookie', authCookie)
        .expect(200);

      const createdClient = clientListResponse.body.data.clients.find(
        client => client.id === testClientId
      );

      expect(createdClient).toBeDefined();
      expect(createdClient.firstName).toBe('Sarah');
      expect(createdClient.lastName).toBe('Johnson');
      expect(createdClient.activePackages).toBeGreaterThan(0);

      // Step 3: Verify package assignment was created
      const clientProfileResponse = await request(app)
        .get(`/api/v1/clients/${testClientId}`)
        .set('Cookie', authCookie)
        .expect(200);

      expect(clientProfileResponse.body.data.packages).toHaveLength(1);
      expect(clientProfileResponse.body.data.packages[0]).toMatchObject({
        packageId: 1,
        status: 'active',
        sessionsUsed: 0,
        sessionsRemaining: expect.any(Number),
        purchaseDate: expect.any(String)
      });

      // Step 4: Validate business rules are applied
      expect(clientProfileResponse.body.data.packages[0].sessionsRemaining).toBeGreaterThan(0);
      expect(clientProfileResponse.body.data.client.status).toBe('active');
    });

    it('should validate health considerations are prominently stored and retrievable', async () => {
      const clientWithHealthData = {
        firstName: 'Emma',
        lastName: 'Davis',
        email: 'emma.davis@email.com',
        phone: '555-0125',
        emergencyContact: 'James Davis - 555-0126',
        healthConsiderations: 'Pregnancy - second trimester, modified positions needed',
        packageId: 2
      };

      const clientResponse = await request(app)
        .post('/api/v1/clients')
        .set('Cookie', authCookie)
        .send(clientWithHealthData)
        .expect(201);

      testClientId = clientResponse.body.data.client.id;

      // Retrieve client profile to verify health considerations
      const profileResponse = await request(app)
        .get(`/api/v1/clients/${testClientId}`)
        .set('Cookie', authCookie)
        .expect(200);

      expect(profileResponse.body.data.client.healthConsiderations).toBe(
        'Pregnancy - second trimester, modified positions needed'
      );

      // Health considerations should be prominently available for trainer safety
      expect(profileResponse.body.data.client.healthConsiderations).toBeTruthy();
      expect(profileResponse.body.data.client.healthConsiderations.length).toBeGreaterThan(10);
    });

    it('should enforce business rules during client creation', async () => {
      // Test duplicate email rejection
      const firstClient = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'duplicate@email.com',
        phone: '555-0127',
        packageId: 1
      };

      const firstResponse = await request(app)
        .post('/api/v1/clients')
        .set('Cookie', authCookie)
        .send(firstClient)
        .expect(201);

      testClientId = firstResponse.body.data.client.id;

      // Attempt to create client with same email
      const duplicateClient = {
        firstName: 'Jane',
        lastName: 'Smith',
        email: 'duplicate@email.com',
        phone: '555-0128',
        packageId: 1
      };

      const duplicateResponse = await request(app)
        .post('/api/v1/clients')
        .set('Cookie', authCookie)
        .send(duplicateClient)
        .expect(400);

      expect(duplicateResponse.body.error.code).toBe('VALIDATION_ERROR');
      expect(duplicateResponse.body.error.message).toMatch(/email/i);
    });

    it('should handle package assignment with correct initial values', async () => {
      const clientData = {
        firstName: 'Package',
        lastName: 'Test',
        email: 'package.test@email.com',
        phone: '555-0129',
        packageId: 3 // Assume this is a 5-session package
      };

      const clientResponse = await request(app)
        .post('/api/v1/clients')
        .set('Cookie', authCookie)
        .send(clientData)
        .expect(201);

      testClientId = clientResponse.body.data.client.id;

      // Verify package details
      const profileResponse = await request(app)
        .get(`/api/v1/clients/${testClientId}`)
        .set('Cookie', authCookie)
        .expect(200);

      const packageAssignment = profileResponse.body.data.packages[0];

      expect(packageAssignment).toMatchObject({
        packageId: 3,
        status: 'active',
        sessionsUsed: 0,
        purchaseDate: expect.any(String),
        expirationDate: expect.any(String)
      });

      // Verify sessions remaining is positive
      expect(packageAssignment.sessionsRemaining).toBeGreaterThan(0);
      
      // Verify expiration date is in the future
      expect(new Date(packageAssignment.expirationDate)).toBeInstanceOf(Date);
      expect(new Date(packageAssignment.expirationDate) > new Date()).toBe(true);
    });

    it('should integrate with dashboard metrics after client creation', async () => {
      // Get initial metrics
      const initialDashboard = await request(app)
        .get('/api/v1/dashboard/overview')
        .set('Cookie', authCookie)
        .expect(200);

      const initialClientCount = initialDashboard.body.data.summary.totalClients;
      const initialActiveClients = initialDashboard.body.data.summary.activeClients;

      // Create new client
      const newClient = {
        firstName: 'Dashboard',
        lastName: 'Integration',
        email: 'dashboard.integration@email.com',
        phone: '555-0130',
        packageId: 1
      };

      const clientResponse = await request(app)
        .post('/api/v1/clients')
        .set('Cookie', authCookie)
        .send(newClient)
        .expect(201);

      testClientId = clientResponse.body.data.client.id;

      // Verify dashboard metrics updated
      const updatedDashboard = await request(app)
        .get('/api/v1/dashboard/overview')
        .set('Cookie', authCookie)
        .expect(200);

      expect(updatedDashboard.body.data.summary.totalClients).toBe(initialClientCount + 1);
      expect(updatedDashboard.body.data.summary.activeClients).toBe(initialActiveClients + 1);

      // Verify recent activity includes client creation
      const recentActivity = updatedDashboard.body.data.recentActivity;
      const clientCreationActivity = recentActivity.find(
        activity => activity.type === 'client_enrollment' && 
                   activity.relatedEntity.clientId === testClientId
      );

      expect(clientCreationActivity).toBeDefined();
      expect(clientCreationActivity.description).toMatch(/Dashboard Integration/);
    });
  });

  describe('Error Handling and Validation', () => {
    it('should reject client creation with invalid data', async () => {
      const invalidClient = {
        firstName: '', // Empty required field
        lastName: 'Invalid',
        email: 'not-an-email', // Invalid email format
        phone: '123', // Too short
        packageId: 999 // Non-existent package
      };

      const response = await request(app)
        .post('/api/v1/clients')
        .set('Cookie', authCookie)
        .send(invalidClient)
        .expect(400);

      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(response.body.error.details).toBeDefined();
    });

    it('should handle database connection issues gracefully', async () => {
      // This test simulates database connectivity issues
      // In a real implementation, you might mock the database connection
      
      const clientData = {
        firstName: 'DB',
        lastName: 'Test',
        email: 'db.test@email.com',
        phone: '555-0131',
        packageId: 1
      };

      // If database is unavailable, should get proper error response
      const response = await request(app)
        .post('/api/v1/clients')
        .set('Cookie', authCookie)
        .send(clientData);

      // Either success or proper error handling
      if (response.status !== 201) {
        expect(response.status).toBe(500);
        expect(response.body.error.code).toBe('DATABASE_ERROR');
      } else {
        testClientId = response.body.data.client.id;
      }
    });

    it('should require proper authentication for client creation', async () => {
      const clientData = {
        firstName: 'Auth',
        lastName: 'Test',
        email: 'auth.test@email.com',
        phone: '555-0132',
        packageId: 1
      };

      const response = await request(app)
        .post('/api/v1/clients')
        // No authentication cookie
        .send(clientData)
        .expect(401);

      expect(response.body.error.code).toBe('UNAUTHORIZED');
    });
  });
});

// This integration test SHOULD FAIL until the complete client management system is implemented
// This is the expected behavior for Test-Driven Development (TDD)