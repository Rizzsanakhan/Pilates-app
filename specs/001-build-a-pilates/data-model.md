# Data Model: Pilates Studio Management App

**Feature**: Pilates Studio Management App  
**Phase**: 1 - Data Design  
**Date**: 27 September 2025  
**Derived From**: [spec.md](./spec.md) functional requirements

## Entity Definitions

### Client Entity

**Purpose**: Represents studio members with enrollment and package information

**Fields**:
- `id`: Integer (Primary Key, Auto-increment)
- `firstName`: String (Required, 2-50 characters)
- `lastName`: String (Required, 2-50 characters) 
- `email`: String (Required, Unique, Email format)
- `phone`: String (Optional, Phone format)
- `emergencyContact`: String (Optional, 100 characters max)
- `healthConsiderations`: Text (Optional, for noting medical conditions, injuries)
- `enrollmentDate`: DateTime (Required, Default: current timestamp)
- `status`: Enum ['active', 'inactive', 'suspended'] (Required, Default: 'active')
- `createdAt`: DateTime (Required, Auto-generated)
- `updatedAt`: DateTime (Required, Auto-generated)

**Relationships**:
- Has many `PackageAssignments`
- Has many `Attendances` through `ClassEnrollments`
- Has many `ClassEnrollments`

**Business Rules**:
- Email must be unique across all clients
- Health considerations should be reviewed by trainers before class participation
- Inactive clients cannot enroll in new classes

**Validation Rules**:
- firstName and lastName required, no special characters except hyphens/apostrophes
- Email must be valid format and unique
- Phone number optional but must be valid format if provided

### Package Entity

**Purpose**: Defines service offerings with session counts and pricing

**Fields**:
- `id`: Integer (Primary Key, Auto-increment)
- `name`: String (Required, 3-100 characters, e.g., "10-Session Package")
- `description`: Text (Optional, package details)
- `sessionCount`: Integer (Required, 1-50 sessions)
- `validityDays`: Integer (Required, days package remains valid, e.g., 90)
- `price`: Decimal(10,2) (Required, package cost)
- `packageType`: Enum ['group', 'personal', 'mixed'] (Required)
- `isActive`: Boolean (Required, Default: true)
- `createdAt`: DateTime (Required, Auto-generated)
- `updatedAt`: DateTime (Required, Auto-generated)

**Relationships**:
- Has many `PackageAssignments`

**Business Rules**:
- Session count must be positive integer
- Validity days must be at least 30 days
- Inactive packages cannot be assigned to new clients

### PackageAssignment Entity

**Purpose**: Links clients to their purchased packages with usage tracking

**Fields**:
- `id`: Integer (Primary Key, Auto-increment)
- `clientId`: Integer (Foreign Key to Client, Required)
- `packageId`: Integer (Foreign Key to Package, Required)
- `purchaseDate`: DateTime (Required)
- `expirationDate`: DateTime (Required, Calculated from purchaseDate + validityDays)
- `sessionsUsed`: Integer (Required, Default: 0)
- `sessionsRemaining`: Integer (Required, Calculated field)
- `status`: Enum ['active', 'expired', 'exhausted'] (Required, Default: 'active')
- `createdAt`: DateTime (Required, Auto-generated)
- `updatedAt`: DateTime (Required, Auto-generated)

**Relationships**:
- Belongs to `Client`
- Belongs to `Package`

**Business Rules**:
- Sessions remaining = package.sessionCount - sessionsUsed
- Status automatically updates to 'expired' after expiration date
- Status automatically updates to 'exhausted' when sessionsUsed >= sessionCount
- Clients can only book classes if they have active package assignments with remaining sessions

### Trainer Entity

**Purpose**: Represents studio instructors with authentication and scheduling info

**Fields**:
- `id`: Integer (Primary Key, Auto-increment)
- `firstName`: String (Required, 2-50 characters)
- `lastName`: String (Required, 2-50 characters)
- `email`: String (Required, Unique, Email format)
- `passwordHash`: String (Required, Bcrypt hashed password)
- `phone`: String (Optional, Phone format)
- `specializations`: JSON Array (Optional, e.g., ["beginner", "advanced", "rehab"])
- `isActive`: Boolean (Required, Default: true)
- `role`: Enum ['trainer', 'owner'] (Required, Default: 'trainer')
- `createdAt`: DateTime (Required, Auto-generated)
- `updatedAt`: DateTime (Required, Auto-generated)

