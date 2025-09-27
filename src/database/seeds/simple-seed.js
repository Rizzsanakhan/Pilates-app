/**
 * Simple Database Seeding Script - Pilates Studio Management App
 * 
 * Purpose: Populate database with basic test data
 * Usage: node backend/src/database/seeds/simple-seed.js
 * 
 * Generated: 2025-09-27
 */

const db = require('../connection');
const bcrypt = require('bcryptjs');

async function seedDatabase() {
  try {
    console.log('🌱 Starting database seeding...');

    // Clear existing data
    await db('attendance').del();
    await db('class_enrollments').del();
    await db('classes').del();
    await db('package_assignments').del();
    await db('packages').del();
    await db('clients').del();
    await db('trainers').del();

    // Create trainers
    console.log('👩‍🏫 Creating trainers...');
    const hashedPassword = await bcrypt.hash('password123', 10);
    
    const trainers = await db('trainers').insert([
      {
        name: 'Sarah Johnson',
        email: 'sarah@studio.com',
        password: hashedPassword,
        role: 'manager',
        specializations: JSON.stringify(['mat_pilates', 'reformer']),
        is_active: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        name: 'Mike Chen',
        email: 'mike@studio.com',
        password: hashedPassword,
        role: 'trainer',
        specializations: JSON.stringify(['reformer', 'cadillac']),
        is_active: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    ]).returning('id');

    console.log(`✅ Created ${trainers.length} trainers`);

    // Create packages
    console.log('📦 Creating packages...');
    const packages = await db('packages').insert([
      {
        name: '10 Class Pack',
        type: 'class_pack',
        class_count: 10,
        validity_period: 90,
        price: 200.00,
        allowed_class_types: JSON.stringify(['mat_pilates', 'reformer']),
        allowed_levels: JSON.stringify(['all']),
        is_active: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        name: 'Monthly Unlimited',
        type: 'unlimited_monthly',
        validity_period: 30,
        price: 150.00,
        allowed_class_types: JSON.stringify(['all']),
        allowed_levels: JSON.stringify(['all']),
        is_active: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    ]).returning('id');

    console.log(`✅ Created ${packages.length} packages`);

    // Create clients
    console.log('👥 Creating clients...');
    const clients = await db('clients').insert([
      {
        name: 'Alice Cooper',
        email: 'alice@example.com',
        phone: '555-0101',
        fitness_level: 'intermediate',
        is_active: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        name: 'Bob Smith',
        email: 'bob@example.com',
        phone: '555-0102',
        fitness_level: 'beginner',
        is_active: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        name: 'Carol Davis',
        email: 'carol@example.com',
        phone: '555-0103',
        fitness_level: 'advanced',
        is_active: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    ]).returning('id');

    console.log(`✅ Created ${clients.length} clients`);

    // Create classes
    console.log('🧘‍♀️ Creating classes...');
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(10, 0, 0, 0);

    const classes = await db('classes').insert([
      {
        name: 'Morning Mat Pilates',
        type: 'mat_pilates',
        level: 'beginner',
        duration: 60,
        max_capacity: 12,
        price: 25.00,
        trainer_id: trainers[0] || 1,
        start_time: tomorrow.toISOString(),
        is_active: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        name: 'Reformer Fundamentals',
        type: 'reformer',
        level: 'intermediate',
        duration: 60,
        max_capacity: 8,
        price: 35.00,
        trainer_id: trainers[1] || 2,
        start_time: new Date(tomorrow.getTime() + 2 * 60 * 60 * 1000).toISOString(), // 2 hours later
        is_active: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    ]).returning('id');

    console.log(`✅ Created ${classes.length} classes`);

    // Create package assignments
    console.log('🎫 Creating package assignments...');
    const packageAssignments = await db('package_assignments').insert([
      {
        client_id: clients[0] || 1,
        package_id: packages[0] || 1,
        purchase_date: new Date().toISOString(),
        expiry_date: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(), // 90 days from now
        classes_remaining: 10,
        is_active: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        client_id: clients[1] || 2,
        package_id: packages[1] || 2,
        purchase_date: new Date().toISOString(),
        expiry_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), // 30 days from now
        classes_remaining: null, // unlimited
        is_active: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    ]).returning('id');

    console.log(`✅ Created ${packageAssignments.length} package assignments`);

    console.log('🎉 Database seeding completed successfully!');
    
    // Summary
    console.log('\n📊 Seeding Summary:');
    console.log(`   Trainers: ${trainers.length}`);
    console.log(`   Clients: ${clients.length}`);
    console.log(`   Packages: ${packages.length}`);
    console.log(`   Classes: ${classes.length}`);
    console.log(`   Package Assignments: ${packageAssignments.length}`);

  } catch (error) {
    console.error('❌ Database seeding failed:', error);
    throw error;
  } finally {
    await db.destroy();
  }
}

// Run seeding if this file is executed directly
if (require.main === module) {
  seedDatabase()
    .then(() => {
      console.log('✅ Seeding process completed');
      process.exit(0);
    })
    .catch((error) => {
      console.error('❌ Seeding process failed:', error);
      process.exit(1);
    });
}

module.exports = { seedDatabase };