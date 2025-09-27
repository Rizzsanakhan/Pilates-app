# Quickstart Guide: Pilates Studio Management App

**Feature**: Pilates Studio Management App  
**Phase**: 1 - Implementation Quickstart  
**Date**: 27 September 2025

## Overview

This quickstart guide provides step-by-step validation scenarios for testing the Pilates Studio Management App. Each scenario maps to functional requirements from the specification and should be executable as integration tests.

## Prerequisites

- Backend server running on `http://localhost:3000`
- Frontend application running on `http://localhost:5173` (Vite default)
- SQLite database initialized with schema
- At least one owner account created for testing

## Test Scenarios

### Scenario 1: Studio Owner Enrolls New Client (FR-001, FR-002, FR-007)

**User Story**: A studio owner needs to enroll a new client with package selection and health considerations

**Test Steps**:
1. Navigate to Client Management page (`/clients`)
2. Click "Add New Client" button
3. Fill in client enrollment form:
   - First Name: "Sarah"
   - Last Name: "Johnson" 
   - Email: "sarah.johnson@email.com"
   - Phone: "555-0123"
   - Emergency Contact: "Mike Johnson - 555-0124"
   - Health Considerations: "Previous lower back injury, avoid deep twists"
   - Select Package: "10-Session Group Package"
4. Submit form
5. **Expected Result**: Client appears in client list with active package status

**API Validation**:
```bash
# POST /api/clients
curl -X POST http://localhost:3000/api/clients \
  -H "Content-Type: application/json" \
  -d '{
    "firstName": "Sarah",
    "lastName": "Johnson",
    "email": "sarah.johnson@email.com",
    "phone": "555-0123",
    "emergencyContact": "Mike Johnson - 555-0124",
    "healthConsiderations": "Previous lower back injury, avoid deep twists",
    "packageId": 1
  }'

# Expected Response: 201 Created with client data
```

### Scenario 2: Owner Searches and Views Client Profile (FR-003, FR-005, FR-006)

**User Story**: Owner needs to find a client by name and check their package usage

**Test Steps**:
1. In Client Management page, use search box to search for "Sarah"
2. Click on "Sarah Johnson" from search results
3. **Expected Result**: Client profile opens showing:
   - Personal details (name, email, phone, emergency contact)
   - Health considerations prominently displayed
   - Package status: 10-Session Group Package with usage (e.g., "2 of 10 sessions used, 8 remaining")
   - List of upcoming enrolled classes
   - Enrollment history

**API Validation**:
```bash
# GET /api/clients?search=Sarah
curl http://localhost:3000/api/clients?search=Sarah

# GET /api/clients/1 (assuming Sarah has ID 1)
curl http://localhost:3000/api/clients/1

# Expected: Client details with packages and upcoming classes
```

### Scenario 3: Owner Creates New Group Class (FR-008, FR-009, FR-010, FR-011)

**User Story**: Owner wants to create a new Wednesday evening beginner class

**Test Steps**:
1. Navigate to Class Management page (`/classes`)
2. View weekly calendar schedule
3. Click "Add/Edit Class" button
4. Fill in class creation form:
   - Class Name: "Beginner Pilates"
   - Class Type: "Group"
   - Day: "Wednesday" 
   - Start Time: "18:00" (6 PM - evening shift)
   - Max Capacity: "12"
   - Assign Trainer: Select from dropdown
   - Description: "Perfect for newcomers to Pilates"
5. Submit form
6. **Expected Result**: 
   - Class appears on Wednesday evening in calendar view
   - Shift capacity counter updates (evening shift shows +1 class)
   - Class shows as "0/12 enrolled"

**API Validation**:
```bash
# POST /api/classes
curl -X POST http://localhost:3000/api/classes \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Beginner Pilates",
    "classType": "group",
    "trainerId": 2,
    "dayOfWeek": 3,
    "startTime": "18:00",
    "maxCapacity": 12,
    "description": "Perfect for newcomers to Pilates"
  }'

# Expected Response: 201 Created with class details
```

### Scenario 4: Business Rule Enforcement - Shift Capacity (FR-012, FR-013)

**User Story**: System prevents scheduling more than 6 classes per shift

**Test Steps**:
1. Attempt to create 6 classes in the same shift (e.g., morning shift)
2. Try to create a 7th class in the same shift
3. **Expected Result**: 
   - First 6 classes created successfully
   - 7th class creation fails with error: "Shift capacity exceeded: morning shift already has 6 classes"
   - No class appears in the calendar for the rejected request

