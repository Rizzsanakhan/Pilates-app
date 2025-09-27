const request = require('supertest');
const db = require('../../src/database/connection');

// Mock app - will fail until server is implemented
const mockApp = {
  listen: () => { throw new Error('Server not implemented yet'); },
};

describe('Integration Test: Trainer Login and Attendance Marking (Scenarios 5 & 6)', () => {
  let app;
  let ownerAuthCookie;
  let trainerAuthCookie;
  let testTrainerId;
  let testClassId;
  let testClientIds = [];
  let testEnrollmentIds = [];

  beforeAll(async () => {
    try {
      app = require('../../src/server');
      
      // Authenticate as owner for setup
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
          firstName: 'Test',
          lastName: 'AttendanceTrainer',
          email: 'trainer.attendance@studio.com',
          phone: '555-0170',
          specializations: ['beginner', 'intermediate'],
          hireDate: '2025-01-01',
          password: 'trainerpass123' // For login
        });
      
      if (trainerResponse.status === 201) {
        testTrainerId = trainerResponse.body.data.trainer.id;
      }

      // Create test class for attendance marking
      const todayDate = new Date().toISOString().split('T')[0];
      const classResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', ownerAuthCookie)
        .send({
          name: 'Morning Pilates Attendance Test',
          date: todayDate,
          timeSlot: 'morning',
          trainerId: testTrainerId,
          notes: 'Test class for attendance marking'
        });
      
      if (classResponse.status === 201) {
        testClassId = classResponse.body.data.class.id;
      }

      // Create and enroll test clients
      const clientNames = [
        { firstName: 'Sarah', lastName: 'Johnson', email: 'sarah.attendance@email.com' },
        { firstName: 'Mike', lastName: 'Smith', email: 'mike.attendance@email.com' },
        { firstName: 'Lisa', lastName: 'Brown', email: 'lisa.attendance@email.com' }
      ];

      for (const clientData of clientNames) {
        // Create client
        const clientResponse = await request(app)
          .post('/api/v1/clients')
          .set('Cookie', ownerAuthCookie)
          .send({
            ...clientData,
            phone: `555-017${testClientIds.length}`,
            packageId: 1
          });

        if (clientResponse.status === 201) {
          const clientId = clientResponse.body.data.client.id;
          testClientIds.push(clientId);

          // Enroll client in the test class
          const enrollmentResponse = await request(app)
            .post(`/api/v1/classes/${testClassId}/enroll`)
            .set('Cookie', ownerAuthCookie)
            .send({ clientId: clientId });

          if (enrollmentResponse.status === 201) {
            testEnrollmentIds.push(enrollmentResponse.body.data.enrollment.id);
          }
        }
      }

      // Authenticate as trainer
      const trainerLoginResponse = await request(app)
        .post('/api/v1/trainers/auth/login')
        .send({
          email: 'trainer.attendance@studio.com',
          password: 'trainerpass123'
        });
      
      if (trainerLoginResponse.status === 200) {
        trainerAuthCookie = trainerLoginResponse.headers['set-cookie'];
      }

    } catch (error) {
      app = mockApp;
    }
  });

  afterAll(async () => {
    // Cleanup test data
    if (db) {
      try {
        // Clean up attendance records
        await db.prepare('DELETE FROM attendance WHERE class_id = ?').run(testClassId);
        
        // Clean up enrollments
        for (const enrollmentId of testEnrollmentIds) {
          await db.prepare('DELETE FROM enrollments WHERE id = ?').run(enrollmentId);
        }
        
        // Clean up class
        if (testClassId) {
          await db.prepare('DELETE FROM classes WHERE id = ?').run(testClassId);
        }
        
        // Clean up clients
        for (const clientId of testClientIds) {
          await db.prepare('DELETE FROM package_assignments WHERE client_id = ?').run(clientId);
          await db.prepare('DELETE FROM clients WHERE id = ?').run(clientId);
        }
        
        // Clean up trainer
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

  describe('Trainer Login and Schedule View (FR-020, FR-023, FR-024)', () => {
    it('should allow trainer to login and see their weekly scheduled classes', async () => {
      // Step 1: Trainer login
      const loginResponse = await request(app)
        .post('/api/v1/trainers/auth/login')
        .send({
          email: 'trainer.attendance@studio.com',
          password: 'trainerpass123'
        })
        .expect('Content-Type', /json/)
        .expect(200);

      expect(loginResponse.body).toMatchObject({
        success: true,
        data: {
          user: {
            id: testTrainerId,
            email: 'trainer.attendance@studio.com',
            role: 'trainer',
            firstName: 'Test',
            lastName: 'AttendanceTrainer'
          }
        }
      });

      const trainerCookie = loginResponse.headers['set-cookie'];

      // Step 2: Get trainer profile with authentication
      const profileResponse = await request(app)
        .get('/api/v1/auth/profile')
        .set('Cookie', trainerCookie)
        .expect('Content-Type', /json/)
        .expect(200);

      expect(profileResponse.body.data.user.role).toBe('trainer');
      expect(profileResponse.body.data.user.id).toBe(testTrainerId);

      // Step 3: View trainer's scheduled classes
      const scheduleResponse = await request(app)
        .get(`/api/v1/trainers/${testTrainerId}/classes`)
        .set('Cookie', trainerCookie)
        .expect('Content-Type', /json/)
        .expect(200);

      expect(scheduleResponse.body).toMatchObject({
        success: true,
        data: {
          classes: expect.any(Array),
          trainer: expect.objectContaining({
            id: testTrainerId,
            firstName: 'Test',
            lastName: 'AttendanceTrainer'
          })
        }
      });

      // Verify trainer sees only their classes
      scheduleResponse.body.data.classes.forEach(classItem => {
        expect(classItem.trainerId).toBe(testTrainerId);
        expect(classItem).toMatchObject({
          id: expect.any(Number),
          name: expect.any(String),
          date: expect.any(String),
          timeSlot: expect.stringMatching(/^(morning|evening)$/),
          currentEnrollment: expect.any(Number),
          maxCapacity: 6,
          status: expect.stringMatching(/^(scheduled|cancelled|completed)$/)
        });
      });

      // Should find our test class in the schedule
      const testClass = scheduleResponse.body.data.classes.find(
        cls => cls.id === testClassId
      );
      
      expect(testClass).toBeDefined();
      expect(testClass.name).toBe('Morning Pilates Attendance Test');
      expect(testClass.currentEnrollment).toBe(testClientIds.length);
    });

    it('should restrict trainer access to only their own classes', async () => {
      // Create another trainer and class
      const otherTrainerResponse = await request(app)
        .post('/api/v1/trainers')
        .set('Cookie', ownerAuthCookie)
        .send({
          firstName: 'Other',
          lastName: 'Trainer',
          email: 'other.trainer@studio.com',
          phone: '555-0180',
          specializations: ['advanced'],
          hireDate: '2025-01-01'
        });

      if (otherTrainerResponse.status === 201) {
        const otherTrainerId = otherTrainerResponse.body.data.trainer.id;

        const otherClassResponse = await request(app)
          .post('/api/v1/classes')
          .set('Cookie', ownerAuthCookie)
          .send({
            name: 'Other Trainers Class',
            date: new Date().toISOString().split('T')[0],
            timeSlot: 'evening',
            trainerId: otherTrainerId
          });

        if (otherClassResponse.status === 201) {
          // Test trainer should not see other trainer's classes in their schedule
          const scheduleResponse = await request(app)
            .get(`/api/v1/trainers/${testTrainerId}/classes`)
            .set('Cookie', trainerAuthCookie)
            .expect(200);

          const otherTrainerClass = scheduleResponse.body.data.classes.find(
            cls => cls.trainerId === otherTrainerId
          );

          expect(otherTrainerClass).toBeUndefined();

          // Test trainer should not be able to access other trainer's classes directly
          const unauthorizedResponse = await request(app)
            .get(`/api/v1/trainers/${otherTrainerId}/classes`)
            .set('Cookie', trainerAuthCookie)
            .expect(403);

          expect(unauthorizedResponse.body.error.code).toBe('FORBIDDEN');
        }
      }
    });
  });

  describe('Attendance Marking Flow (FR-021, FR-022, FR-025)', () => {
    it('should allow trainer to mark attendance for their class', async () => {
      const todayDate = new Date().toISOString().split('T')[0];

      // Step 1: Get attendance marking interface data
      const attendanceDataResponse = await request(app)
        .get(`/api/v1/trainers/${testTrainerId}/classes/${testClassId}/attendance?date=${todayDate}`)
        .set('Cookie', trainerAuthCookie)
        .expect('Content-Type', /json/)
        .expect(200);

      expect(attendanceDataResponse.body).toMatchObject({
        success: true,
        data: {
          class: {
            id: testClassId,
            name: 'Morning Pilates Attendance Test',
            date: todayDate,
            timeSlot: 'morning',
            trainerId: testTrainerId
          },
          enrolledClients: expect.any(Array)
        }
      });

      // Verify enrolled clients list
      const enrolledClients = attendanceDataResponse.body.data.enrolledClients;
      expect(enrolledClients.length).toBe(testClientIds.length);
      
      enrolledClients.forEach(client => {
        expect(client).toMatchObject({
          clientId: expect.any(Number),
          enrollmentId: expect.any(Number),
          firstName: expect.any(String),
          lastName: expect.any(String),
          healthConsiderations: expect.any(String)
        });
        
        expect(testClientIds).toContain(client.clientId);
      });

      // Step 2: Mark attendance for each client
      const attendanceRecords = [
        { 
          clientId: testClientIds[0], 
          enrollmentId: testEnrollmentIds[0], 
          status: 'present' 
        },
        { 
          clientId: testClientIds[1], 
          enrollmentId: testEnrollmentIds[1], 
          status: 'late', 
          notes: 'Arrived 10 minutes late' 
        },
        { 
          clientId: testClientIds[2], 
          enrollmentId: testEnrollmentIds[2], 
          status: 'absent' 
        }
      ];

      const attendanceSubmissionResponse = await request(app)
        .post(`/api/v1/trainers/${testTrainerId}/classes/${testClassId}/attendance`)
        .set('Cookie', trainerAuthCookie)
        .send({
          attendanceDate: todayDate,
          attendanceRecords: attendanceRecords
        })
        .expect('Content-Type', /json/)
        .expect(200);

      // Step 3: Verify attendance was recorded successfully
      expect(attendanceSubmissionResponse.body).toMatchObject({
        success: true,
        data: {
          attendanceSummary: {
            totalStudents: 3,
            present: 1,
            late: 1,
            absent: 1,
            attendanceRate: expect.any(Number)
          }
        },
        message: expect.stringMatching(/attendance recorded/i)
      });

      // Validate attendance rate calculation
      const summary = attendanceSubmissionResponse.body.data.attendanceSummary;
      const expectedAttendanceRate = Math.round(((summary.present + summary.late) / summary.totalStudents) * 100);
      expect(summary.attendanceRate).toBeCloseTo(expectedAttendanceRate, 0);

      // Step 4: Verify attendance can be retrieved later
      const retrieveAttendanceResponse = await request(app)
        .get(`/api/v1/trainers/${testTrainerId}/classes/${testClassId}/attendance?date=${todayDate}`)
        .set('Cookie', trainerAuthCookie)
        .expect(200);

      expect(retrieveAttendanceResponse.body.data.attendanceRecords).toBeDefined();
      expect(retrieveAttendanceResponse.body.data.attendanceRecords.length).toBe(3);
    });

    it('should update client package usage when attendance is marked', async () => {
      const todayDate = new Date().toISOString().split('T')[0];

      // Get initial package state for first client
      const initialClientResponse = await request(app)
        .get(`/api/v1/clients/${testClientIds[0]}`)
        .set('Cookie', ownerAuthCookie)
        .expect(200);

      const initialPackage = initialClientResponse.body.data.packages[0];
      const initialSessionsUsed = initialPackage.sessionsUsed;
      const initialSessionsRemaining = initialPackage.sessionsRemaining;

      // Mark attendance (client present)
      await request(app)
        .post(`/api/v1/trainers/${testTrainerId}/classes/${testClassId}/attendance`)
        .set('Cookie', trainerAuthCookie)
        .send({
          attendanceDate: todayDate,
          attendanceRecords: [
            { 
              clientId: testClientIds[0], 
              enrollmentId: testEnrollmentIds[0], 
              status: 'present' 
            }
          ]
        })
        .expect(200);

      // Verify package usage updated
      const updatedClientResponse = await request(app)
        .get(`/api/v1/clients/${testClientIds[0]}`)
        .set('Cookie', ownerAuthCookie)
        .expect(200);

      const updatedPackage = updatedClientResponse.body.data.packages[0];
      expect(updatedPackage.sessionsUsed).toBe(initialSessionsUsed + 1);
      expect(updatedPackage.sessionsRemaining).toBe(initialSessionsRemaining - 1);

      // Absent clients should not have package usage updated
      const absentClientResponse = await request(app)
        .get(`/api/v1/clients/${testClientIds[2]}`)
        .set('Cookie', ownerAuthCookie)
        .expect(200);

      const absentClientPackage = absentClientResponse.body.data.packages[0];
      // Sessions should remain unchanged for absent client
      expect(absentClientPackage.sessionsUsed).toBeLessThanOrEqual(initialSessionsUsed);
    });

    it('should handle attendance marking edge cases', async () => {
      const todayDate = new Date().toISOString().split('T')[0];

      // Test duplicate attendance marking (should update, not duplicate)
      const duplicateAttendanceResponse = await request(app)
        .post(`/api/v1/trainers/${testTrainerId}/classes/${testClassId}/attendance`)
        .set('Cookie', trainerAuthCookie)
        .send({
          attendanceDate: todayDate,
          attendanceRecords: [
            { 
              clientId: testClientIds[0], 
              enrollmentId: testEnrollmentIds[0], 
              status: 'absent' // Changed from present to absent
            }
          ]
        })
        .expect(200);

      expect(duplicateAttendanceResponse.body.success).toBe(true);

      // Test invalid client ID
      const invalidClientResponse = await request(app)
        .post(`/api/v1/trainers/${testTrainerId}/classes/${testClassId}/attendance`)
        .set('Cookie', trainerAuthCookie)
        .send({
          attendanceDate: todayDate,
          attendanceRecords: [
            { 
              clientId: 99999, 
              enrollmentId: testEnrollmentIds[0], 
              status: 'present' 
            }
          ]
        })
        .expect(400);

      expect(invalidClientResponse.body.error.code).toBe('VALIDATION_ERROR');

      // Test unauthorized class access
      const unauthorizedResponse = await request(app)
        .post(`/api/v1/trainers/999/classes/${testClassId}/attendance`)
        .set('Cookie', trainerAuthCookie)
        .send({
          attendanceDate: todayDate,
          attendanceRecords: []
        })
        .expect(403);

      expect(unauthorizedResponse.body.error.code).toBe('FORBIDDEN');
    });

    it('should integrate attendance data with dashboard metrics', async () => {
      const todayDate = new Date().toISOString().split('T')[0];

      // Mark attendance for all clients
      await request(app)
        .post(`/api/v1/trainers/${testTrainerId}/classes/${testClassId}/attendance`)
        .set('Cookie', trainerAuthCookie)
        .send({
          attendanceDate: todayDate,
          attendanceRecords: [
            { clientId: testClientIds[0], enrollmentId: testEnrollmentIds[0], status: 'present' },
            { clientId: testClientIds[1], enrollmentId: testEnrollmentIds[1], status: 'present' },
            { clientId: testClientIds[2], enrollmentId: testEnrollmentIds[2], status: 'absent' }
          ]
        })
        .expect(200);

      // Check dashboard attendance report reflects the marked attendance
      const attendanceReportResponse = await request(app)
        .get(`/api/v1/dashboard/attendance-report?startDate=${todayDate}&endDate=${todayDate}`)
        .set('Cookie', ownerAuthCookie)
        .expect(200);

      const summary = attendanceReportResponse.body.data.summary;
      
      // Should include our attendance data
      expect(summary.totalEnrollments).toBeGreaterThanOrEqual(3);
      expect(summary.totalAttended).toBeGreaterThanOrEqual(2);
      expect(summary.attendanceRate).toBeGreaterThan(0);
      expect(summary.attendanceRate).toBeLessThanOrEqual(100);

      // Check trainer performance includes our trainer
      const trainerPerformance = attendanceReportResponse.body.data.trainerPerformance;
      const ourTrainerStats = trainerPerformance.find(t => t.trainerId === testTrainerId);
      
      if (ourTrainerStats) {
        expect(ourTrainerStats.classesCompleted).toBeGreaterThanOrEqual(1);
        expect(ourTrainerStats.totalEnrollments).toBeGreaterThanOrEqual(3);
        expect(ourTrainerStats.attendanceRate).toBeGreaterThan(0);
      }
    });
  });

  describe('Trainer Dashboard and Class Management', () => {
    it('should show completed classes in trainer schedule', async () => {
      const todayDate = new Date().toISOString().split('T')[0];

      // Mark class as completed by marking attendance
      await request(app)
        .post(`/api/v1/trainers/${testTrainerId}/classes/${testClassId}/attendance`)
        .set('Cookie', trainerAuthCookie)
        .send({
          attendanceDate: todayDate,
          attendanceRecords: [
            { clientId: testClientIds[0], enrollmentId: testEnrollmentIds[0], status: 'present' }
          ]
        })
        .expect(200);

      // Update class status to completed
      await request(app)
        .put(`/api/v1/classes/${testClassId}`)
        .set('Cookie', ownerAuthCookie)
        .send({ status: 'completed' })
        .expect(200);

      // Verify trainer can see completed class in their history
      const scheduleResponse = await request(app)
        .get(`/api/v1/trainers/${testTrainerId}/classes?status=completed`)
        .set('Cookie', trainerAuthCookie)
        .expect(200);

      const completedClass = scheduleResponse.body.data.classes.find(
        cls => cls.id === testClassId
      );

      expect(completedClass).toBeDefined();
      expect(completedClass.status).toBe('completed');
    });

    it('should validate trainer can only mark attendance for their own classes', async () => {
      // Try to mark attendance for a class not assigned to this trainer
      const otherClassResponse = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', ownerAuthCookie)
        .send({
          name: 'Other Trainers Class',
          date: new Date().toISOString().split('T')[0],
          timeSlot: 'evening',
          trainerId: 1 // Different trainer
        });

      if (otherClassResponse.status === 201) {
        const otherClassId = otherClassResponse.body.data.class.id;

        const unauthorizedAttendanceResponse = await request(app)
          .post(`/api/v1/trainers/${testTrainerId}/classes/${otherClassId}/attendance`)
          .set('Cookie', trainerAuthCookie)
          .send({
            attendanceDate: new Date().toISOString().split('T')[0],
            attendanceRecords: []
          })
          .expect(403);

        expect(unauthorizedAttendanceResponse.body.error.code).toBe('FORBIDDEN');
      }
    });

    it('should require proper authentication for all trainer operations', async () => {
      // Test without authentication
      const noAuthResponse = await request(app)
        .get(`/api/v1/trainers/${testTrainerId}/classes`)
        .expect(401);

      expect(noAuthResponse.body.error.code).toBe('UNAUTHORIZED');

      // Test with owner authentication (should work)
      const ownerAccessResponse = await request(app)
        .get(`/api/v1/trainers/${testTrainerId}/classes`)
        .set('Cookie', ownerAuthCookie)
        .expect(200);

      expect(ownerAccessResponse.body.success).toBe(true);
    });
  });
});

// This integration test SHOULD FAIL until the complete trainer attendance system is implemented
// This is the expected behavior for Test-Driven Development (TDD)