const request = require('supertest');
const db = require('../../src/database/connection');
const { authenticate } = require('../test-helpers');

let app;
try {
  app = require('../../src/server');
} catch (e) {
  app = { listen: () => { throw new Error('Server not implemented yet'); } }; // fallback
}

describe('Authentication API Contract Tests', () => {
  afterAll(() => { if (db && typeof db.close === 'function') db.close(); });

  describe('POST /api/v1/trainers/auth/login', () => {
    it('should accept valid login credentials and return trainer data', async () => {
      const response = await request(app)
        .post('/api/v1/trainers/auth/login')
        .send({ email: 'sarah@studio.com', password: 'password123' })
        .expect('Content-Type', /json/)
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: { trainer: { id: expect.any(Number), firstName: expect.any(String), lastName: expect.any(String), email: expect.any(String) } }
      });
      expect(response.body.data.trainer.passwordHash).toBeUndefined();
    });

    it('should return 401 for invalid credentials', async () => {
      const response = await request(app)
        .post('/api/v1/trainers/auth/login')
        .send({ email: 'sarah@studio.com', password: 'wrongPassword' })
        .expect('Content-Type', /json/)
        .expect(401);
      expect(response.body).toMatchObject({ success: false, error: { code: 'INVALID_CREDENTIALS' } });
    });

    it('should return 400 for missing required fields', async () => {
      const response = await request(app)
        .post('/api/v1/trainers/auth/login')
        .send({ email: 'sarah@studio.com' })
        .expect('Content-Type', /json/)
        .expect(400);
      expect(response.body).toMatchObject({ success: false, error: { code: 'VALIDATION_ERROR' } });
    });

    it('should return 400 for invalid email format', async () => {
      const response = await request(app)
        .post('/api/v1/trainers/auth/login')
        .send({ email: 'not-an-email', password: 'password123' })
        .expect('Content-Type', /json/)
        .expect(400);
      expect(response.body).toMatchObject({ success: false, error: { code: 'VALIDATION_ERROR' } });
    });

    it('should create session cookie on successful login', async () => {
      const response = await request(app)
        .post('/api/v1/trainers/auth/login')
        .send({ email: 'sarah@studio.com', password: 'password123' })
        .expect(200);
      const setCookieHeader = response.headers['set-cookie'];
      expect(setCookieHeader).toBeDefined();
      expect(setCookieHeader.some(c => c.includes('connect.sid'))).toBe(true);
    });
  });

  describe('POST /api/v1/auth/logout', () => {
    it('should logout user and destroy session', async () => {
      const cookie = await authenticate();
      const logoutResponse = await request(app)
        .post('/api/v1/auth/logout')
        .set('Cookie', cookie)
        .expect('Content-Type', /json/)
        .expect(200);
      expect(logoutResponse.body).toMatchObject({ success: true });
    });

    it('should handle logout when not logged in', async () => {
      const response = await request(app)
        .post('/api/v1/auth/logout')
        .expect('Content-Type', /json/)
        .expect(200);
      expect(response.body).toMatchObject({ success: true });
    });
  });

  describe('GET /api/v1/auth/profile', () => {
    it('should return current user profile when authenticated', async () => {
      const cookie = await authenticate();
      const profileResponse = await request(app)
        .get('/api/v1/auth/profile')
        .set('Cookie', cookie)
        .expect('Content-Type', /json/)
        .expect(200);
      expect(profileResponse.body).toMatchObject({ success: true, data: { trainer: { id: expect.any(Number) } } });
      expect(profileResponse.body.data.trainer.passwordHash).toBeUndefined();
    });

    it('should return 401 when not authenticated', async () => {
      const response = await request(app)
        .get('/api/v1/auth/profile')
        .expect('Content-Type', /json/)
        .expect(401);
      expect(response.body).toMatchObject({ success: false, error: { code: 'UNAUTHORIZED' } });
    });

    it('should return 401 when session is invalid', async () => {
      const response = await request(app)
        .get('/api/v1/auth/profile')
        .set('Cookie', ['connect.sid=invalid-session-id'])
        .expect('Content-Type', /json/)
        .expect(401);
      expect(response.body).toMatchObject({ success: false, error: { code: 'UNAUTHORIZED' } });
    });
  });
});

// Tests expected to fail until implementation is complete