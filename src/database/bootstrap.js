const db = require('./connection');
const bcrypt = require('bcryptjs');
const { runMigrations } = require('./migrateRunner');

let initPromise;

async function init(options = {}) {
  if (initPromise) return initPromise; // singleton
  initPromise = (async () => {
    // Run full SQL migrations
    await runMigrations();

    // Verify critical tables
    const hasTrainers = await db.schema.hasTable('trainers');
    if (!hasTrainers) throw new Error('Migration failure: trainers table missing');

    if (options.seed !== false) {
      // Deterministic test trainer
      const TEST_EMAIL = process.env.TEST_TRAINER_EMAIL || 'sarah@studio.com';
      const TEST_PASSWORD = process.env.TEST_TRAINER_PASSWORD || 'password123';
      const existing = await db('trainers').whereRaw('LOWER(email)=LOWER(?)', [TEST_EMAIL]).first();
      if (!existing) {
        const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);
        await db('trainers').insert({
          firstName: 'Sarah',
          lastName: 'Test',
          email: TEST_EMAIL,
          passwordHash,
          role: 'trainer',
          isActive: 1,
          hireDate: new Date().toISOString().split('T')[0]
        });
        if (process.env.NODE_ENV !== 'test') {
          console.log('✅ Seeded test trainer %s', TEST_EMAIL);
        }
      }
    }
  })();
  return initPromise;
}

module.exports = { init };
