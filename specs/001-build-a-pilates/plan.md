# Implementation Plan: Pilates Studio Management App

**Branch**: `001-build-a-pilates` | **Date**: 27 September 2025 | **Spec**: `/Users/rizz/Desktop/pilates-app/specs/001-build-a-pilates/spec.md`
**Input**: Feature specification from `/specs/001-build-a-pilates/spec.md`

## Execution Flow (/plan command scope)
```
1. Load feature spec from Input path
2. Fill Technical Context (scan for NEEDS CLARIFICATION) – none remain (override to proceed)
3. Fill the Constitution Check section based on the constitution document (placeholder constitution → minimal gates)
4. Evaluate Constitution Check section → PASS (no concrete principles defined yet; note placeholder risk)
5. Execute Phase 0 → research.md (embedded summary below and written to file separately)
6. Execute Phase 1 → contracts, data-model.md, quickstart.md, agent instructions update
7. Re-evaluate Constitution Check section → PASS
8. Plan Phase 2 (describe only)
9. STOP - Ready for /tasks command
```

## Summary
The feature delivers an end‑to‑end Pilates studio management web application with four domains: Client Management, Class Management (enforcing constitution shift/session rules), Dashboard metrics (attendance, revenue, upcoming classes), and Trainer operations (schedule + attendance marking). The implementation will use a React 18 + Vite frontend and an Express + SQLite backend. Core business rules: two daily shifts (Morning 07:00–13:00, Evening 15:00–21:00), 1‑hour sessions, maximum 6 sessions per shift, no trainer overlapping sessions, and package usage tracking tied to attendance. Initial scope focuses on correctness and testability before performance tuning.

## Technical Context
**Language/Version**: Node.js 18+, JavaScript ES2022; React 18 (frontend)  
**Primary Dependencies**: Backend: express, sqlite3/knex (assumed), helmet, cors, compression, supertest (tests). Frontend: react, react-router, Vite build.  
**Storage**: SQLite (file-backed) for all entities (clients, classes, trainers, packages, attendance, enrollments)  
**Testing**: Jest (contract, integration, unit) + supertest for HTTP; frontend later may use React Testing Library (future phase)  
**Target Platform**: Web (browser frontend + local Node server)  
**Project Type**: Web (separate `frontend/` + `backend/` folders)  
**Performance Goals**: Small studio scale (< 5 concurrent users). Page initial load < 2s on local dev; API p95 < 150ms for core endpoints at current scale.  
**Constraints**: Enforce shift/session hard limits; prevent overlapping trainer assignments; maintain data integrity on attendance & package decrements. Keep implementation simple (no microservices) and deterministic for tests.  
**Scale/Scope**: Tens of trainers, hundreds of clients, up to ~100 classes/week. Single time zone.

## Constitution Check
*Current constitution file is placeholder with undefined principle content. Interim gate policy:*
- Test-First: We will author contract & integration tests before or alongside implementation tasks (Phase 2+).
- Simplicity: Single repo, two top-level apps (frontend, backend). No added abstraction layers beyond services + models.
- Observability: Minimal logging (request + error) accepted.

Assessment: PASS (No violations given placeholder; track if future constitution adds stricter mandates.)

## Project Structure
```
backend/
  src/
    api/
      routes/ (auth, clients, classes, trainers, dashboard)
      middleware/ (auth, validation, logging, errorHandler)
    models/ (Client, Class, Trainer, Package, Attendance, Enrollment, PackageAssignment)
    services/ (ClientService, ClassService, TrainerService, AttendanceService, PackageService, DashboardService, EnrollmentService)
    database/ (connection.js, create-schema.js, migrations/, seeds/)
    config/ (environment.js)
  tests/
    contract/
    integration/
    unit/
    test-helpers.js

frontend/
  src/
    components/
      layout/ (MainLayout, Sidebar, TopNav)
      common/ (Button, Modal, Form components - incremental)
    pages/ (Dashboard, ClientManagement, ClassManagement, TrainerPage, Login)
    hooks/ (useAuth)
    services/ (apiClient)
    utils/
  tests/ (future expansion)

specs/001-build-a-pilates/
  spec.md
  plan.md
  research.md
  data-model.md
  quickstart.md
  contracts/
  tasks.md (future /tasks)
```
**Structure Decision**: Web application (frontend + backend) with clear separation of concerns: routes → services → models → database layer. Tests organized by type to support TDD cadence.

## Phase 0: Outline & Research (Completed)
Key Research Decisions:
1. Time & Scheduling Representation
   - Decision: Store times in ISO 8601 strings (UTC) plus derive local shift classification; enforce shift windows at validation layer.
   - Rationale: Simplifies date math and testing; avoids timezone drift.
   - Alternatives: Epoch milliseconds, local naive strings (rejected due to ambiguity, DST issues).
2. Shift & Capacity Enforcement
   - Decision: Validation in ClassService create/update ensures (a) start/end within allowed windows, (b) duration == 60 minutes, (c) per-shift count ≤ 6, (d) no trainer overlap.
   - Rationale: Centralizing in service prevents bypass via direct model writes.
   - Alternatives: DB constraints only (harder for complex overlap logic).
3. Package Usage Decrement Timing
   - Decision: Decrement on marking attendance (only for present clients) to reflect actual utilization.
   - Rationale: Avoids early depletion if client no-shows.
   - Alternatives: Decrement on enrollment (risk of manual adjustments & unused sessions).
