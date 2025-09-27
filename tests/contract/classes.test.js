const request = require('supertest');
const db = require('../../src/database/connection');
const { authenticate } = require('../test-helpers');

let app; try { app = require('../../src/server'); } catch { app = { listen: () => { throw new Error('Server not implemented yet'); } }; }

describe('Class Management API Contract Tests', () => {
  let authCookie;
  beforeAll(async () => { try { authCookie = await authenticate(); } catch {} });
  afterAll(() => { if (db && typeof db.close === 'function') db.close(); });

  describe('GET /api/v1/classes', () => {
    it('returns list of classes', async () => {
      const res = await request(app)
        .get('/api/v1/classes')
        .set('Cookie', authCookie)
        .expect('Content-Type', /json/)
        .expect(200);
      expect(res.body).toMatchObject({ success: true, data: { classes: expect.any(Array) } });
    });

    it('requires auth', async () => {
      const res = await request(app)
        .get('/api/v1/classes')
        .expect('Content-Type', /json/)
        .expect(401);
      expect(res.body).toMatchObject({ success: false, error: { code: 'UNAUTHORIZED' } });
    });
  });

  describe('POST /api/v1/classes', () => {
    const base = { name: 'Beginner Flow', type: 'GROUP', trainerId: 1, startTime: '2025-10-15T07:00:00.000Z', endTime: '2025-10-15T08:00:00.000Z', capacity: 8 };

    it('creates class with valid data', async () => {
      const res = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send(base)
        .expect('Content-Type', /json/)
        .expect(201);
      expect(res.body).toMatchObject({ success: true, data: { cls: { id: expect.any(Number), name: base.name } } });
    });

    it('rejects invalid duration', async () => {
      const res = await request(app)
        .post('/api/v1/classes')
        .set('Cookie', authCookie)
        .send({ ...base, endTime: '2025-10-15T08:30:00.000Z', name: 'Bad Duration' })
        .expect('Content-Type', /json/)
        .expect(400);
      expect(res.body).toMatchObject({ success: false, error: { code: expect.stringMatching(/INVALID_DURATION|VALIDATION_ERROR/) } });
    });
  });
});