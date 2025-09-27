const request = require('supertest');
const db = require('../../src/database/connection');
const { authenticate } = require('../test-helpers');

let app; try { app = require('../../src/server'); } catch { app = { listen: () => { throw new Error('Server not implemented yet'); } }; }

describe('Dashboard API Contract Tests', () => {
  let authCookie;
  beforeAll(async () => { try { authCookie = await authenticate(); } catch {} });
  afterAll(() => { if (db && typeof db.close === 'function') db.close(); });

  describe('GET /api/v1/dashboard/overview', () => {
    it('returns overview metrics structure', async () => {
      const res = await request(app)
        .get('/api/v1/dashboard/overview')
        .set('Cookie', authCookie)
        .expect('Content-Type', /json/)
        .expect(200);
      expect(res.body).toMatchObject({ success: true, data: expect.any(Object) });
    });

    it('requires auth', async () => {
      const res = await request(app)
        .get('/api/v1/dashboard/overview')
        .expect('Content-Type', /json/)
        .expect(401);
      expect(res.body).toMatchObject({ success: false, error: { code: 'UNAUTHORIZED' } });
    });
  });
});