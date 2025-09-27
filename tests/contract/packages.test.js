const request = require('supertest');
const db = require('../../src/database/connection');
const { authenticate } = require('../test-helpers');

let app; try { app = require('../../src/server'); } catch { app = { listen: () => { throw new Error('Server not implemented yet'); } }; }

describe('Package Management API Contract Tests', () => {
  let authCookie;
  beforeAll(async () => { try { authCookie = await authenticate(); } catch {} });
  afterAll(() => { if (db && typeof db.close === 'function') db.close(); });

  describe('GET /api/v1/packages', () => {
    it('returns list of packages', async () => {
      const res = await request(app)
        .get('/api/v1/packages')
        .set('Cookie', authCookie)
        .expect('Content-Type', /json/)
        .expect(200);
      expect(res.body).toMatchObject({ success: true, data: { packages: expect.any(Array) } });
    });

    it('requires auth', async () => {
      const res = await request(app)
        .get('/api/v1/packages')
        .expect('Content-Type', /json/)
        .expect(401);
      expect(res.body).toMatchObject({ success: false, error: { code: 'UNAUTHORIZED' } });
    });
  });
});

// Expected to fail until packages endpoint implemented