**Relationships**:
- Has many `Classes`
- Has many `Attendances` (as the trainer marking attendance)

**Business Rules**:
- Email must be unique across all trainers
- Only 'owner' role can access all management features
- Trainers can only view and modify their own assigned classes
- Inactive trainers cannot be assigned to new classes

**Security Considerations**:
- Password must be hashed using bcrypt with salt rounds >= 10
- Session management for authentication
- Role-based access control implementation

### Class Entity

**Purpose**: Represents scheduled sessions with timing, trainer, and enrollment info

**Fields**:
- `id`: Integer (Primary Key, Auto-increment)
- `name`: String (Required, 3-100 characters, e.g., "Beginner Pilates")
- `description`: Text (Optional, class details)
- `classType`: Enum ['group', 'personal'] (Required)
- `trainerId`: Integer (Foreign Key to Trainer, Required)
- `dayOfWeek`: Integer (Required, 0=Sunday, 1=Monday, ..., 6=Saturday)
- `startTime`: Time (Required, format HH:MM)
- `endTime`: Time (Required, format HH:MM, calculated as startTime + 1 hour)
- `maxCapacity`: Integer (Required, 1-20 for group, 1-2 for personal)
- `currentEnrollment`: Integer (Required, Default: 0, calculated field)
- `shift`: Enum ['morning', 'evening'] (Required, calculated from startTime)
- `isActive`: Boolean (Required, Default: true)
- `createdAt`: DateTime (Required, Auto-generated)
- `updatedAt`: DateTime (Required, Auto-generated)

**Relationships**:
- Belongs to `Trainer`
- Has many `ClassEnrollments`
- Has many `Attendances`

**Business Rules**:
- All sessions are exactly 1 hour long (endTime = startTime + 1 hour)
- Morning shift: 7 AM - 1 PM (startTime between 07:00 and 12:00)
- Evening shift: 3 PM - 9 PM (startTime between 15:00 and 20:00)
- Maximum 6 sessions per shift (constitutional limit)
- Group classes: max capacity 8-20 participants
- Personal training: max capacity 1-2 clients
- No overlapping classes for the same trainer
- CurrentEnrollment automatically calculated from ClassEnrollments

**Shift Validation**:
- Must validate shift capacity before creating new classes
- Prevent scheduling outside allowed time windows
- Enforce 1-hour session duration

### ClassEnrollment Entity

**Purpose**: Links clients to specific classes for attendance tracking

**Fields**:
- `id`: Integer (Primary Key, Auto-increment)
- `clientId`: Integer (Foreign Key to Client, Required)
- `classId`: Integer (Foreign Key to Class, Required)
- `packageAssignmentId`: Integer (Foreign Key to PackageAssignment, Required)
- `enrollmentDate`: DateTime (Required, Default: current timestamp)
- `status`: Enum ['enrolled', 'cancelled', 'completed'] (Required, Default: 'enrolled')
- `createdAt`: DateTime (Required, Auto-generated)
- `updatedAt`: DateTime (Required, Auto-generated)

**Relationships**:
- Belongs to `Client`
- Belongs to `Class`
- Belongs to `PackageAssignment`
- Has many `Attendances` (weekly attendance records)

**Business Rules**:
- Client must have active package assignment with remaining sessions
- Cannot enroll if class is at max capacity
- Package type must match class type (group package for group class)
- Unique constraint: one enrollment per client per class
- Enrollment decrements sessionsUsed from PackageAssignment when marked complete

### Attendance Entity

**Purpose**: Records client participation in specific class sessions by date

**Fields**:
- `id`: Integer (Primary Key, Auto-increment)
- `classEnrollmentId`: Integer (Foreign Key to ClassEnrollment, Required)
- `classId`: Integer (Foreign Key to Class, Required)
- `clientId`: Integer (Foreign Key to Client, Required)
- `trainerId`: Integer (Foreign Key to Trainer, Required)
- `attendanceDate`: Date (Required, the specific date of attendance)
- `status`: Enum ['present', 'absent', 'late'] (Required)
- `markedAt`: DateTime (Required, when attendance was recorded)
- `markedBy`: Integer (Foreign Key to Trainer, Required, who marked attendance)
- `notes`: Text (Optional, trainer notes about client performance)
- `createdAt`: DateTime (Required, Auto-generated)