**API Validation**:
```bash
# After creating 6 morning classes, attempt 7th:
curl -X POST http://localhost:3000/api/classes \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Extra Morning Class",
    "classType": "group", 
    "trainerId": 2,
    "dayOfWeek": 1,
    "startTime": "12:00",
    "maxCapacity": 10
  }'

# Expected Response: 400 Bad Request with BUSINESS_RULE_VIOLATION error
```

### Scenario 5: Trainer Login and View Schedule (FR-020, FR-023, FR-024)

**User Story**: Trainer logs in and sees their weekly scheduled classes

**Test Steps**:
1. Navigate to trainer login (`/trainer-login`)
2. Enter trainer credentials:
   - Email: "trainer@studio.com"
   - Password: "trainerpass123"
3. Click "Login"
4. **Expected Result**: Redirected to Trainer Page showing:
   - Welcome message with trainer name
   - List of upcoming scheduled classes for the week
   - Only classes assigned to this specific trainer
   - Each class shows: name, day/time, enrolled client count

**API Validation**:
```bash
# POST /api/auth/login
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{
    "email": "trainer@studio.com",
    "password": "trainerpass123"
  }'

# GET /api/trainers/2/schedule (assuming trainer ID 2)
curl -b cookies.txt http://localhost:3000/api/trainers/2/schedule

# Expected: Only classes assigned to this trainer
```

### Scenario 6: Trainer Marks Attendance (FR-021, FR-022, FR-025)

**User Story**: Trainer marks attendance for their morning class

**Test Steps**:
1. From Trainer Page, click on "Morning Pilates - 9:00 AM"
2. **Expected Result**: Attendance marking interface opens showing:
   - Class details (name, date, time)
   - List of enrolled clients for this class
   - Checkboxes or buttons for Present/Absent/Late for each client
   - Notes field for each client
3. Mark attendance for each client:
   - Sarah Johnson: Present
   - Mike Smith: Late (with note: "Arrived 10 minutes late")
   - Lisa Brown: Absent
4. Submit attendance
5. **Expected Result**: 
   - Success message: "Attendance recorded for 3 clients"
   - Attendance summary: "2 Present, 1 Absent"

**API Validation**:
```bash
# GET attendance data for marking
curl -b cookies.txt "http://localhost:3000/api/trainers/2/classes/1/attendance?date=2025-09-27"

# POST attendance records
curl -X POST http://localhost:3000/api/trainers/2/classes/1/attendance \
  -b cookies.txt \
  -H "Content-Type: application/json" \
  -d '{
    "attendanceDate": "2025-09-27",
    "attendanceRecords": [
      {"clientId": 1, "enrollmentId": 1, "status": "present"},
      {"clientId": 2, "enrollmentId": 2, "status": "late", "notes": "Arrived 10 minutes late"},
      {"clientId": 3, "enrollmentId": 3, "status": "absent"}
    ]
  }'

# Expected Response: 200 OK with attendance summary
```

### Scenario 7: Dashboard Metrics Display (FR-015, FR-016, FR-017, FR-018)

**User Story**: Owner checks daily performance on dashboard

**Test Steps**:
1. Navigate to Dashboard page (`/dashboard`)
2. **Expected Result**: Dashboard displays:
   
   **Daily Metrics**:
   - Total clients scheduled today: 15
   - Attendance rate: 87% (13 attended, 2 absent)
   - Daily revenue: $450.00
   - Classes completed: 4 of 6 scheduled
   
   **Upcoming Classes (Today)**:
   - List of remaining classes with times and enrollment
   - "Evening Pilates - 6:00 PM (8/12 enrolled)"
   - "Advanced Class - 7:30 PM (5/10 enrolled)"
   
   **This Week Overview**:
   - Total classes scheduled: 42
   - Average capacity: 75%
   - Weekly revenue progress: $1,350 of $2,000 target (67.5%)

**API Validation**:
```bash
# GET /api/dashboard/overview
curl -b cookies.txt http://localhost:3000/api/dashboard/overview

# Expected: Dashboard metrics matching UI display
```

### Scenario 8: Package Usage and Business Rules (FR-007, Package Validation)

**User Story**: System enforces package limitations when booking classes

**Test Steps**:
1. Find a client with a nearly exhausted package (e.g., 9 of 10 sessions used)
2. Attempt to enroll them in 2 additional classes
3. **Expected Result**:
   - First enrollment succeeds (uses last session)
   - Second enrollment fails with error: "Client has insufficient sessions remaining"
   - Client's package status updates to "Exhausted"

