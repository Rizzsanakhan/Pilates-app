const request = require('supertest');
const db = require('../../src/database/connection');
const { authenticate } = require('../test-helpers');

let app; try { app = require('../../src/server'); } catch { app = { listen: () => { throw new Error('Server not implemented yet'); } }; }

describe('Trainer Management API Contract Tests', () => {
  let authCookie;
  beforeAll(async () => { try { authCookie = await authenticate(); } catch {} });
  afterAll(() => { if (db && typeof db.close === 'function') db.close(); });

  describe('GET /api/v1/trainers', () => {
    it('returns list of trainers', async () => {
      const res = await request(app)
        .get('/api/v1/trainers')
        .set('Cookie', authCookie)
        .expect('Content-Type', /json/)
        .expect(200);
      expect(res.body).toMatchObject({ success: true, data: { trainers: expect.any(Array) } });
    });

    it('requires auth', async () => {
      const res = await request(app)
        .get('/api/v1/trainers')
        .expect('Content-Type', /json/)
        .expect(401);
      expect(res.body).toMatchObject({ success: false, error: { code: 'UNAUTHORIZED' } });
    });
  });

  describe('POST /api/v1/trainers', () => {
    const base = { firstName: 'Jane', lastName: 'Smith', email: 'jane.smith.unique@example.com' };
    it('creates trainer with minimal valid data', async () => {
      const res = await request(app)
        .post('/api/v1/trainers')
        .set('Cookie', authCookie)
        .send(base)
        .expect('Content-Type', /json/)
        .expect(201);
      expect(res.body).toMatchObject({ success: true, data: { trainer: { id: expect.any(Number), email: base.email } } });
    });

    it('rejects invalid email', async () => {
      const res = await request(app)
        .post('/api/v1/trainers')
        .set('Cookie', authCookie)
        .send({ ...base, email: 'bad-email', firstName: 'Bad' })
        .expect(400);
      expect(res.body).toMatchObject({ success: false, error: { code: 'VALIDATION_ERROR' } });
    });
  });
});