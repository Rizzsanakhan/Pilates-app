const knex = require('knex');
const path = require('path');

const isTest = process.env.NODE_ENV === 'test';
const db = knex({
  client: 'sqlite3',
  connection: isTest
    ? { filename: ':memory:' }
    : { filename: path.resolve(__dirname, '../../database.sqlite') },
  useNullAsDefault: true,
  pool: {
    afterCreate: (conn, done) => {
      // Enable FK constraints for each connection
      conn.run('PRAGMA foreign_keys = ON;', (err) => {
        done(err, conn);
      });
    }
  }
});

module.exports = db;