**API Validation**:
```bash
# Attempt to enroll client with exhausted package
curl -X POST http://localhost:3000/api/classes/1/enroll \
  -b cookies.txt \
  -H "Content-Type: application/json" \
  -d '{
    "clientId": 1,
    "packageAssignmentId": 1
  }'

# Expected Response: 400 Bad Request with PACKAGE_INSUFFICIENT error
```

## Performance Validation

### Load Testing Scenarios

**Concurrent Users**: Test with 10 concurrent trainer logins marking attendance
**Response Times**: All API endpoints should respond within 200ms
**Database Performance**: SQLite should handle 50+ concurrent reads efficiently

### Stress Test Commands
```bash
# Test concurrent attendance marking (using Apache Bench)
ab -n 50 -c 10 -p attendance-data.json -T application/json \
  -C "connect.sid=session_cookie_here" \
  http://localhost:3000/api/trainers/2/classes/1/attendance

# Test dashboard load under concurrent access
ab -n 100 -c 20 -C "connect.sid=session_cookie_here" \
  http://localhost:3000/api/dashboard/overview
```

## Deployment Validation

### Environment Setup
```bash
# Install dependencies
cd backend && npm install
cd ../frontend && npm install

# Setup database
cd ../backend && npm run setup-db

# Start services
npm run dev  # In both backend and frontend directories
```

### Health Checks
```bash
# Backend health
curl http://localhost:3000/api/health

# Database connectivity
curl http://localhost:3000/api/health/database

# Expected: 200 OK responses
```

## Success Criteria

✅ All 8 scenarios execute without errors  
✅ Business rules are enforced (shift capacity, session limits)  
✅ Role-based access control works (trainers see only their classes)  
✅ Real-time data updates (attendance affects package usage)  
✅ Performance targets met (<200ms API response times)  
✅ Studio constitution rules enforced throughout the system  

## Troubleshooting

**Common Issues**:
- **CORS errors**: Check frontend/backend URL configuration
- **Session errors**: Verify Express session middleware setup
- **Database locks**: Ensure SQLite WAL mode enabled for concurrent access
- **Time zone issues**: Verify all times stored/displayed in studio's local timezone

**Debug Commands**:
```bash
# Check SQLite database
sqlite3 pilates_studio.db ".tables"
sqlite3 pilates_studio.db "SELECT * FROM classes WHERE dayOfWeek = 3;"

# Monitor API logs
tail -f backend/logs/api.log

# Check browser network tab for failed requests
```

---

**Quickstart Status**: ✅ Complete  
**Next Phase**: Task Generation Planning

## Operational Quickstart (MVP Focus)
### Install & Run
Backend:
```
cd backend
npm install
npm start  # assumes PORT=4000
```
Frontend:
```
cd frontend
npm install
npm run dev  # Vite on 5173
```
### Seed & Migrate
```
cd backend
node src/database/create-schema.js
node src/database/seeds/sample-data.js
```
### Auth Flow
```
POST http://localhost:4000/api/v1/auth/login { email, password }
GET  http://localhost:4000/api/v1/auth/profile (with cookie)
```
### Core API Smoke
```
# Dashboard
curl -b cookie.txt -c cookie.txt http://localhost:4000/api/v1/dashboard/overview
# Weekly Classes
curl -b cookie.txt "http://localhost:4000/api/v1/classes?weekStart=2025-09-29"
# Create Class
curl -b cookie.txt -X POST http://localhost:4000/api/v1/classes -H 'Content-Type: application/json' \
  -d '{"name":"Morning Flow","type":"GROUP","trainerId":1,"startTime":"2025-09-29T07:00:00.000Z","endTime":"2025-09-29T08:00:00.000Z","capacity":8}'
```
### Attendance Bulk
```
curl -b cookie.txt -X POST http://localhost:4000/api/v1/classes/1/attendance/bulk -H 'Content-Type: application/json' \
  -d '[{"clientId":2,"status":"present"},{"clientId":3,"status":"absent"}]'
```
### Troubleshooting Codes
- 409 CLASS_OVERLAP / SHIFT_LIMIT_EXCEEDED
- 422 validation schema errors
- 401 missing/invalid session
- 409 CLASS_FULL or NO_REMAINING_SESSIONS

### Next Steps
Proceed to tasks generation: /tasks command will create `tasks.md` enumerating contract, model, service, and integration test tasks per design.