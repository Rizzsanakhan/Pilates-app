const fs = require('fs');
const path = require('path');
const db = require('./connection');

// Naive SQL splitter: split on semicolon followed by newline.
function splitSql(sql) {
  return sql
    .split(/;\s*\n/) // semicolon + line break
    .map(s => s.trim())
    .filter(s => s && !s.startsWith('--'));
}

async function applySqlFile(filePath) {
  const sql = fs.readFileSync(filePath, 'utf8');
  const statements = splitSql(sql);
  for (const stmt of statements) {
    try {
      await db.raw(stmt);
    } catch (e) {
      // Ignore idempotent / already exists errors
      if (!/already exists|duplicate/i.test(e.message)) {
        throw e;
      }
    }
  }
}

async function runMigrations() {
  const migrationsDir = path.join(__dirname, 'migrations');
  if (!fs.existsSync(migrationsDir)) return;
  const files = fs.readdirSync(migrationsDir)
    .filter(f => f.match(/\.sql$/))
    .sort();
  for (const f of files) {
    const full = path.join(migrationsDir, f);
    await applySqlFile(full);
  }
}

module.exports = { runMigrations };