**Relationships**:
- Belongs to `ClassEnrollment`
- Belongs to `Class`
- Belongs to `Client`
- Belongs to `Trainer` (as the class trainer)
- Belongs to `Trainer` (as the person marking attendance)

**Business Rules**:
- Attendance can only be marked by the assigned class trainer or studio owners
- One attendance record per client per class per date
- Present attendance counts toward package session usage
- Cannot mark attendance for future dates
- Late arrivals count as present for billing purposes

## Normalized Entity Summary (Aligned with Plan)
- Client(id, name, email, phone?, fitnessLevel, notes?, medicalNotes?, createdAt, updatedAt)
- Trainer(id, name, email, active, createdAt, updatedAt)
- Package(id, name, sessionCount, priceCents, durationDays?, createdAt)
- PackageAssignment(id, clientId, packageId, remainingSessions, purchaseDate, expiryDate?, createdAt)
- Class(id, name, type, trainerId, startTime, endTime, capacity, shift, createdAt, updatedAt)
- ClassEnrollment(id, classId, clientId, createdAt)
- Attendance(id, classId, clientId, status, markedAt, updatedAt)

## Validation Error Codes (Plan Alignment)
- CLASS_OVERLAP
- SHIFT_LIMIT_EXCEEDED
- INVALID_SHIFT_WINDOW
- INVALID_DURATION
- CLASS_FULL
- ALREADY_ENROLLED
- NO_REMAINING_SESSIONS
- PACKAGE_EXPIRED
- NOT_ENROLLED_FOR_ATTENDANCE
- ATTENDANCE_LOCKED

## Reconciliation Notes
Some earlier extended fields (e.g., separate first/last names, role distinctions, detailed attendance notes) exceed initial MVP scope in plan. They remain documented above but MVP implementation may prioritize the Normalized Entity Summary to reduce complexity. Future tasks can expand to full detail when justified by tests or new requirements.

## Database Schema Considerations

### Indexes

**Primary Indexes** (for query performance):
- `clients.email` - Unique index for login and search
- `trainers.email` - Unique index for authentication
- `classes.trainerId, dayOfWeek, startTime` - Composite index for schedule queries
- `attendances.attendanceDate` - Index for daily/weekly reports
- `packageAssignments.clientId, status` - Index for active package lookups

**Secondary Indexes**:
- `clients.lastName, firstName` - For client search functionality
- `classes.shift, dayOfWeek` - For shift capacity validation
- `attendances.classId, attendanceDate` - For class attendance reports

### Data Integrity Constraints

**Foreign Key Constraints**:
- All foreign keys enforced with CASCADE on UPDATE, RESTRICT on DELETE
- Prevents orphaned records and maintains referential integrity

**Check Constraints**:
- `classes.startTime` must be within valid shift hours
- `classes.maxCapacity` must be positive
- `packageAssignments.sessionsUsed` cannot exceed package sessionCount
- `attendances.attendanceDate` cannot be in the future

**Unique Constraints**:
- `clients.email`
- `trainers.email`
- `classEnrollments(clientId, classId)` - One enrollment per client per class

### Calculated Fields and Triggers

**Calculated Fields**:
- `packageAssignments.sessionsRemaining` = sessionCount - sessionsUsed
- `packageAssignments.status` based on expirationDate and sessionsRemaining
- `classes.currentEnrollment` = COUNT of active ClassEnrollments
- `classes.shift` derived from startTime
- `classes.endTime` = startTime + 1 hour

**Database Triggers** (to be implemented):
- Update `packageAssignments.sessionsUsed` when attendance marked as present
- Update `packageAssignments.status` when expired or exhausted
- Update `classes.currentEnrollment` when enrollments change
- Validate shift capacity before class creation

---

**Data Model Status**: ✅ Complete  
**Next Steps**: API Contract Design