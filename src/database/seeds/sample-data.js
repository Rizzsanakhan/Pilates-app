/**
 * Database Seeding Script - Pilates Studio Management App
 * 
 * Purpose: Populate database with realistic sample data for development and testing
 * Usage: node backend/src/database/seeds/sample-data.js
 * 
 * Generated: 2025-09-27
 */

const db = require('../connection');
const bcrypt = require('bcryptjs');

/**
 * Configuration for sample data generation
 */
const SEED_CONFIG = {
  trainers: 4,      // Number of trainers to create
  clients: 25,      // Number of clients to create  
  classes: 48,      // Number of classes to create (8 classes per day * 6 days)
  enrollments: 150, // Number of class enrollments
  attendance: 300   // Number of attendance records
};

/**
 * Sample data templates
 */
const SAMPLE_DATA = {
  trainerTemplates: [
    {
      firstName: 'Sarah',
      lastName: 'Johnson',
      email: 'sarah.johnson@studio.com',
      specializations: '["beginner", "intermediate", "mat_pilates"]',
      hireDate: '2023-01-15'
    },
    {
      firstName: 'Michael',
      lastName: 'Chen',
      email: 'michael.chen@studio.com',
      specializations: '["advanced", "reformer", "rehabilitation"]',
      hireDate: '2023-03-20'
    },
    {
      firstName: 'Emma',
      lastName: 'Rodriguez',
      email: 'emma.rodriguez@studio.com',
      specializations: '["beginner", "prenatal", "senior"]',
      hireDate: '2023-06-10'
    },
    {
      firstName: 'James',
      lastName: 'Wilson',
      email: 'james.wilson@studio.com',
      specializations: '["intermediate", "advanced", "athletic_conditioning"]',
      hireDate: '2023-08-05'
    }
  ],
  
  clientTemplates: [
    // Regular practitioners
    { firstName: 'Alice', lastName: 'Cooper', email: 'alice.cooper@email.com', phone: '555-0101' },
    { firstName: 'Bob', lastName: 'Smith', email: 'bob.smith@email.com', phone: '555-0102' },
    { firstName: 'Carol', lastName: 'Davis', email: 'carol.davis@email.com', phone: '555-0103' },
    { firstName: 'David', lastName: 'Brown', email: 'david.brown@email.com', phone: '555-0104' },
    { firstName: 'Eva', lastName: 'Martinez', email: 'eva.martinez@email.com', phone: '555-0105' },
    { firstName: 'Frank', lastName: 'Taylor', email: 'frank.taylor@email.com', phone: '555-0106' },
    { firstName: 'Grace', lastName: 'Anderson', email: 'grace.anderson@email.com', phone: '555-0107' },
    { firstName: 'Henry', lastName: 'Thomas', email: 'henry.thomas@email.com', phone: '555-0108' },
    { firstName: 'Iris', lastName: 'Jackson', email: 'iris.jackson@email.com', phone: '555-0109' },
    { firstName: 'Jack', lastName: 'White', email: 'jack.white@email.com', phone: '555-0110' },
    
    // Diverse client base
    { firstName: 'Karen', lastName: 'Harris', email: 'karen.harris@email.com', phone: '555-0111' },
    { firstName: 'Leo', lastName: 'Martin', email: 'leo.martin@email.com', phone: '555-0112' },
    { firstName: 'Maya', lastName: 'Garcia', email: 'maya.garcia@email.com', phone: '555-0113' },
    { firstName: 'Noah', lastName: 'Robinson', email: 'noah.robinson@email.com', phone: '555-0114' },
    { firstName: 'Olivia', lastName: 'Clark', email: 'olivia.clark@email.com', phone: '555-0115' },
    { firstName: 'Peter', lastName: 'Lewis', email: 'peter.lewis@email.com', phone: '555-0116' },
    { firstName: 'Quinn', lastName: 'Lee', email: 'quinn.lee@email.com', phone: '555-0117' },
    { firstName: 'Rachel', lastName: 'Walker', email: 'rachel.walker@email.com', phone: '555-0118' },
    { firstName: 'Sam', lastName: 'Hall', email: 'sam.hall@email.com', phone: '555-0119' },
    { firstName: 'Tara', lastName: 'Allen', email: 'tara.allen@email.com', phone: '555-0120' },
    
    // Additional clients for capacity testing
    { firstName: 'Uma', lastName: 'Young', email: 'uma.young@email.com', phone: '555-0121' },
    { firstName: 'Victor', lastName: 'King', email: 'victor.king@email.com', phone: '555-0122' },
    { firstName: 'Wendy', lastName: 'Wright', email: 'wendy.wright@email.com', phone: '555-0123' },
    { firstName: 'Xavier', lastName: 'Lopez', email: 'xavier.lopez@email.com', phone: '555-0124' },
    { firstName: 'Yolanda', lastName: 'Hill', email: 'yolanda.hill@email.com', phone: '555-0125' }
  ],
  
  classTemplates: [
    // Morning classes (7AM-1PM)
    { name: 'Beginner Mat Pilates', classType: 'group', startTime: '07:00', maxCapacity: 12 },
    { name: 'Intermediate Flow', classType: 'group', startTime: '08:00', maxCapacity: 10 },
    { name: 'Core Strength', classType: 'group', startTime: '09:00', maxCapacity: 15 },
    { name: 'Gentle Pilates', classType: 'group', startTime: '10:00', maxCapacity: 8 },
    { name: 'Advanced Pilates', classType: 'group', startTime: '11:00', maxCapacity: 8 },
    { name: 'Personal Training', classType: 'personal', startTime: '12:00', maxCapacity: 1 },
    
    // Evening classes (3PM-9PM)
    { name: 'After Work Flow', classType: 'group', startTime: '15:00', maxCapacity: 14 },
    { name: 'Power Pilates', classType: 'group', startTime: '16:00', maxCapacity: 12 },
    { name: 'Restorative Pilates', classType: 'group', startTime: '17:00', maxCapacity: 10 },
    { name: 'Athletic Conditioning', classType: 'group', startTime: '18:00', maxCapacity: 16 },
    { name: 'Evening Stretch', classType: 'group', startTime: '19:00', maxCapacity: 12 },
    { name: 'Personal Training', classType: 'personal', startTime: '20:00', maxCapacity: 2 }
  ]
};