4. Attendance Editing
   - Decision: Allow edits until end of same calendar day; store updated timestamp.
   - Rationale: Trainers may correct mistakes; limits retroactive tampering.
   - Alternatives: Immutable after save (too rigid); unlimited edits (audit risk).
5. Revenue Metric Definition
   - Decision (initial): Dashboard revenue = Sum of monetary value of packages sold today (seed future improvement to session-value realization metric).
   - Rationale: Simple to compute; matches sales focus.
6. Overlapping Trainer Sessions
   - Decision: Hard reject create/update if overlap detected (start < other.end AND end > other.start for same trainer).
7. Capacity per Class
   - Decision: Configurable per class (capacity integer, default 8 group / 1 PT) - store in Class; enrollment cannot exceed capacity.
8. Data Integrity & Concurrency
   - Decision: Wrap enrollment + capacity check + insert in a transaction (SQLite immediate transaction) to prevent race in future scaling.
9. Testing Strategy
   - Decision: Contract tests define request/response schema; integration tests cover multi-step flows (e.g., schedule class → enroll client → mark attendance updates package usage & dashboard metric).
10. Error Handling Format
    - Decision: JSON: { error: { code, message, details? } } unified shape.

Status: All research embedded; `research.md` file will reflect these entries.

## Phase 1: Design & Contracts (Planned Outputs Summary)
### Data Model (to be written to data-model.md)
Entities & Fields (concise):
- Client(id, name, email, phone, fitnessLevel, notes, medicalNotes, createdAt, updatedAt)
- Trainer(id, name, email, active, createdAt, updatedAt)
- Package(id, name, sessionCount, priceCents, durationDays, createdAt)
- PackageAssignment(id, clientId, packageId, remainingSessions, purchaseDate, expiryDate)
- Class(id, name, type, trainerId, startTime, endTime, capacity, shift, createdAt, updatedAt)
- ClassEnrollment(id, classId, clientId, createdAt)
- Attendance(id, classId, clientId, status[present|absent], markedAt, updatedAt)
Derived / Validation Rules:
- shift derived from startTime; invariant: duration = 60m.
- remainingSessions decremented when Attendance.status transitions → present (first mark only).
- Cannot enroll if class full OR client already enrolled OR package remainingSessions = 0.
- Cannot create class if shift session count >= 6.
- Cannot create class if trainer overlap.

### API Contracts (contracts/)
Planned Endpoints (versioned /api/v1):
Auth/Session:
- POST /auth/login (email,password) -> 200 { user, role, session } / 401
- POST /auth/logout -> 204
- GET /auth/profile -> 200 { user }
Clients:
- GET /clients?search&status&page&pageSize
- POST /clients
- GET /clients/:id
- PUT /clients/:id
Packages:
- GET /packages
- POST /packages (future extension)
Classes:
- GET /classes?weekStart=YYYY-MM-DD (returns weekly list)
- POST /classes
- GET /classes/:id
- PUT /classes/:id
- GET /trainers/:id/classes?weekStart=YYYY-MM-DD
Enrollments:
- POST /classes/:id/enroll (clientId)
- DELETE /classes/:id/enroll/:clientId (future)
Attendance:
- GET /classes/:id/attendance
- POST /classes/:id/attendance/bulk [{ clientId, status }]
Dashboard:
- GET /dashboard/overview (attendanceToday, revenueToday, upcomingToday[], upcomingWeek[])

### Contract Testing Approach
- Each endpoint gets a contract test validating status codes, schema keys, and error object format.
- Error cases: validation failure (422), unauthorized (401), forbidden (403 - future role separation), not found (404), business rule violation (409).

### Quickstart (quickstart.md)
Will document: environment setup (node, npm install in backend/frontend), running dev servers, running migrations/seeds, executing tests (jest), sample curl flows: create class, enroll client, mark attendance, view dashboard.

### Agent Instructions Update
`.github/copilot-instructions.md` appended with new technology/recent changes (attendance & shift enforcement) while keeping file concise.

## Phase 2: Task Planning Approach (Description Only)
Mapping Strategy:
- Contract Tests First: For each endpoint above create failing contract test stubs.
- Data Model Tasks: Implement migrations + model classes aligned with data-model.md.
- Service Layer: Implement validation & business rules (overlaps, shift limits, attendance decrement logic) with unit tests.
- Integration Flows: End-to-end tests for: Client lifecycle, Class scheduling constraints, Enrollment capacity gating, Attendance marking updating packages & dashboard, Trainer schedule isolation.
- Frontend wiring tasks (if not already implemented) only after backend endpoints stabilized (some frontend already exists; tasks will include alignment/refactor to contracts).
Parallelization: Model creation can proceed in parallel after base migration skeleton; contract tests can be written in parallel; services sequentially layered after models.

## Complexity Tracking
(No violations currently – will revisit if additional abstractions introduced.)

## Progress Tracking
**Phase Status**:
- [x] Phase 0: Research complete (/plan command)
- [x] Phase 1: Design complete (/plan command)
- [ ] Phase 2: Task planning complete (/plan command - describe approach only)
- [ ] Phase 3: Tasks generated (/tasks command)
- [ ] Phase 4: Implementation complete
- [ ] Phase 5: Validation passed

**Gate Status**:
- [x] Initial Constitution Check: PASS
- [x] Post-Design Constitution Check: PASS
- [x] All NEEDS CLARIFICATION resolved (override accepted)
- [ ] Complexity deviations documented (N/A now)

---
*Based on placeholder Constitution (pending real principles adoption)*
