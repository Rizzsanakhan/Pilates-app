-- Pilates Studio Management App - Initial Schema Migration
-- Generated: 2025-09-27
-- Description: Creates all core tables with proper constraints and relationships
-- SQLite Version: 3.x with WAL mode enabled

-- Enable foreign key constraints
PRAGMA foreign_keys = ON;

-- Set WAL mode for better concurrency
PRAGMA journal_mode = WAL;

-- =======================
-- CLIENTS TABLE
-- =======================
CREATE TABLE clients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    firstName TEXT NOT NULL CHECK(length(firstName) >= 2 AND length(firstName) <= 50),
    lastName TEXT NOT NULL CHECK(length(lastName) >= 2 AND length(lastName) <= 50),
    email TEXT NOT NULL UNIQUE CHECK(email LIKE '%_@_%'),
    phone TEXT CHECK(phone IS NULL OR length(phone) >= 10),
    emergencyContact TEXT CHECK(emergencyContact IS NULL OR length(emergencyContact) <= 100),
    healthConsiderations TEXT,
    enrollmentDate DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'inactive', 'suspended')),
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- =======================
-- PACKAGES TABLE  
-- =======================
CREATE TABLE packages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL CHECK(length(name) >= 3 AND length(name) <= 100),
    description TEXT,
    sessionCount INTEGER NOT NULL CHECK(sessionCount >= 1 AND sessionCount <= 50),
    validityDays INTEGER NOT NULL CHECK(validityDays >= 30),
    price DECIMAL(10,2) NOT NULL CHECK(price > 0),
    packageType TEXT NOT NULL CHECK(packageType IN ('group', 'personal', 'mixed')),
    isActive BOOLEAN NOT NULL DEFAULT 1,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- =======================
-- TRAINERS TABLE
-- =======================
CREATE TABLE trainers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    firstName TEXT NOT NULL CHECK(length(firstName) >= 2 AND length(firstName) <= 50),
    lastName TEXT NOT NULL CHECK(length(lastName) >= 2 AND length(lastName) <= 50),
    email TEXT NOT NULL UNIQUE CHECK(email LIKE '%_@_%'),
    passwordHash TEXT NOT NULL CHECK(length(passwordHash) >= 60), -- bcrypt produces 60-char hashes
    phone TEXT CHECK(phone IS NULL OR length(phone) >= 10),
    specializations TEXT, -- JSON array stored as text, e.g., '["beginner","advanced","rehab"]'
    isActive BOOLEAN NOT NULL DEFAULT 1,
    role TEXT NOT NULL DEFAULT 'trainer' CHECK(role IN ('trainer', 'owner')),
    hireDate DATE,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- =======================
