-- Performance Optimization Indexes - Pilates Studio Management App
-- Migration: 002-indexes.sql
-- Generated: 2025-09-27
-- Description: Additional indexes for query optimization and reporting performance

-- Enable foreign key constraints
PRAGMA foreign_keys = ON;

-- =======================
-- ADVANCED QUERY INDEXES
-- =======================

-- Complex search and reporting indexes
CREATE INDEX IF NOT EXISTS idx_clients_search ON clients(status, lastName, firstName) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_clients_enrollment_date ON clients(enrollmentDate DESC);

-- Package assignment advanced queries
CREATE INDEX IF NOT EXISTS idx_package_assignments_active_expiring ON package_assignments(status, expirationDate) 
  WHERE status = 'active' AND expirationDate <= DATE('now', '+30 days');
CREATE INDEX IF NOT EXISTS idx_package_assignments_client_active ON package_assignments(clientId) 
  WHERE status = 'active' AND sessionsRemaining > 0;
CREATE INDEX IF NOT EXISTS idx_package_assignments_renewal ON package_assignments(expirationDate, sessionsRemaining, status);

-- Class scheduling optimization
CREATE INDEX IF NOT EXISTS idx_classes_capacity_check ON classes(isActive, dayOfWeek, shift, trainerId) WHERE isActive = 1;
CREATE INDEX IF NOT EXISTS idx_classes_schedule_conflicts ON classes(trainerId, dayOfWeek, startTime, endTime) WHERE isActive = 1;
CREATE INDEX IF NOT EXISTS idx_classes_enrollment_status ON classes(currentEnrollment, maxCapacity) WHERE isActive = 1;

-- Class enrollment patterns
CREATE INDEX IF NOT EXISTS idx_class_enrollments_active ON class_enrollments(classId) WHERE status = 'enrolled';
CREATE INDEX IF NOT EXISTS idx_class_enrollments_client_history ON class_enrollments(clientId, enrollmentDate DESC);
CREATE INDEX IF NOT EXISTS idx_class_enrollments_package ON class_enrollments(packageAssignmentId, status);

-- Attendance reporting and analytics
CREATE INDEX IF NOT EXISTS idx_attendance_reports ON attendance(attendanceDate DESC, status);
CREATE INDEX IF NOT EXISTS idx_attendance_client_stats ON attendance(clientId, attendanceDate DESC, status);
CREATE INDEX IF NOT EXISTS idx_attendance_class_stats ON attendance(classId, attendanceDate DESC, status);
CREATE INDEX IF NOT EXISTS idx_attendance_trainer_stats ON attendance(trainerId, attendanceDate DESC, status);
CREATE INDEX IF NOT EXISTS idx_attendance_monthly ON attendance(strftime('%Y-%m', attendanceDate), status);
CREATE INDEX IF NOT EXISTS idx_attendance_weekly ON attendance(strftime('%Y-W%W', attendanceDate), status);

-- =======================
-- DASHBOARD & ANALYTICS INDEXES
-- =======================

-- Revenue and financial reporting
CREATE INDEX IF NOT EXISTS idx_package_assignments_revenue ON package_assignments(purchaseDate DESC, status);
CREATE INDEX IF NOT EXISTS idx_packages_pricing ON packages(price DESC, isActive) WHERE isActive = 1;

-- Utilization and capacity analytics
CREATE INDEX IF NOT EXISTS idx_classes_utilization ON classes(trainerId, shift, currentEnrollment, maxCapacity) WHERE isActive = 1;

-- Trainer workload and performance
CREATE INDEX IF NOT EXISTS idx_trainers_workload ON trainers(isActive, role) WHERE isActive = 1;

-- =======================
-- BUSINESS RULE ENFORCEMENT INDEXES
-- =======================

-- Shift capacity validation (6 classes per trainer per shift)
CREATE INDEX IF NOT EXISTS idx_shift_capacity_validation ON classes(trainerId, dayOfWeek, shift) WHERE isActive = 1;

-- Class capacity enforcement
CREATE INDEX IF NOT EXISTS idx_class_capacity_validation ON class_enrollments(classId) WHERE status = 'enrolled';

-- Package compatibility checks
CREATE INDEX IF NOT EXISTS idx_package_type_compatibility ON packages(packageType, isActive) WHERE isActive = 1;

-- Session availability checks
CREATE INDEX IF NOT EXISTS idx_session_availability ON package_assignments(clientId, status, sessionsRemaining) 
  WHERE status = 'active' AND sessionsRemaining > 0;

-- =======================
-- AUDIT AND SECURITY INDEXES
-- =======================

-- Authentication and session management
CREATE INDEX IF NOT EXISTS idx_trainers_auth ON trainers(email, isActive) WHERE isActive = 1;
CREATE INDEX IF NOT EXISTS idx_trainers_role_access ON trainers(role, isActive) WHERE isActive = 1;

-- Data modification tracking
CREATE INDEX IF NOT EXISTS idx_clients_modifications ON clients(updatedAt DESC);
CREATE INDEX IF NOT EXISTS idx_classes_modifications ON classes(updatedAt DESC);
CREATE INDEX IF NOT EXISTS idx_package_assignments_modifications ON package_assignments(updatedAt DESC);

