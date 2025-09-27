const request = require('supertest');
const db = require('../../src/database/connection');
const { authenticate } = require('../test-helpers');

let app;
try { app = require('../../src/server'); } catch (e) { app = { listen: () => { throw new Error('Server not implemented yet'); } }; }

describe('Client Management API Contract Tests', () => {
  let authCookie;

  beforeAll(async () => {
    try {
      authCookie = await authenticate();
    } catch (e) {
      // swallow for early red phase
    }
  });

  afterAll(() => { if (db && typeof db.close === 'function') db.close(); });

  describe('GET /api/v1/clients (list & search)', () => {
    it('should return paginated list of clients', async () => {
      const response = await request(app)
        .get('/api/v1/clients')
        .set('Cookie', authCookie)
        .expect('Content-Type', /json/)
        .expect(200);

      expect(response.body).toMatchObject({ success: true, data: { clients: expect.any(Array) }, meta: { page: expect.any(Number) } });
      if (response.body.data.clients.length > 0) {
        expect(response.body.data.clients[0]).toMatchObject({ id: expect.any(Number), firstName: expect.any(String), lastName: expect.any(String) });
      }
    });

    it('should support search by client name', async () => {
      const response = await request(app)
        .get('/api/v1/clients?search=Johnson')
        .set('Cookie', authCookie)
        .expect('Content-Type', /json/)
        .expect(200);
      expect(response.body.success).toBe(true);
    });

    it('should require authentication', async () => {
      const response = await request(app)
        .get('/api/v1/clients')
        .expect('Content-Type', /json/)
        .expect(401);
      expect(response.body).toMatchObject({ success: false, error: { code: 'UNAUTHORIZED' } });
    });
  });

  describe('POST /api/v1/clients (create client)', () => {
    const validClientData = { firstName: 'Sarah', lastName: 'Johnson', email: 'unique-client@example.com', packageId: 1 };

    it('should create new client with valid data', async () => {
      const response = await request(app)
        .post('/api/v1/clients')
        .set('Cookie', authCookie)
        .send(validClientData)
        .expect('Content-Type', /json/)
        .expect(201);
      expect(response.body).toMatchObject({ success: true, data: { client: { id: expect.any(Number), email: validClientData.email } } });
    });

    it('should reject client with missing required fields', async () => {
      const response = await request(app)
        .post('/api/v1/clients')
        .set('Cookie', authCookie)
        .send({ firstName: 'Jane' })
        .expect('Content-Type', /json/)
        .expect(400);
      expect(response.body).toMatchObject({ success: false, error: { code: 'VALIDATION_ERROR' } });
    });

    it('should reject client with invalid email format', async () => {
      const response = await request(app)
        .post('/api/v1/clients')
        .set('Cookie', authCookie)
        .send({ ...validClientData, email: 'bad-email' })
        .expect(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });
  });
});