const request = require('supertest');
const db = require('../../src/database/connection');

// Mock app - will fail until server is implemented
const mockApp = {
  listen: () => { throw new Error('Server not implemented yet'); },
};

describe('Integration Test: Class Creation Flow (Scenario 3 & 4)', () => {
  let app;
  let authCookie;
  let testClassIds = [];
  let testTrainerId;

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

      // Create test trainer if needed
      const trainerResponse = await request(app)
        .post('/api/v1/trainers')
        .set('Cookie', authCookie)
        .send({
          firstName: 'Test',
          lastName: 'Trainer',
          email: 'test.trainer.classes@studio.com',
          phone: '555-0160',
          specializations: ['beginner', 'intermediate'],
          hireDate: '2025-01-01'
        });
      
      if (trainerResponse.status === 201) {
        testTrainerId = trainerResponse.body.data.trainer.id;
      } else {
        testTrainerId = 1; // Fallback to existing trainer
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
        
        if (testTrainerId > 1) { // Don't delete default trainer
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

  describe('Group Class Creation (FR-008, FR-009, FR-010, FR-011)', () => {
    it('should successfully create a new Wednesday evening beginner class', async () => {
      const newClassData = {
        name: 'Beginner Pilates',
        date: '2025-11-05', // Wednesday
        timeSlot: 'evening',
        trainerId: testTrainerId,
        notes: 'Perfect for newcomers to Pilates'
      };

      // Step 1: Create new class
      const classResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send(newClassData)
        .expect('Content-Type', /json/)
        .expect(201);

      const classId = classResponse.body.data.class.id;
      testClassIds.push(classId);

      // Validate class creation response
      expect(classResponse.body).toMatchObject({
        success: true,
        data: {
          class: {
            id: expect.any(Number),
            name: 'Beginner Pilates',
            date: '2025-11-05',
            timeSlot: 'evening',
            trainerId: testTrainerId,
            trainerName: expect.any(String),
            maxCapacity: 6, // Studio constitution rule
            currentEnrollment: 0,
            availableSpots: 6,
            status: 'scheduled',
            notes: 'Perfect for newcomers to Pilates'
          }
        }
      });

      // Step 2: Verify class appears in class list
      const classListResponse = await request(app)
        .get('/api/v1/classes')
        .set('Cookie', authCookie)
        .expect(200);

      const createdClass = classListResponse.body.data.classes.find(
        cls => cls.id === classId
      );

      expect(createdClass).toBeDefined();
      expect(createdClass.name).toBe('Beginner Pilates');
      expect(createdClass.timeSlot).toBe('evening');
      expect(createdClass.maxCapacity).toBe(6);

      // Step 3: Verify class appears in trainer's schedule
      const trainerScheduleResponse = await request(app)
        .get(`/api/v1/trainers/${testTrainerId}/classes`)
        .set('Cookie', authCookie)
        .expect(200);

      const trainerClass = trainerScheduleResponse.body.data.classes.find(
        cls => cls.id === classId
      );

      expect(trainerClass).toBeDefined();
      expect(trainerClass.trainerId).toBe(testTrainerId);

      // Step 4: Verify dashboard metrics updated
      const dashboardResponse = await request(app)
        .get('/api/v1/dashboard/overview?date=2025-11-05')
        .set('Cookie', authCookie)
        .expect(200);

      const eveningClasses = dashboardResponse.body.data.todaysSchedule.eveningShift.classes;
      const dashboardClass = eveningClasses.find(cls => cls.id === classId);

      if (dashboardClass) {
        expect(dashboardClass.name).toBe('Beginner Pilates');
        expect(dashboardClass.availableSpots).toBe(6);
      }
    });

    it('should validate class creation adheres to studio constitution', async () => {
      const validClassData = {
        name: 'Constitution Test Class',
        date: '2025-11-06',
        timeSlot: 'morning',
        trainerId: testTrainerId,
        notes: 'Testing studio rules'
      };

      const classResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send(validClassData)
        .expect(201);

      testClassIds.push(classResponse.body.data.class.id);

      const createdClass = classResponse.body.data.class;

      // Studio constitution validations
      expect(createdClass.maxCapacity).toBe(6); // 6-client maximum
      expect(createdClass.timeSlot).toMatch(/^(morning|evening)$/); // Only morning/evening
      expect(createdClass.currentEnrollment).toBe(0); // Starts empty
      expect(createdClass.availableSpots).toBe(6); // All spots available initially

      // Date should be in the future
      expect(new Date(createdClass.date) >= new Date()).toBe(true);
    });

    it('should support filtering classes by date and trainer', async () => {
      // Create multiple classes for filtering tests
      const class1Data = {
        name: 'Morning Filter Test',
        date: '2025-11-07',
        timeSlot: 'morning',
        trainerId: testTrainerId
      };

      const class2Data = {
        name: 'Evening Filter Test',
        date: '2025-11-07',
        timeSlot: 'evening',
        trainerId: testTrainerId
      };

      const class1Response = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send(class1Data)
        .expect(201);

      const class2Response = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send(class2Data)
        .expect(201);

      testClassIds.push(class1Response.body.data.class.id);
      testClassIds.push(class2Response.body.data.class.id);

      // Filter by date
      const dateFilterResponse = await request(app)
        .get('/api/v1/classes?startDate=2025-11-07&endDate=2025-11-07')
        .set('Cookie', authCookie)
        .expect(200);

      const filteredClasses = dateFilterResponse.body.data.classes;
      filteredClasses.forEach(cls => {
        expect(cls.date).toBe('2025-11-07');
      });

      // Filter by trainer
      const trainerFilterResponse = await request(app)
        .get(`/api/v1/classes?trainerId=${testTrainerId}`)
        .set('Cookie', authCookie)
        .expect(200);

      trainerFilterResponse.body.data.classes.forEach(cls => {
        expect(cls.trainerId).toBe(testTrainerId);
      });

      // Filter by time slot
      const morningFilterResponse = await request(app)
        .get('/api/v1/classes?timeSlot=morning')
        .set('Cookie', authCookie)
        .expect(200);

      morningFilterResponse.body.data.classes.forEach(cls => {
        expect(cls.timeSlot).toBe('morning');
      });
    });
  });

  describe('Business Rule Enforcement - Shift Capacity (FR-012, FR-013)', () => {
    it('should prevent scheduling more than 6 classes per shift', async () => {
      const shiftDate = '2025-11-10';
      const createdClassIds = [];

      // Create 6 morning classes (maximum allowed)
      for (let i = 1; i <= 6; i++) {
        const classData = {
          name: `Morning Class ${i}`,
          date: shiftDate,
          timeSlot: 'morning',
          trainerId: testTrainerId,
          notes: `Test class ${i} for shift capacity`
        };

        const response = await request(app)
          .post('/api/v1/classes')
          .set('Cookie', authCookie)
          .send(classData)
          .expect(201);

        createdClassIds.push(response.body.data.class.id);
        testClassIds.push(response.body.data.class.id);

        expect(response.body.data.class.name).toBe(`Morning Class ${i}`);
      }

      // Attempt to create 7th class (should fail)
      const overflowClassData = {
        name: 'Overflow Morning Class',
        date: shiftDate,
        timeSlot: 'morning',
        trainerId: testTrainerId,
        notes: 'This should be rejected'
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
          message: expect.stringMatching(/shift.*capacity.*exceeded/i)
        }
      });

      // Verify the 7th class was not created
      const classListResponse = await request(app)
        .get(`/api/v1/classes?startDate=${shiftDate}&endDate=${shiftDate}&timeSlot=morning`)
        .set('Cookie', authCookie)
        .expect(200);

      expect(classListResponse.body.data.classes.length).toBe(6);
      
      // Verify no class named "Overflow Morning Class" exists
      const overflowClass = classListResponse.body.data.classes.find(
        cls => cls.name === 'Overflow Morning Class'
      );
      expect(overflowClass).toBeUndefined();

      // Evening shift should still work (different shift)
      const eveningClassData = {
        name: 'Valid Evening Class',
        date: shiftDate,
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

    it('should enforce shift capacity per trainer (independent limits)', async () => {
      // Create second trainer
      const trainer2Response = await request(app)
        .post('/api/v1/trainers')
        .set('Cookie', authCookie)
        .send({
          firstName: 'Second',
          lastName: 'Trainer',
          email: 'second.trainer@studio.com',
          phone: '555-0161',
          specializations: ['advanced'],
          hireDate: '2025-01-01'
        });

      let trainer2Id = testTrainerId;
      if (trainer2Response.status === 201) {
        trainer2Id = trainer2Response.body.data.trainer.id;
      }

      const shiftDate = '2025-11-12';

      // Fill trainer 1's morning shift (6 classes)
      for (let i = 1; i <= 6; i++) {
        const classData = {
          name: `Trainer1 Morning ${i}`,
          date: shiftDate,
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

      // Trainer 2 should still be able to create morning classes
      const trainer2ClassData = {
        name: 'Trainer2 Morning Class',
        date: shiftDate,
        timeSlot: 'morning',
        trainerId: trainer2Id
      };

      const trainer2ClassResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send(trainer2ClassData);

      if (trainer2ClassResponse.status === 201) {
        testClassIds.push(trainer2ClassResponse.body.data.class.id);
        expect(trainer2ClassResponse.body.data.class.trainerId).toBe(trainer2Id);
      }

      // But trainer 1 should be blocked from creating more
      const trainer1OverflowData = {
        name: 'Trainer1 Overflow',
        date: shiftDate,
        timeSlot: 'morning',
        trainerId: testTrainerId
      };

      const overflowResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send(trainer1OverflowData)
        .expect(400);

      expect(overflowResponse.body.error.code).toBe('BUSINESS_RULE_VIOLATION');
    });
  });

  describe('Class Calendar and Scheduling', () => {
    it('should support weekly calendar view of classes', async () => {
      // Create classes across different days and time slots
      const weekClasses = [
        { name: 'Monday Morning', date: '2025-11-03', timeSlot: 'morning' },
        { name: 'Monday Evening', date: '2025-11-03', timeSlot: 'evening' },
        { name: 'Wednesday Morning', date: '2025-11-05', timeSlot: 'morning' },
        { name: 'Friday Evening', date: '2025-11-07', timeSlot: 'evening' }
      ];

      for (const classData of weekClasses) {
        const response = await request(app)
          .post('/api/v1/classes')
          .set('Cookie', authCookie)
          .send({
            ...classData,
            trainerId: testTrainerId
          })
          .expect(201);

        testClassIds.push(response.body.data.class.id);
      }

      // Get weekly view
      const weeklyResponse = await request(app)
        .get('/api/v1/classes?startDate=2025-11-03&endDate=2025-11-09')
        .set('Cookie', authCookie)
        .expect(200);

      const weeklyClasses = weeklyResponse.body.data.classes;
      
      // Should have all created classes
      expect(weeklyClasses.length).toBeGreaterThanOrEqual(4);
      
      // Verify classes are within date range
      weeklyClasses.forEach(cls => {
        expect(cls.date >= '2025-11-03').toBe(true);
        expect(cls.date <= '2025-11-09').toBe(true);
      });

      // Verify both time slots represented
      const morningClasses = weeklyClasses.filter(cls => cls.timeSlot === 'morning');
      const eveningClasses = weeklyClasses.filter(cls => cls.timeSlot === 'evening');
      
      expect(morningClasses.length).toBeGreaterThan(0);
      expect(eveningClasses.length).toBeGreaterThan(0);
    });

    it('should handle class updates and cancellations', async () => {
      // Create class to update
      const classData = {
        name: 'Update Test Class',
        date: '2025-11-15',
        timeSlot: 'morning',
        trainerId: testTrainerId
      };

      const createResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send(classData)
        .expect(201);

      const classId = createResponse.body.data.class.id;
      testClassIds.push(classId);

      // Update class details
      const updateData = {
        name: 'Updated Class Name',
        notes: 'Class has been updated',
        status: 'scheduled'
      };

      const updateResponse = await request(app)
        .put(`/api/v1/classes/${classId}`)
        .set('Cookie', authCookie)
        .send(updateData)
        .expect(200);

      expect(updateResponse.body.data.class.name).toBe('Updated Class Name');
      expect(updateResponse.body.data.class.notes).toBe('Class has been updated');

      // Cancel class
      const cancelResponse = await request(app)
        .put(`/api/v1/classes/${classId}`)
        .set('Cookie', authCookie)
        .send({ status: 'cancelled' })
        .expect(200);

      expect(cancelResponse.body.data.class.status).toBe('cancelled');

      // Verify cancelled class appears in list with correct status
      const classResponse = await request(app)
        .get(`/api/v1/classes/${classId}`)
        .set('Cookie', authCookie)
        .expect(200);

      expect(classResponse.body.data.class.status).toBe('cancelled');
    });
  });

  describe('Integration with Dashboard and Reporting', () => {
    it('should update dashboard metrics when classes are created', async () => {
      const testDate = '2025-11-20';
      
      // Get initial dashboard state
      const initialDashboard = await request(app)
        .get(`/api/v1/dashboard/overview?date=${testDate}`)
        .set('Cookie', authCookie)
        .expect(200);

      const initialMorningClasses = initialDashboard.body.data.todaysSchedule.morningShift.totalClasses;

      // Create new morning class
      const newClassData = {
        name: 'Dashboard Integration Test',
        date: testDate,
        timeSlot: 'morning',
        trainerId: testTrainerId
      };

      const classResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send(newClassData)
        .expect(201);

      testClassIds.push(classResponse.body.data.class.id);

      // Verify dashboard updated
      const updatedDashboard = await request(app)
        .get(`/api/v1/dashboard/overview?date=${testDate}`)
        .set('Cookie', authCookie)
        .expect(200);

      const updatedMorningClasses = updatedDashboard.body.data.todaysSchedule.morningShift.totalClasses;
      expect(updatedMorningClasses).toBe(initialMorningClasses + 1);

      // Verify class appears in today's schedule
      const morningClasses = updatedDashboard.body.data.todaysSchedule.morningShift.classes;
      const newClass = morningClasses.find(cls => cls.name === 'Dashboard Integration Test');
      
      expect(newClass).toBeDefined();
      expect(newClass.availableSpots).toBe(6);
    });
  });

  describe('Error Handling and Validation', () => {
    it('should reject class creation with invalid data', async () => {
      const invalidClassData = {
        name: '', // Empty name
        date: '2020-01-01', // Past date
        timeSlot: 'afternoon', // Invalid time slot
        trainerId: 99999 // Non-existent trainer
      };

      const response = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send(invalidClassData)
        .expect(400);

      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(response.body.error.details).toBeDefined();
    });

    it('should require proper authentication for class creation', async () => {
      const classData = {
        name: 'Auth Test Class',
        date: '2025-12-01',
        timeSlot: 'morning',
        trainerId: testTrainerId
      };

      const response = await request(app)
        .post('/api/v1/classes')
        // No authentication cookie
        .send(classData)
        .expect(401);

      expect(response.body.error.code).toBe('UNAUTHORIZED');
    });
  });
});

// This integration test SHOULD FAIL until the complete class management system is implemented
// This is the expected behavior for Test-Driven Development (TDD)