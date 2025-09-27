const request = require('supertest');
const db = require('../../src/database/connection');
const { authenticate } = require('../test-helpers');

let app; try { app = require('../../src/server'); } catch { app = { listen: () => { throw new Error('Server not implemented yet'); } }; }

describe('Attendance API Contract Tests', () => {
  let authCookie;
  beforeAll(async () => { try { authCookie = await authenticate(); } catch {} });
  afterAll(() => { if (db && typeof db.close === 'function') db.close(); });

  describe('POST /api/v1/classes/:id/attendance/bulk', () => {
    it('records attendance in bulk with valid payload', async () => {
      const res = await request(app)
        .post('/api/v1/classes/1/attendance/bulk')
        .set('Cookie', authCookie)
        .send([{ clientId: 1, status: 'present' }])
        .expect('Content-Type', /json/)
        .expect(200);
      expect(res.body).toMatchObject({ success: true });
    });

    it('requires auth', async () => {
      const res = await request(app)
        .post('/api/v1/classes/1/attendance/bulk')
        .send([{ clientId: 1, status: 'present' }])
        .expect('Content-Type', /json/)
        .expect(401);
      expect(res.body).toMatchObject({ success: false, error: { code: 'UNAUTHORIZED' } });
    });

    it('rejects invalid status', async () => {
      const res = await request(app)
        .post('/api/v1/classes/1/attendance/bulk')
        .set('Cookie', authCookie)
        .send([{ clientId: 1, status: 'WRONG' }])
        .expect('Content-Type', /json/)
        .expect(400);
      expect(res.body).toMatchObject({ success: false, error: { code: 'VALIDATION_ERROR' } });
    });
  });
});

// Expected to fail until attendance bulk endpoint implemented