/**
 * Utility functions for data generation
 */
const utils = {
  /**
   * Get random item from array
   */
  randomItem: (array) => array[Math.floor(Math.random() * array.length)],
  
  /**
   * Get random number between min and max (inclusive)
   */
  randomBetween: (min, max) => Math.floor(Math.random() * (max - min + 1)) + min,
  
  /**
   * Get random date within the last N days
   */
  randomPastDate: (daysAgo) => {
    const date = new Date();
    date.setDate(date.getDate() - utils.randomBetween(1, daysAgo));
    return date.toISOString().split('T')[0];
  },
  
  /**
   * Get future date N days from now
   */
  futureDat
: (daysFromNow) => {
    const date = new Date();
    date.setDate(date.getDate() + daysFromNow);
    return date.toISOString().split('T')[0];
  },
  
  /**
   * Calculate expiration date from purchase date and validity days
   */
  calculateExpiration: (purchaseDate, validityDays) => {
    const date = new Date(purchaseDate);
    date.setDate(date.getDate() + validityDays);
    return date.toISOString().split('T')[0];
  }
};

/**
 * Main seeding functions
 */
const seeders = {
  /**
   * Create sample trainers with hashed passwords
   */
  async seedTrainers() {
    console.log('🧘 Seeding trainers...');
    
    const defaultPassword = 'trainer123'; // Default password for all trainers
    const hashedPassword = await bcrypt.hash(defaultPassword, 12);

    // Deterministic test trainer required by contract tests
    const testEmail = 'sarah@studio.com';
    const testPasswordHash = await bcrypt.hash('password123', 12);
    try {
      const existing = db.prepare('SELECT id FROM trainers WHERE email = ?').get(testEmail);
      if (!existing) {
        const result = db.prepare(`
          INSERT INTO trainers (firstName, lastName, email, passwordHash, specializations, hireDate)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run('Sarah', 'Test', testEmail, testPasswordHash, '[]', '2024-01-01');
        console.log(`  ✅ Created test trainer sarah@studio.com (ID: ${result.lastInsertRowid})`);
      } else {
        console.log('  ℹ️  Test trainer sarah@studio.com already present');
      }
    } catch (e) {
      console.log('  ⚠️  Could not ensure test trainer sarah@studio.com:', e.message);
    }
    
    for (const trainer of SAMPLE_DATA.trainerTemplates) {
      try {
        const result = db.prepare(`
          INSERT INTO trainers (firstName, lastName, email, passwordHash, specializations, hireDate)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(
          trainer.firstName,
          trainer.lastName, 
          trainer.email,
          hashedPassword,
          trainer.specializations,
          trainer.hireDate
        );
        
        console.log(`  ✅ Created trainer: ${trainer.firstName} ${trainer.lastName} (ID: ${result.lastInsertRowid})`);
      } catch (error) {
        console.log(`  ⚠️  Trainer ${trainer.email} already exists, skipping...`);
      }
    }
  },
  
  /**
   * Create sample clients
   */
  async seedClients() {
    console.log('👥 Seeding clients...');
    
    for (const client of SAMPLE_DATA.clientTemplates) {
      try {
        const enrollmentDate = utils.randomPastDate(180); // Enrolled within last 6 months
        const status = utils.randomBetween(1, 10) <= 9 ? 'active' : 'inactive'; // 90% active
        
        const result = db.prepare(`
          INSERT INTO clients (firstName, lastName, email, phone, enrollmentDate, status)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(
          client.firstName,
          client.lastName,
          client.email,
          client.phone,
          enrollmentDate,
          status
        );
        
        console.log(`  ✅ Created client: ${client.firstName} ${client.lastName} (ID: ${result.lastInsertRowid})`);
      } catch (error) {
        console.log(`  ⚠️  Client ${client.email} already exists, skipping...`);
      }
    }
  },
  
  /**
   * Assign packages to clients with realistic patterns
   */
  async seedPackageAssignments() {
    console.log('📦 Seeding package assignments...');
    
    // Get all clients and packages
    const clients = db.prepare('SELECT id FROM clients WHERE status = "active"').all();
    const packages = db.prepare('SELECT * FROM packages').all();
    
    let assignmentCount = 0;
    
    for (const client of clients) {
      // Each client gets 1-3 packages over time
      const packagesForClient = utils.randomBetween(1, 3);
      
      for (let i = 0; i < packagesForClient; i++) {
        const packageData = utils.randomItem(packages);
        const purchaseDate = utils.randomPastDate(120 - (i * 30)); // Spread purchases over time
        const expirationDate = utils.calculateExpiration(purchaseDate, packageData.validityDays);
        
        // Simulate realistic usage patterns
        const maxUsed = Math.min(packageData.sessionCount, utils.randomBetween(0, packageData.sessionCount + 2));
        const sessionsUsed = Math.max(0, maxUsed);
        const sessionsRemaining = Math.max(0, packageData.sessionCount - sessionsUsed);
        
        // Determine status based on usage and expiration
        let status = 'active';
        if (new Date(expirationDate) < new Date()) {
          status = 'expired';
        } else if (sessionsRemaining === 0) {
          status = 'exhausted';
        }
        
        try {
          const result = db.prepare(`
            INSERT INTO package_assignments (
              clientId, packageId, purchaseDate, expirationDate, 
              sessionsUsed, sessionsRemaining, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
          `).run(
            client.id,
            packageData.id,
            purchaseDate,
            expirationDate,
            sessionsUsed,
            sessionsRemaining,
            status
          );
          
          assignmentCount++;
          
          if (assignmentCount % 10 === 0) {
            console.log(`  ✅ Created ${assignmentCount} package assignments...`);
          }
        } catch (error) {
          // Skip duplicate or invalid assignments
          continue;
        }
      }
    }
    
    console.log(`  ✅ Total package assignments created: ${assignmentCount}`);
  },
  
  /**
   * Create sample classes with realistic schedule
   */
  async seedClasses() {
    console.log('🏃‍♀️ Seeding classes...');
    
    const trainers = db.prepare('SELECT id FROM trainers WHERE role = "trainer"').all();
    const daysOfWeek = [1, 2, 3, 4, 5, 6]; // Monday through Saturday
    
    let classCount = 0;
    
    for (const dayOfWeek of daysOfWeek) {
      for (const classTemplate of SAMPLE_DATA.classTemplates) {
        const trainer = utils.randomItem(trainers);
        
        // Calculate shift and end time
        const startHour = parseInt(classTemplate.startTime.split(':')[0]);
        const shift = startHour < 13 ? 'morning' : 'evening';
        const endTime = `${(startHour + 1).toString().padStart(2, '0')}:00`;
        
        try {
          const result = db.prepare(`
            INSERT INTO classes (
              name, classType, trainerId, dayOfWeek, startTime, endTime, 
              maxCapacity, shift, description
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            classTemplate.name,
            classTemplate.classType,
            trainer.id,
            dayOfWeek,
            classTemplate.startTime,
            endTime,
            classTemplate.maxCapacity,
            shift,
            `${classTemplate.name} - ${shift} session on ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dayOfWeek]}`
          );
          
          classCount++;
          console.log(`  ✅ Created class: ${classTemplate.name} on ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dayOfWeek]} at ${classTemplate.startTime} (ID: ${result.lastInsertRowid})`);
        } catch (error) {
          console.log(`  ⚠️  Could not create class ${classTemplate.name} on day ${dayOfWeek}: ${error.message}`);
        }
      }
    }
    
    console.log(`  ✅ Total classes created: ${classCount}`);
  },
  
  /**
   * Create class enrollments with realistic capacity patterns
   */
  async seedClassEnrollments() {
    console.log('📝 Seeding class enrollments...');
    
    const classes = db.prepare('SELECT * FROM classes WHERE isActive = 1').all();
    const activePackageAssignments = db.prepare(`
      SELECT pa.*, c.firstName, c.lastName 
      FROM package_assignments pa 
      JOIN clients c ON pa.clientId = c.id 
      WHERE pa.status = 'active' AND pa.sessionsRemaining > 0
    `).all();
    
    let enrollmentCount = 0;
    
    for (const classData of classes) {
      // Fill classes to 60-90% capacity on average
      const targetEnrollment = Math.ceil(classData.maxCapacity * utils.randomBetween(60, 95) / 100);
      
      // Shuffle available package assignments
      const shuffledAssignments = [...activePackageAssignments].sort(() => Math.random() - 0.5);
      
      let enrolledInClass = 0;
      for (const assignment of shuffledAssignments) {
        if (enrolledInClass >= targetEnrollment) break;
        
        // Check package type compatibility
        const packageData = db.prepare('SELECT * FROM packages WHERE id = ?').get(assignment.packageId);
        if (packageData.packageType !== classData.classType && packageData.packageType !== 'mixed') {
          continue; // Skip incompatible package types
        }
        
        try {
          const result = db.prepare(`
            INSERT INTO class_enrollments (clientId, classId, packageAssignmentId)
            VALUES (?, ?, ?)
          `).run(assignment.clientId, classData.id, assignment.id);
          
          enrolledInClass++;
          enrollmentCount++;
          
          if (enrollmentCount % 25 === 0) {
            console.log(`  ✅ Created ${enrollmentCount} enrollments...`);
          }
        } catch (error) {
          // Skip duplicate enrollments
          continue;
        }
      }
    }
    
    console.log(`  ✅ Total class enrollments created: ${enrollmentCount}`);
  },
  
  /**
   * Create attendance records for past dates
   */
  async seedAttendance() {
    console.log('📊 Seeding attendance records...');
    
    const enrollments = db.prepare(`
      SELECT ce.*, c.trainerId 
      FROM class_enrollments ce 
      JOIN classes c ON ce.classId = c.id 
      WHERE ce.status = 'enrolled'
    `).all();
    
    let attendanceCount = 0;
    const today = new Date();
    
    // Generate attendance for the past 4 weeks
    for (let daysBack = 1; daysBack <= 28; daysBack++) {
      const attendanceDate = new Date(today);
      attendanceDate.setDate(today.getDate() - daysBack);
      const formattedDate = attendanceDate.toISOString().split('T')[0];
      
      // Only create attendance for weekdays (Mon-Sat, matching our class schedule)
      if (attendanceDate.getDay() === 0) continue; // Skip Sundays
      
      for (const enrollment of enrollments) {
        // 85% attendance rate (realistic for pilates studios)
        if (utils.randomBetween(1, 100) <= 85) {
          // 90% present, 8% late, 2% absent
          const attendanceRoll = utils.randomBetween(1, 100);
          let status;
          if (attendanceRoll <= 90) status = 'present';
          else if (attendanceRoll <= 98) status = 'late';
          else status = 'absent';
          
          try {
            const result = db.prepare(`
              INSERT INTO attendance (
                classEnrollmentId, classId, clientId, trainerId, 
                attendanceDate, status, markedBy, notes
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
              enrollment.id,
              enrollment.classId,
              enrollment.clientId,
              enrollment.trainerId,
              formattedDate,
              status,
              enrollment.trainerId, // Trainer marked their own class
              status === 'late' ? 'Arrived 10 minutes late' : null
            );
            
            attendanceCount++;
            
            if (attendanceCount % 50 === 0) {
              console.log(`  ✅ Created ${attendanceCount} attendance records...`);
            }
          } catch (error) {
            // Skip duplicate attendance records
            continue;
          }
        }
      }
    }
    
    console.log(`  ✅ Total attendance records created: ${attendanceCount}`);
  }
};

/**
 * Main seeding execution
 */
async function seedDatabase() {
  console.log('🌱 Starting database seeding...\n');
  
  try {
    // Enable foreign key constraints
    db.pragma('foreign_keys = ON');
    
    // Run seeders in order
    await seeders.seedTrainers();
    console.log();
    
    await seeders.seedClients();
    console.log();
    
    await seeders.seedPackageAssignments();
    console.log();
    
    await seeders.seedClasses();
    console.log();
    
    await seeders.seedClassEnrollments();
    console.log();
    
    await seeders.seedAttendance();
    console.log();
    
    // Summary statistics
    const stats = {
      trainers: db.prepare('SELECT COUNT(*) as count FROM trainers').get().count,
      clients: db.prepare('SELECT COUNT(*) as count FROM clients').get().count,
      packages: db.prepare('SELECT COUNT(*) as count FROM packages').get().count,
      packageAssignments: db.prepare('SELECT COUNT(*) as count FROM package_assignments').get().count,
      classes: db.prepare('SELECT COUNT(*) as count FROM classes').get().count,
      enrollments: db.prepare('SELECT COUNT(*) as count FROM class_enrollments').get().count,
      attendance: db.prepare('SELECT COUNT(*) as count FROM attendance').get().count
    };
    
    console.log('📈 Database seeding completed successfully!');
    console.log('📊 Final Statistics:');
    console.log(`   👥 Trainers: ${stats.trainers}`);
    console.log(`   👤 Clients: ${stats.clients}`);
    console.log(`   📦 Package Types: ${stats.packages}`);
    console.log(`   🎫 Package Assignments: ${stats.packageAssignments}`);
    console.log(`   🏃‍♀️ Classes: ${stats.classes}`);
    console.log(`   📝 Enrollments: ${stats.enrollments}`);
    console.log(`   📊 Attendance Records: ${stats.attendance}`);
    console.log('\n✅ Sample data is ready for development and testing!');
    
  } catch (error) {
    console.error('❌ Error during database seeding:', error);
    throw error;
  }
}

/**
 * Script execution
 */
if (require.main === module) {
  // Run seeding when script is executed directly
  seedDatabase()
    .then(() => {
      console.log('🎉 Seeding complete!');
      process.exit(0);
    })
    .catch(error => {
      console.error('💥 Seeding failed:', error);
      process.exit(1);
    });
}

module.exports = {
  seedDatabase,
  seeders,
  SAMPLE_DATA,
  SEED_CONFIG
};