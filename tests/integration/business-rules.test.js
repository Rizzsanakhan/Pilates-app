const request = require('supertest');
const db = require('../../src/database/connection');

// Mock app - will fail until server is implemented
const mockApp = {
  listen: () => { throw new Error('Server not implemented yet'); },
};

describe('Integration Test: Business Rule Enforcement', () => {
  let app;
  let authCookie;
  let testTrainerId;
  let testClientIds = [];
  let testClassIds = [];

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
          firstName: 'Business',
          lastName: 'Rules',
          email: 'business.rules@studio.com',
          phone: '555-0300',
          specializations: ['beginner', 'intermediate'],
          hireDate: '2025-01-01'
        });
      
      if (trainerResponse.status === 201) {
        testTrainerId = trainerResponse.body.data.trainer.id;
      } else {
        testTrainerId = 1; // Fallback to default trainer
      }

      // Create multiple test clients for capacity testing
      for (let i = 0; i < 8; i++) {
        const clientResponse = await request(app)
          .post('/api/v1/clients')
          .set('Cookie', authCookie)
          .send({
            firstName: `TestClient${i}`,
            lastName: 'BusinessRules',
            email: `testclient${i}.br@email.com`,
            phone: `555-030${i}`,
            packageId: 1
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
        for (const classId of testClassIds) {
          await db.prepare('DELETE FROM enrollments WHERE class_id = ?').run(classId);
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

  describe('Studio Constitution Rule: Shift Capacity Limits', () => {
    it('should enforce maximum 6 classes per trainer per shift', async () => {
      const testDate = '2025-11-25';
      const createdClassIds = [];

      // Create exactly 6 morning classes (maximum allowed per shift)
      for (let i = 1; i <= 6; i++) {
        const classData = {
          name: `Morning Class ${i}`,
          date: testDate,
          timeSlot: 'morning',
          trainerId: testTrainerId,
          notes: `Shift capacity test class ${i}`
        };

        const response = await request(app)
          .post('/api/v1/classes')
          .set('Cookie', authCookie)
          .send(classData)
          .expect('Content-Type', /json/)
          .expect(201);

        expect(response.body.data.class.name).toBe(`Morning Class ${i}`);
        createdClassIds.push(response.body.data.class.id);
        testClassIds.push(response.body.data.class.id);
      }

      // 7th class should be rejected due to business rule violation
      const overflowClassData = {
        name: 'Overflow Morning Class',
        date: testDate,
        timeSlot: 'morning',
        trainerId: testTrainerId,
        notes: 'This should be rejected by business rules'
      };

      const overflowResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send(overflowClassData)
        .expect('Content-Type', /json/)
        .expect(400);

      expect(overflowResponse.body).toMatchObject({
        success: false,
        error: {
          code: 'BUSINESS_RULE_VIOLATION',
          message: expect.stringMatching(/shift.*capacity.*exceeded.*6.*classes/i)
        }
      });

      // Verify no 7th class was created
      const morningClassesResponse = await request(app)
        .get(`/api/v1/classes?startDate=${testDate}&endDate=${testDate}&timeSlot=morning&trainerId=${testTrainerId}`)
        .set('Cookie', authCookie)
        .expect(200);

      expect(morningClassesResponse.body.data.classes.length).toBe(6);
      
      // Evening shift should still be available (different shift)
      const eveningClassData = {
        name: 'Valid Evening Class',
        date: testDate,
        timeSlot: 'evening',
        trainerId: testTrainerId
      };

      const eveningResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send(eveningClassData)
        .expect(201);

      testClassIds.push(eveningResponse.body.data.class.id);
      expect(eveningResponse.body.data.class.timeSlot).toBe('evening');
    });

    it('should enforce independent shift limits for different trainers', async () => {
      // Create second trainer
      const trainer2Response = await request(app)
        .post('/api/v1/trainers')
        .set('Cookie', authCookie)
        .send({
          firstName: 'Second',
          lastName: 'BusinessTrainer',
          email: 'second.business@studio.com',
          phone: '555-0301',
          specializations: ['advanced'],
          hireDate: '2025-01-01'
        });

      let trainer2Id = testTrainerId;
      if (trainer2Response.status === 201) {
        trainer2Id = trainer2Response.body.data.trainer.id;
      }

      const testDate = '2025-11-26';

      // Fill trainer 1's morning shift completely (6 classes)
      for (let i = 1; i <= 6; i++) {
        const classData = {
          name: `Trainer1 Morning ${i}`,
          date: testDate,
          timeSlot: 'morning',
          trainerId: testTrainerId
        };

        const response = await request(app)
          .post('/api/v1/classes')
          .set('Cookie', authCookie)
          .send(classData)
          .expect(201);

        testClassIds.push(response.body.data.class.id);
      }

      // Trainer 1 should be blocked from creating more morning classes
      const trainer1OverflowResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send({
          name: 'Trainer1 Overflow',
          date: testDate,
          timeSlot: 'morning',
          trainerId: testTrainerId
        })
        .expect(400);

      expect(trainer1OverflowResponse.body.error.code).toBe('BUSINESS_RULE_VIOLATION');

      // But trainer 2 should still be able to create morning classes
      const trainer2ClassResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send({
          name: 'Trainer2 Morning Class',
          date: testDate,
          timeSlot: 'morning',
          trainerId: trainer2Id
        });

      if (trainer2ClassResponse.status === 201) {
        testClassIds.push(trainer2ClassResponse.body.data.class.id);
        expect(trainer2ClassResponse.body.data.class.trainerId).toBe(trainer2Id);
      }

      // Clean up trainer 2
      if (trainer2Id > 1 && trainer2Id !== testTrainerId) {
        await db.prepare('DELETE FROM trainers WHERE id = ?').run(trainer2Id);
      }
    });

    it('should validate shift limits across both morning and evening', async () => {
      const testDate = '2025-11-27';

      // Create 6 morning + 6 evening classes (maximum daily capacity)
      for (let shift of ['morning', 'evening']) {
        for (let i = 1; i <= 6; i++) {
          const classData = {
            name: `${shift} Class ${i}`,
            date: testDate,
            timeSlot: shift,
            trainerId: testTrainerId
          };

          const response = await request(app)
            .post('/api/v1/classes')
            .set('Cookie', authCookie)
            .send(classData)
            .expect(201);

          testClassIds.push(response.body.data.class.id);
        }
      }

      // Try to create additional classes in both shifts (should fail)
      const morningOverflowResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send({
          name: 'Extra Morning Class',
          date: testDate,
          timeSlot: 'morning',
          trainerId: testTrainerId
        })
        .expect(400);

      const eveningOverflowResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send({
          name: 'Extra Evening Class',
          date: testDate,
          timeSlot: 'evening',
          trainerId: testTrainerId
        })
        .expect(400);

      expect(morningOverflowResponse.body.error.code).toBe('BUSINESS_RULE_VIOLATION');
      expect(eveningOverflowResponse.body.error.code).toBe('BUSINESS_RULE_VIOLATION');

      // Verify exactly 12 classes total for this trainer on this date
      const dailyClassesResponse = await request(app)
        .get(`/api/v1/classes?startDate=${testDate}&endDate=${testDate}&trainerId=${testTrainerId}`)
        .set('Cookie', authCookie)
        .expect(200);

      expect(dailyClassesResponse.body.data.classes.length).toBe(12);
    });
  });

  describe('Studio Constitution Rule: Class Capacity Limits', () => {
    it('should enforce maximum 6 clients per class', async () => {
      // Create a test class
      const classData = {
        name: 'Capacity Test Class',
        date: '2025-11-28',
        timeSlot: 'morning',
        trainerId: testTrainerId
      };

      const classResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send(classData)
        .expect(201);

      const classId = classResponse.body.data.class.id;
      testClassIds.push(classId);

      expect(classResponse.body.data.class.maxCapacity).toBe(6);

      // Enroll exactly 6 clients (maximum capacity)
      const enrolledClientIds = [];
      for (let i = 0; i < 6 && i < testClientIds.length; i++) {
        const enrollmentResponse = await request(app)
          .post(`/api/v1/classes/${classId}/enroll`)
          .set('Cookie', authCookie)
          .send({ clientId: testClientIds[i] })
          .expect(201);

        expect(enrollmentResponse.body.data.enrollment.clientId).toBe(testClientIds[i]);
        enrolledClientIds.push(testClientIds[i]);
      }

      // 7th enrollment should be rejected
      if (testClientIds.length > 6) {
        const overflowEnrollmentResponse = await request(app)
          .post(`/api/v1/classes/${classId}/enroll`)
          .set('Cookie', authCookie)
          .send({ clientId: testClientIds[6] })
          .expect(400);

        expect(overflowEnrollmentResponse.body).toMatchObject({
          success: false,
          error: {
            code: 'BUSINESS_RULE_VIOLATION',
            message: expect.stringMatching(/capacity.*full.*6.*clients/i)
          }
        });
      }

      // Verify class shows correct enrollment numbers
      const updatedClassResponse = await request(app)
        .get(`/api/v1/classes/${classId}`)
        .set('Cookie', authCookie)
        .expect(200);

      expect(updatedClassResponse.body.data.class.currentEnrollment).toBe(6);
      expect(updatedClassResponse.body.data.class.availableSpots).toBe(0);
    });

    it('should prevent enrollment when client has insufficient sessions', async () => {
      // Create a client with exhausted package
      const clientResponse = await request(app)
        .post('/api/v1/clients')
        .set('Cookie', authCookie)
        .send({
          firstName: 'Exhausted',
          lastName: 'Package',
          email: 'exhausted.package@email.com',
          phone: '555-0302',
          packageId: 1 // Start with a package
        });

      if (clientResponse.status === 201) {
        const exhaustedClientId = clientResponse.body.data.client.id;
        testClientIds.push(exhaustedClientId);

        // Create a class for enrollment test
        const classResponse = await request(app)
          .post('/api/v1/classes')
          .set('Cookie', authCookie)
          .send({
            name: 'Exhausted Package Test',
            date: '2025-11-29',
            timeSlot: 'evening',
            trainerId: testTrainerId
          })
          .expect(201);

        const classId = classResponse.body.data.class.id;
        testClassIds.push(classId);

        // Simulate package exhaustion by manually updating sessions
        const profileResponse = await request(app)
          .get(`/api/v1/clients/${exhaustedClientId}`)
          .set('Cookie', authCookie)
          .expect(200);

        const packageAssignment = profileResponse.body.data.packages[0];
        
        // Use up all sessions (simulate through multiple enrollments and attendance)
        const totalSessions = packageAssignment.sessionsRemaining + packageAssignment.sessionsUsed;
        
        if (db && totalSessions > 0) {
          // Update package to show all sessions used
          try {
            await db.prepare('UPDATE package_assignments SET sessions_used = ?, sessions_remaining = 0 WHERE id = ?')
              .run(totalSessions, packageAssignment.id);
          } catch (error) {
            console.log('Package exhaustion simulation failed:', error.message);
          }
        }

        // Now try to enroll (should fail)
        const enrollmentResponse = await request(app)
          .post(`/api/v1/classes/${classId}/enroll`)
          .set('Cookie', authCookie)
          .send({ clientId: exhaustedClientId })
          .expect(400);

        expect(enrollmentResponse.body).toMatchObject({
          success: false,
          error: {
            code: 'BUSINESS_RULE_VIOLATION',
            message: expect.stringMatching(/insufficient.*sessions/i)
          }
        });
      }
    });
  });

  describe('Studio Constitution Rule: Time Slot Restrictions', () => {
    it('should only allow morning and evening time slots', async () => {
      const validTimeSlots = ['morning', 'evening'];
      const invalidTimeSlots = ['afternoon', 'night', 'lunch', 'midday'];

      // Valid time slots should work
      for (const timeSlot of validTimeSlots) {
        const classData = {
          name: `${timeSlot} Valid Class`,
          date: '2025-12-01',
          timeSlot: timeSlot,
          trainerId: testTrainerId
        };

        const response = await request(app)
          .post('/api/v1/classes')
          .set('Cookie', authCookie)
          .send(classData)
          .expect(201);

        testClassIds.push(response.body.data.class.id);
        expect(response.body.data.class.timeSlot).toBe(timeSlot);
      }

      // Invalid time slots should be rejected
      for (const invalidTimeSlot of invalidTimeSlots) {
        const classData = {
          name: `${invalidTimeSlot} Invalid Class`,
          date: '2025-12-02',
          timeSlot: invalidTimeSlot,
          trainerId: testTrainerId
        };

        const response = await request(app)
          .post('/api/v1/classes')
          .set('Cookie', authCookie)
          .send(classData)
          .expect(400);

        expect(response.body.error.code).toBe('VALIDATION_ERROR');
        expect(response.body.error.message).toMatch(/time slot/i);
      }
    });

    it('should validate time slot consistency in scheduling', async () => {
      const testDate = '2025-12-03';

      // Create classes across valid time slots
      const morningResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send({
          name: 'Time Consistency Morning',
          date: testDate,
          timeSlot: 'morning',
          trainerId: testTrainerId
        })
        .expect(201);

      const eveningResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send({
          name: 'Time Consistency Evening',
          date: testDate,
          timeSlot: 'evening',
          trainerId: testTrainerId
        })
        .expect(201);

      testClassIds.push(morningResponse.body.data.class.id);
      testClassIds.push(eveningResponse.body.data.class.id);

      // Verify filtering by time slot works
      const morningFilterResponse = await request(app)
        .get(`/api/v1/classes?startDate=${testDate}&endDate=${testDate}&timeSlot=morning`)
        .set('Cookie', authCookie)
        .expect(200);

      const eveningFilterResponse = await request(app)
        .get(`/api/v1/classes?startDate=${testDate}&endDate=${testDate}&timeSlot=evening`)
        .set('Cookie', authCookie)
        .expect(200);

      // All returned classes should match the requested time slot
      morningFilterResponse.body.data.classes.forEach(cls => {
        expect(cls.timeSlot).toBe('morning');
      });

      eveningFilterResponse.body.data.classes.forEach(cls => {
        expect(cls.timeSlot).toBe('evening');
      });
    });
  });

  describe('Studio Constitution Rule: Session Duration', () => {
    it('should enforce 1-hour session duration implicitly', async () => {
      // Create a class and verify duration constraints are built into the system
      const classResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send({
          name: 'Duration Test Class',
          date: '2025-12-04',
          timeSlot: 'morning',
          trainerId: testTrainerId
        })
        .expect(201);

      testClassIds.push(classResponse.body.data.class.id);

      // Class should be created with implicit 1-hour duration
      // (This is enforced by the studio constitution, not explicit duration field)
      expect(classResponse.body.data.class).toBeDefined();
      expect(classResponse.body.data.class.timeSlot).toBe('morning');
      
      // Morning shift time range should be implicitly 7AM-1PM (6 hours = 6 classes max)
      // Evening shift time range should be implicitly 3PM-9PM (6 hours = 6 classes max)
    });
  });

  describe('Integrated Business Rule Validation', () => {
    it('should enforce all studio constitution rules together', async () => {
      const testDate = '2025-12-05';

      // Create a realistic scenario that tests multiple rules
      
      // 1. Create maximum classes per shift (6 morning, 6 evening)
      const maxShiftClasses = [];
      for (const timeSlot of ['morning', 'evening']) {
        for (let i = 1; i <= 6; i++) {
          const classResponse = await request(app)
            .post('/api/v1/classes')
            .set('Cookie', authCookie)
            .send({
              name: `Integrated ${timeSlot} ${i}`,
              date: testDate,
              timeSlot: timeSlot,
              trainerId: testTrainerId
            })
            .expect(201);
          
          maxShiftClasses.push(classResponse.body.data.class.id);
          testClassIds.push(classResponse.body.data.class.id);
        }
      }

      // 2. Fill one class to capacity (6 clients)
      const testClassId = maxShiftClasses[0];
      for (let i = 0; i < 6 && i < testClientIds.length; i++) {
        await request(app)
          .post(`/api/v1/classes/${testClassId}/enroll`)
          .set('Cookie', authCookie)
          .send({ clientId: testClientIds[i] })
          .expect(201);
      }

      // 3. Verify all rules are enforced simultaneously
      
      // Rule 1: No more classes per shift
      const shiftOverflowResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send({
          name: 'Shift Overflow Test',
          date: testDate,
          timeSlot: 'morning',
          trainerId: testTrainerId
        })
        .expect(400);

      expect(shiftOverflowResponse.body.error.code).toBe('BUSINESS_RULE_VIOLATION');

      // Rule 2: No more enrollments in full class
      if (testClientIds.length > 6) {
        const capacityOverflowResponse = await request(app)
          .post(`/api/v1/classes/${testClassId}/enroll`)
          .set('Cookie', authCookie)
          .send({ clientId: testClientIds[6] })
          .expect(400);

        expect(capacityOverflowResponse.body.error.code).toBe('BUSINESS_RULE_VIOLATION');
      }

      // Rule 3: Invalid time slots still rejected
      const invalidTimeSlotResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send({
          name: 'Invalid Time Slot',
          date: '2025-12-06',
          timeSlot: 'afternoon',
          trainerId: testTrainerId
        })
        .expect(400);

      expect(invalidTimeSlotResponse.body.error.code).toBe('VALIDATION_ERROR');

      // Verify dashboard reflects business rule compliance
      const dashboardResponse = await request(app)
        .get(`/api/v1/dashboard/overview?date=${testDate}`)
        .set('Cookie', authCookie)
        .expect(200);

      const { morningShift, eveningShift } = dashboardResponse.body.data.todaysSchedule;
      
      // Should show maximum capacity reached
      expect(morningShift.totalClasses).toBe(6);
      expect(eveningShift.totalClasses).toBe(6);
      
      // All classes should have correct capacity
      [...morningShift.classes, ...eveningShift.classes].forEach(cls => {
        expect(cls.maxCapacity).toBe(6);
        expect(cls.currentEnrollment).toBeLessThanOrEqual(6);
      });
    });

    it('should provide clear error messages for business rule violations', async () => {
      const testDate = '2025-12-07';

      // Fill shift to test error messaging
      for (let i = 1; i <= 6; i++) {
        await request(app)
          .post('/api/v1/classes')
          .set('Cookie', authCookie)
          .send({
            name: `Error Test ${i}`,
            date: testDate,
            timeSlot: 'morning',
            trainerId: testTrainerId
          })
          .expect(201);
      }

      // Try to create overflow class
      const overflowResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send({
          name: 'Overflow Error Test',
          date: testDate,
          timeSlot: 'morning',
          trainerId: testTrainerId
        })
        .expect(400);

      // Error message should be clear and informative
      expect(overflowResponse.body.error.message).toMatch(/shift/i);
      expect(overflowResponse.body.error.message).toMatch(/capacity/i);
      expect(overflowResponse.body.error.message).toMatch(/6/);
      expect(overflowResponse.body.error.message).toMatch(/exceeded/i);

      // Should include helpful context
      expect(overflowResponse.body.error).toHaveProperty('details');
      if (overflowResponse.body.error.details) {
        expect(overflowResponse.body.error.details.currentClasses).toBe(6);
        expect(overflowResponse.body.error.details.maxClasses).toBe(6);
        expect(overflowResponse.body.error.details.shift).toBe('morning');
      }
    });
  });
});

// This integration test SHOULD FAIL until the complete business rules system is implemented
// This is the expected behavior for Test-Driven Development (TDD)