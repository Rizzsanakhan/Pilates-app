// backend/tests/test-helpers.js
const request = require('supertest');
const app = require('../src/server');

/**
 * Authenticates a user and returns the session cookie.
 * @param {string} email - The user's email.
 * @param {string} password - The user's password.
 * @returns {Promise<string>} The authentication cookie.
 */
async function authenticate(email = 'sarah@studio.com', password = 'password123') {
  // Await server bootstrap readiness if exposed
  if (app && app.ready) {
    await app.ready; // Fail fast if bootstrap failed
  }

  const response = await request(app)
    .post('/api/v1/trainers/auth/login')
    .send({ email, password });

  if (response.statusCode !== 200) {
    throw new Error(`Authentication failed for ${email} with status ${response.statusCode}: ${JSON.stringify(response.body)}`);
  }

  const cookies = response.headers['set-cookie'];
  if (!cookies) {
    throw new Error('No cookie was set during authentication.');
  }
  
  const sessionCookie = cookies.find(cookie => cookie.startsWith('connect.sid'));
  if (!sessionCookie) {
    throw new Error('connect.sid cookie not found in response.');
  }

  return sessionCookie;
}

module.exports = { authenticate };