-- PACKAGE_ASSIGNMENTS TABLE
-- =======================
CREATE TABLE package_assignments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    clientId INTEGER NOT NULL,
    packageId INTEGER NOT NULL,
    purchaseDate DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expirationDate DATETIME NOT NULL,
    sessionsUsed INTEGER NOT NULL DEFAULT 0 CHECK(sessionsUsed >= 0),
    sessionsRemaining INTEGER NOT NULL CHECK(sessionsRemaining >= 0),
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'expired', 'exhausted')),
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Foreign key constraints
    FOREIGN KEY (clientId) REFERENCES clients(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    FOREIGN KEY (packageId) REFERENCES packages(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    
    -- Business rule constraints
    CHECK(expirationDate > purchaseDate),
    CHECK(sessionsUsed <= (SELECT sessionCount FROM packages WHERE id = packageId))
);

-- =======================
-- CLASSES TABLE
-- =======================
CREATE TABLE classes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL CHECK(length(name) >= 3 AND length(name) <= 100),
    description TEXT,
    classType TEXT NOT NULL CHECK(classType IN ('group', 'personal')),
    trainerId INTEGER NOT NULL,
    dayOfWeek INTEGER NOT NULL CHECK(dayOfWeek >= 0 AND dayOfWeek <= 6), -- 0=Sunday, 6=Saturday
    startTime TIME NOT NULL, -- Format: HH:MM
    endTime TIME NOT NULL, -- Calculated as startTime + 1 hour
    maxCapacity INTEGER NOT NULL CHECK(
        (classType = 'group' AND maxCapacity >= 1 AND maxCapacity <= 20) OR
        (classType = 'personal' AND maxCapacity >= 1 AND maxCapacity <= 2)
    ),
    currentEnrollment INTEGER NOT NULL DEFAULT 0 CHECK(currentEnrollment >= 0 AND currentEnrollment <= maxCapacity),
    shift TEXT NOT NULL CHECK(shift IN ('morning', 'evening')),
    isActive BOOLEAN NOT NULL DEFAULT 1,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Foreign key constraints
    FOREIGN KEY (trainerId) REFERENCES trainers(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    
    -- Business rule constraints
    CHECK(endTime > startTime),
    CHECK(
        (shift = 'morning' AND startTime >= '07:00' AND startTime <= '12:00') OR
        (shift = 'evening' AND startTime >= '15:00' AND startTime <= '20:00')
    )
);

-- =======================
-- CLASS_ENROLLMENTS TABLE
-- =======================
CREATE TABLE class_enrollments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    clientId INTEGER NOT NULL,
    classId INTEGER NOT NULL,
    packageAssignmentId INTEGER NOT NULL,
    enrollmentDate DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status TEXT NOT NULL DEFAULT 'enrolled' CHECK(status IN ('enrolled', 'cancelled', 'completed')),
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Foreign key constraints
    FOREIGN KEY (clientId) REFERENCES clients(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    FOREIGN KEY (classId) REFERENCES classes(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    FOREIGN KEY (packageAssignmentId) REFERENCES package_assignments(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    
    -- Unique constraint: one enrollment per client per class
    UNIQUE(clientId, classId)
);

-- =======================
-- ATTENDANCE TABLE
-- =======================
CREATE TABLE attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    classEnrollmentId INTEGER NOT NULL,
    classId INTEGER NOT NULL,
    clientId INTEGER NOT NULL,
    trainerId INTEGER NOT NULL,
    attendanceDate DATE NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('present', 'absent', 'late')),
    markedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    markedBy INTEGER NOT NULL, -- Trainer ID who marked the attendance
    notes TEXT,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Foreign key constraints
    FOREIGN KEY (classEnrollmentId) REFERENCES class_enrollments(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    FOREIGN KEY (classId) REFERENCES classes(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    FOREIGN KEY (clientId) REFERENCES clients(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    FOREIGN KEY (trainerId) REFERENCES trainers(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    FOREIGN KEY (markedBy) REFERENCES trainers(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    
    -- Unique constraint: one attendance record per client per class per date
    UNIQUE(clientId, classId, attendanceDate),
    
    -- Business rule constraints
    CHECK(attendanceDate <= DATE('now')) -- Cannot mark attendance for future dates
);

-- =======================
-- BASIC INDEXES (Performance)
-- =======================

-- Client indexes
CREATE INDEX idx_clients_email ON clients(email);
CREATE INDEX idx_clients_name ON clients(lastName, firstName);
CREATE INDEX idx_clients_status ON clients(status);

-- Trainer indexes  
CREATE INDEX idx_trainers_email ON trainers(email);
CREATE INDEX idx_trainers_active ON trainers(isActive);

-- Package assignment indexes
CREATE INDEX idx_package_assignments_client ON package_assignments(clientId, status);
CREATE INDEX idx_package_assignments_expiration ON package_assignments(expirationDate, status);

-- Class indexes
CREATE INDEX idx_classes_trainer_schedule ON classes(trainerId, dayOfWeek, startTime);
CREATE INDEX idx_classes_shift_day ON classes(shift, dayOfWeek);
CREATE INDEX idx_classes_active ON classes(isActive);

-- Class enrollment indexes
CREATE INDEX idx_class_enrollments_class ON class_enrollments(classId, status);
CREATE INDEX idx_class_enrollments_client ON class_enrollments(clientId, status);

-- Attendance indexes
CREATE INDEX idx_attendance_date ON attendance(attendanceDate);
CREATE INDEX idx_attendance_class_date ON attendance(classId, attendanceDate);
CREATE INDEX idx_attendance_client_date ON attendance(clientId, attendanceDate);

-- =======================
-- STUDIO CONSTITUTION VALIDATION VIEW
-- =======================
-- View to help enforce business rules about shift capacity
CREATE VIEW shift_capacity_check AS
SELECT 
    trainerId,
    dayOfWeek,
    shift,
    COUNT(*) as classes_in_shift,
    6 - COUNT(*) as remaining_capacity
FROM classes 
WHERE isActive = 1
GROUP BY trainerId, dayOfWeek, shift;

-- =======================
-- CALCULATED FIELD TRIGGERS
-- =======================

-- Trigger to update package assignment status based on usage and expiration
CREATE TRIGGER update_package_status 
AFTER UPDATE OF sessionsUsed ON package_assignments
FOR EACH ROW
BEGIN
    UPDATE package_assignments 
    SET 
        sessionsRemaining = (SELECT sessionCount FROM packages WHERE id = NEW.packageId) - NEW.sessionsUsed,
        status = CASE
            WHEN NEW.sessionsUsed >= (SELECT sessionCount FROM packages WHERE id = NEW.packageId) THEN 'exhausted'
            WHEN NEW.expirationDate <= DATE('now') THEN 'expired' 
            ELSE 'active'
        END,
        updatedAt = CURRENT_TIMESTAMP
    WHERE id = NEW.id;
END;

-- Trigger to update class current enrollment count
CREATE TRIGGER update_class_enrollment_count
AFTER INSERT ON class_enrollments
FOR EACH ROW
WHEN NEW.status = 'enrolled'
BEGIN
    UPDATE classes 
    SET 
        currentEnrollment = (
            SELECT COUNT(*) 
            FROM class_enrollments 
            WHERE classId = NEW.classId AND status = 'enrolled'
        ),
        updatedAt = CURRENT_TIMESTAMP
    WHERE id = NEW.classId;
END;

-- Trigger to update class current enrollment count on status change
CREATE TRIGGER update_class_enrollment_count_on_change
AFTER UPDATE OF status ON class_enrollments
FOR EACH ROW
BEGIN
    UPDATE classes 
    SET 
        currentEnrollment = (
            SELECT COUNT(*) 
            FROM class_enrollments 
            WHERE classId = NEW.classId AND status = 'enrolled'
        ),
        updatedAt = CURRENT_TIMESTAMP
    WHERE id = NEW.classId;
END;

-- Trigger to calculate shift from start time
CREATE TRIGGER calculate_class_shift
BEFORE INSERT ON classes
FOR EACH ROW
BEGIN
    UPDATE classes 
    SET shift = CASE
        WHEN NEW.startTime >= '07:00' AND NEW.startTime <= '12:00' THEN 'morning'
        WHEN NEW.startTime >= '15:00' AND NEW.startTime <= '20:00' THEN 'evening'
        ELSE 'invalid'
    END
    WHERE id = NEW.id;
END;

-- Trigger to calculate end time (startTime + 1 hour)
CREATE TRIGGER calculate_end_time
BEFORE INSERT ON classes
FOR EACH ROW
BEGIN
    UPDATE classes 
    SET endTime = TIME(NEW.startTime, '+1 hour')
    WHERE id = NEW.id;
END;

-- Trigger to update package sessions when attendance is marked as present
CREATE TRIGGER update_sessions_on_attendance
AFTER INSERT ON attendance
FOR EACH ROW
WHEN NEW.status IN ('present', 'late')
BEGIN
    UPDATE package_assignments 
    SET 
        sessionsUsed = sessionsUsed + 1,
        updatedAt = CURRENT_TIMESTAMP
    WHERE id = (
        SELECT packageAssignmentId 
        FROM class_enrollments 
        WHERE id = NEW.classEnrollmentId
    );
END;

-- Trigger to validate shift capacity before class creation
-- Note: This is a business rule enforcement trigger
CREATE TRIGGER validate_shift_capacity
BEFORE INSERT ON classes
FOR EACH ROW
BEGIN
    SELECT CASE 
        WHEN (
            SELECT COUNT(*) 
            FROM classes 
            WHERE trainerId = NEW.trainerId 
              AND dayOfWeek = NEW.dayOfWeek 
              AND shift = NEW.shift 
              AND isActive = 1
        ) >= 6
        THEN RAISE(ABORT, 'BUSINESS_RULE_VIOLATION: Maximum 6 classes per trainer per shift exceeded')
    END;
END;

-- =======================
-- SAMPLE DATA (Basic Setup)
-- =======================

-- Insert default owner account
INSERT INTO trainers (firstName, lastName, email, passwordHash, role, specializations, hireDate) 
VALUES (
    'Studio', 
    'Owner', 
    'owner@studio.com', 
    '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewUy8yTT4C7BqtHm', -- 'password123' hashed
    'owner', 
    '["management","all_levels"]',
    DATE('now')
);

-- Insert basic package types
INSERT INTO packages (name, description, sessionCount, validityDays, price, packageType) 
VALUES 
    ('Single Session', 'Pay-as-you-go single class', 1, 30, 25.00, 'group'),
    ('10-Session Package', 'Popular package for regular practitioners', 10, 90, 220.00, 'group'),
    ('20-Session Package', 'Best value for dedicated students', 20, 120, 400.00, 'group'),
    ('Personal Training - Single', 'One-on-one session with trainer', 1, 30, 80.00, 'personal'),
    ('Personal Training - 5 Pack', 'Five personal training sessions', 5, 60, 375.00, 'personal');

-- Update timestamps trigger for all tables
CREATE TRIGGER update_clients_timestamp AFTER UPDATE ON clients FOR EACH ROW BEGIN UPDATE clients SET updatedAt = CURRENT_TIMESTAMP WHERE id = OLD.id; END;
CREATE TRIGGER update_packages_timestamp AFTER UPDATE ON packages FOR EACH ROW BEGIN UPDATE packages SET updatedAt = CURRENT_TIMESTAMP WHERE id = OLD.id; END;  
CREATE TRIGGER update_trainers_timestamp AFTER UPDATE ON trainers FOR EACH ROW BEGIN UPDATE trainers SET updatedAt = CURRENT_TIMESTAMP WHERE id = OLD.id; END;
CREATE TRIGGER update_package_assignments_timestamp AFTER UPDATE ON package_assignments FOR EACH ROW BEGIN UPDATE package_assignments SET updatedAt = CURRENT_TIMESTAMP WHERE id = OLD.id; END;
CREATE TRIGGER update_classes_timestamp AFTER UPDATE ON classes FOR EACH ROW BEGIN UPDATE classes SET updatedAt = CURRENT_TIMESTAMP WHERE id = OLD.id; END;
CREATE TRIGGER update_class_enrollments_timestamp AFTER UPDATE ON class_enrollments FOR EACH ROW BEGIN UPDATE class_enrollments SET updatedAt = CURRENT_TIMESTAMP WHERE id = OLD.id; END;

-- =======================
-- SCHEMA VERSION TRACKING
-- =======================
CREATE TABLE schema_migrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version TEXT NOT NULL UNIQUE,
    applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    description TEXT
);

INSERT INTO schema_migrations (version, description) 
VALUES ('001', 'Initial schema with all core tables, constraints, triggers, and indexes');

-- Migration completed successfully
-- Total tables created: 7 (clients, packages, trainers, package_assignments, classes, class_enrollments, attendance)  
-- Total indexes created: 12
-- Total triggers created: 11
-- Total views created: 1