-- =======================
-- SPECIALIZED REPORTING INDEXES
-- =======================

-- Monthly enrollment trends
CREATE INDEX IF NOT EXISTS idx_clients_monthly_enrollment ON clients(strftime('%Y-%m', enrollmentDate));

-- Weekly attendance patterns
CREATE INDEX IF NOT EXISTS idx_attendance_day_patterns ON attendance(strftime('%w', attendanceDate), status) -- Day of week patterns
  WHERE status IN ('present', 'late');

-- Trainer specialization queries
CREATE INDEX IF NOT EXISTS idx_trainers_specializations ON trainers(specializations) WHERE isActive = 1;

-- Class popularity and booking patterns
CREATE INDEX IF NOT EXISTS idx_class_popularity ON classes(name, currentEnrollment DESC, maxCapacity DESC) WHERE isActive = 1;

-- Package expiration management
CREATE INDEX IF NOT EXISTS idx_expiring_packages ON package_assignments(expirationDate, status, clientId) 
  WHERE status = 'active';

-- Client retention analysis
CREATE INDEX IF NOT EXISTS idx_client_retention ON attendance(clientId, attendanceDate) WHERE status IN ('present', 'late');

-- =======================
-- COVERING INDEXES (Include common columns)
-- =======================

-- Client profile with package info (covering index)
CREATE INDEX IF NOT EXISTS idx_client_profile_covering ON clients(id, firstName, lastName, email, phone, status, enrollmentDate);

-- Class details with trainer info (covering index)
CREATE INDEX IF NOT EXISTS idx_class_details_covering ON classes(id, name, trainerId, dayOfWeek, startTime, endTime, maxCapacity, currentEnrollment, shift, isActive);

-- Package assignment summary (covering index)  
CREATE INDEX IF NOT EXISTS idx_package_summary_covering ON package_assignments(id, clientId, packageId, purchaseDate, expirationDate, sessionsUsed, sessionsRemaining, status);

-- Attendance summary (covering index)
CREATE INDEX IF NOT EXISTS idx_attendance_summary_covering ON attendance(id, clientId, classId, trainerId, attendanceDate, status, markedAt);

-- =======================
-- PARTIAL INDEXES FOR SPECIFIC QUERIES
-- =======================

-- Only active items (reduces index size)
CREATE INDEX IF NOT EXISTS idx_active_clients_only ON clients(lastName, firstName) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_active_classes_only ON classes(trainerId, dayOfWeek, startTime) WHERE isActive = 1;
CREATE INDEX IF NOT EXISTS idx_active_trainers_only ON trainers(firstName, lastName) WHERE isActive = 1;
CREATE INDEX IF NOT EXISTS idx_active_packages_only ON packages(name, price) WHERE isActive = 1;

-- Current enrollments only
CREATE INDEX IF NOT EXISTS idx_current_enrollments_only ON class_enrollments(classId, clientId, packageAssignmentId) WHERE status = 'enrolled';

-- Recent attendance (last 90 days)
CREATE INDEX IF NOT EXISTS idx_recent_attendance_only ON attendance(classId, clientId, status) 
  WHERE attendanceDate >= DATE('now', '-90 days');

-- =======================
-- EXPRESSION INDEXES (Computed values)
-- =======================

-- Package utilization rate
CREATE INDEX IF NOT EXISTS idx_package_utilization ON package_assignments(
  CAST(sessionsUsed AS REAL) / CAST((SELECT sessionCount FROM packages WHERE id = packageId) AS REAL)
) WHERE status IN ('active', 'exhausted');

-- Class fill rate  
CREATE INDEX IF NOT EXISTS idx_class_fill_rate ON classes(
  CAST(currentEnrollment AS REAL) / CAST(maxCapacity AS REAL)
) WHERE isActive = 1;

-- =======================
-- STATISTICS AND MAINTENANCE
-- =======================

-- Update SQLite query planner statistics
ANALYZE;

-- Optimize database
PRAGMA optimize;

-- =======================
-- INDEX USAGE MONITORING VIEW
-- =======================
-- View to help monitor index usage and performance
CREATE VIEW IF NOT EXISTS index_usage_stats AS
SELECT 
    name as index_name,
    tbl as table_name,
    sql as definition
FROM sqlite_master 
WHERE type = 'index' AND name NOT LIKE 'sqlite_%'
ORDER BY tbl, name;

-- =======================
-- RECORD MIGRATION
-- =======================
INSERT OR IGNORE INTO schema_migrations (version, description) 
VALUES ('002', 'Performance optimization indexes for queries, reporting, and business rule enforcement');

-- =======================
-- VACUUM AND MAINTENANCE
-- =======================
-- Note: VACUUM should be run periodically in production, not in migrations
-- PRAGMA auto_vacuum = INCREMENTAL;

-- Migration summary
-- Total new indexes created: ~35
-- Categories: Search, Analytics, Business Rules, Security, Reporting, Covering
-- Performance impact: Improved query speed, some increase in storage and insert time