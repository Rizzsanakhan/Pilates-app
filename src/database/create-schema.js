/**
 * Simple Database Schema Creation - Pilates Studio Management App
 * 
 * Purpose: Create basic tables for testing
 * 
 * Generated: 2025-09-27
 */

const db = require('./connection');

async function createTables() {
  try {
    console.log('📋 Creating database tables...');

    // Create trainers table
    await db.schema.createTable('trainers', (table) => {
      table.increments('id').primary();
      table.string('name').notNullable();
      table.string('email').notNullable().unique();
      table.string('password').notNullable();
      table.string('role').defaultTo('trainer');
      table.json('specializations');
      table.boolean('is_active').defaultTo(true);
      table.timestamps(true, true);
    });

    // Create clients table
    await db.schema.createTable('clients', (table) => {
      table.increments('id').primary();
      table.string('name').notNullable();
      table.string('email').notNullable().unique();
      table.string('phone');
      table.string('fitness_level');
      table.boolean('is_active').defaultTo(true);
      table.timestamps(true, true);
    });

    // Create packages table
    await db.schema.createTable('packages', (table) => {
      table.increments('id').primary();
      table.string('name').notNullable();
      table.string('type').notNullable();
      table.integer('class_count');
      table.integer('validity_period').notNullable();
      table.decimal('price', 10, 2).notNullable();
      table.json('allowed_class_types');
      table.json('allowed_levels');
      table.boolean('is_active').defaultTo(true);
      table.timestamps(true, true);
    });

    // Create classes table
    await db.schema.createTable('classes', (table) => {
      table.increments('id').primary();
      table.string('name').notNullable();
      table.string('type').notNullable();
      table.string('level').notNullable();
      table.integer('duration').notNullable();
      table.integer('max_capacity').notNullable();
      table.decimal('price', 10, 2).notNullable();
      table.integer('trainer_id').references('id').inTable('trainers');
      table.datetime('start_time').notNullable();
      table.boolean('is_active').defaultTo(true);
      table.timestamps(true, true);
    });

    // Create package_assignments table
    await db.schema.createTable('package_assignments', (table) => {
      table.increments('id').primary();
      table.integer('client_id').references('id').inTable('clients');
      table.integer('package_id').references('id').inTable('packages');
      table.datetime('purchase_date').notNullable();
      table.datetime('expiry_date').notNullable();
      table.integer('classes_remaining');
      table.boolean('is_active').defaultTo(true);
      table.timestamps(true, true);
    });

    // Create class_enrollments table
    await db.schema.createTable('class_enrollments', (table) => {
      table.increments('id').primary();
      table.integer('client_id').references('id').inTable('clients');
      table.integer('class_id').references('id').inTable('classes');
      table.integer('package_assignment_id').references('id').inTable('package_assignments');
      table.string('status').defaultTo('enrolled');
      table.datetime('enrollment_date').defaultTo(db.fn.now());
      table.timestamps(true, true);
    });

    // Create attendance table
    await db.schema.createTable('attendance', (table) => {
      table.increments('id').primary();
      table.integer('enrollment_id').references('id').inTable('class_enrollments');
      table.string('status').notNullable(); // present, absent, late, etc.
      table.datetime('check_in_time');
      table.text('notes');
      table.timestamps(true, true);
    });

    console.log('✅ All tables created successfully');
    
  } catch (error) {
    console.error('❌ Failed to create tables:', error);
    throw error;
  }
}

// Run if called directly
if (require.main === module) {
  createTables()
    .then(() => {
      console.log('🎉 Database schema setup complete');
      process.exit(0);
    })
    .catch((error) => {
      console.error('❌ Schema setup failed:', error);
      process.exit(1);
    });
}

module.exports = { createTables };