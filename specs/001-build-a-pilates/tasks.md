# Tasks: Pilates Studio Management App

**Input**: Design documents from `/specs/001-build-a-pilates/`
**Prerequisites**: plan.md (✅), research.md (✅), data-model.md (✅), contracts/ (✅), quickstart.md (✅)

## Execution Flow (main)
```
1. Load plan.md → extract stack (React 18 + Vite, Express.js, SQLite3)
2. Load optional docs:
   → data-model.md: 7 entities → 7 model tasks
   → contracts/: 4 contract files → 4 contract test tasks (file-scoped)
   → quickstart.md: 8 scenarios → 8 integration test tasks
   → research.md: decisions → setup & infra tasks
3. Generate tasks by category (Setup → Tests → Models → Services → Endpoints → Integration → Polish)
4. Apply rules: tests precede implementation; different files = [P]; same file sequential
5. Number tasks (T001…); build dependency notes
6. Provide parallel execution examples with Task command lines
7. Validate completeness (contracts, entities, scenarios mapped)
8. Output tasks.md
```

## Format
`[ID] [P?] Description (with exact file path)`  
`[P]` = can run in parallel (independent files & dependencies satisfied)

## Path Conventions
Web app: `backend/src/`, `frontend/src/` per implementation plan

---
## Phase 3.1: Setup & Infrastructure
| ID | Task |
|----|------|
| T001 | Establish project structure (backend/, frontend/, specs/) – verify directories exist |
| T002 | Initialize backend dependencies (express, sqlite3/better-sqlite3 or sqlite3, bcryptjs, joi, cors, helmet, morgan) in `backend/package.json` |
| T003 | Initialize frontend with Vite React template + deps (react-router-dom, tailwind, @headlessui/react) in `frontend/package.json` |
| T004 [P] | Configure ESLint + Prettier backend in `backend/.eslintrc.cjs` + formatting script |
| T005 [P] | Configure ESLint + Prettier frontend in `frontend/.eslintrc.cjs` |
| T006 [P] | SQLite connection module in `backend/src/database/connection.js` (WAL mode, pragma setup) |
| T007 [P] | Environment config loader in `backend/src/config/environment.js` (dotenv, required vars validation) |

---
## Phase 3.2: Tests First (TDD) – MUST FAIL INITIALLY
Contract tests are grouped per contract file (rule: each contract file → one contract test task). Integration tests derive from 8 quickstart scenarios.

### Contract Test Tasks (one per contract file)
| ID | Task |
|----|------|
| T008 [P] | Client Management API contract tests (cover 6 endpoints) in `backend/tests/contract/clients.test.js` |
| T009 [P] | Class Management API contract tests (cover 8 endpoints) in `backend/tests/contract/classes.test.js` |
| T010 [P] | Trainer API contract tests (cover 7 endpoints incl. attendance) in `backend/tests/contract/trainers.test.js` |
| T011 [P] | Dashboard API contract tests (cover 3 endpoints) in `backend/tests/contract/dashboard.test.js` |

### Integration (Quickstart Scenarios)
| ID | Scenario |
|----|----------|
| T012 [P] | Scenario 1: Owner enrolls new client (enrollment + package) test in `backend/tests/integration/client-enrollment.test.js` |
| T013 [P] | Scenario 2: Owner searches & views client profile test in `backend/tests/integration/client-management.test.js` |
| T014 [P] | Scenario 3: Owner creates group class test in `backend/tests/integration/class-creation.test.js` |
| T015 [P] | Scenario 4: Shift capacity enforcement test in `backend/tests/integration/business-rules.test.js` |
| T016 [P] | Scenario 5: Trainer login + schedule test in `backend/tests/integration/trainer-attendance.test.js` |
| T017 [P] | Scenario 6: Trainer marks attendance test in `backend/tests/integration/trainer-attendance.test.js` |
| T018 [P] | Scenario 7: Dashboard metrics test in `backend/tests/integration/dashboard-metrics.test.js` |
| T019 [P] | Scenario 8: Package exhaustion & session limits test in `backend/tests/integration/package-tracking.test.js` |

Gate: Do NOT implement models/services/endpoints until T008–T019 exist and fail for unimplemented features.

---
## Phase 3.3: Database Schema & Models
| ID | Task |
|----|------|
| T020 | Initial schema migration (tables for 7 entities) in `backend/src/database/migrations/001-initial-schema.sql` |
| T021 | Indexes & constraints migration in `backend/src/database/migrations/002-indexes.sql` |
| T022 | Seed script (deterministic owner + trainer + sample clients/packages/classes) in `backend/src/database/seeds/sample-data.js` |
| T023 [P] | Client model + validation rules in `backend/src/models/Client.js` |
| T024 [P] | Package model in `backend/src/models/Package.js` |
| T025 [P] | PackageAssignment model (computed fields helpers) in `backend/src/models/PackageAssignment.js` |
| T026 [P] | Trainer model (bcrypt hash, auth helpers, role) in `backend/src/models/Trainer.js` |
| T027 [P] | Class model (shift calc, capacity) in `backend/src/models/Class.js` |
| T028 [P] | ClassEnrollment model (unique constraint logic) in `backend/src/models/ClassEnrollment.js` |
| T029 [P] | Attendance model (session usage semantics) in `backend/src/models/Attendance.js` |

---
## Phase 3.4: Service Layer
| ID | Task |
|----|------|
| T030 [P] | ClientService CRUD/search in `backend/src/services/ClientService.js` |
| T031 [P] | PackageService (assignment, expiration calc) in `backend/src/services/PackageService.js` |
| T032 [P] | TrainerService (auth, schedule queries) in `backend/src/services/TrainerService.js` |
| T033 [P] | ClassService (schedule validation, shift limits) in `backend/src/services/ClassService.js` |
| T034 [P] | EnrollmentService (enroll, capacity, package session decrement) in `backend/src/services/EnrollmentService.js` |
| T035 [P] | AttendanceService (mark attendance, session usage update) in `backend/src/services/AttendanceService.js` |
| T036 [P] | DashboardService (metrics, reporting) in `backend/src/services/DashboardService.js` |
| T037 [P] | Validation utilities (Joi schemas + business rule helpers) in `backend/src/api/validation/index.js` |

---
## Phase 3.5: API Endpoints Implementation
End-to-end route wiring after services exist.
| ID | Task |
|----|------|
| T038 | Auth/session routes (/api/auth/login, logout, profile) in `backend/src/api/routes/auth.js` |
| T039 [P] | Client routes implementation in `backend/src/api/routes/clients.js` |
| T040 [P] | Class routes implementation in `backend/src/api/routes/classes.js` |
| T041 [P] | Trainer routes implementation in `backend/src/api/routes/trainers.js` |
| T042 [P] | Dashboard routes implementation in `backend/src/api/routes/dashboard.js` |

---
## Phase 3.6: Middleware, Infra & Integration
| ID | Task |
|----|------|
| T043 | Auth middleware (session parsing) in `backend/src/api/middleware/auth.js` |
| T044 [P] | Role-based authorization middleware in `backend/src/api/middleware/authorization.js` |
| T045 [P] | Validation middleware using Joi in `backend/src/api/middleware/validation.js` |
| T046 [P] | Error handler middleware in `backend/src/api/middleware/errorHandler.js` |
| T047 [P] | Logging middleware (morgan/winston) in `backend/src/api/middleware/logging.js` |
| T048 [P] | Security config (helmet, rate limiting, CORS) in `backend/src/config/security.js` |
| T049 | Session configuration (store & serialization) in `backend/src/config/session.js` |
| T050 | Express server assembly (mount middleware + routes) in `backend/src/server.js` |
| T051 [P] | Backup & restore utility in `backend/src/utils/backup.js` |

---
## Phase 3.7: Frontend Services & Shared Layer
| ID | Task |
|----|------|
| T052 [P] | API client wrapper (fetch wrapper, error normalization) in `frontend/src/services/apiClient.js` |
| T053 [P] | Auth context + hook in `frontend/src/hooks/useAuth.js` |
| T054 [P] | Client service in `frontend/src/services/clientService.js` |
| T055 [P] | Class service in `frontend/src/services/classService.js` |
| T056 [P] | Trainer service in `frontend/src/services/trainerService.js` |
| T057 [P] | Dashboard service in `frontend/src/services/dashboardService.js` |
| T058 [P] | Common UI components (buttons/forms/modals) in `frontend/src/components/common/` |
| T059 [P] | Layout components (nav/sidebar/header) in `frontend/src/components/layout/` |

---
## Phase 3.8: Frontend Pages & Routing
| ID | Task |
|----|------|
| T060 | App router + protected routes in `frontend/src/App.jsx` |
| T061 [P] | Client Management page in `frontend/src/pages/ClientManagement/` |
| T062 [P] | Class Management page (calendar view) in `frontend/src/pages/ClassManagement/` |
| T063 [P] | Dashboard page in `frontend/src/pages/Dashboard/` |
| T064 [P] | Trainer page (attendance UI) in `frontend/src/pages/TrainerPage/` |
| T065 [P] | Login page in `frontend/src/pages/Login/` |
| T066 [P] | Tailwind base & global styles in `frontend/src/index.css` |

---
## Phase 3.9: Business Rules & Cross-Cutting
| ID | Task |
|----|------|
| T067 | Implement shift capacity & schedule conflict enforcement inside ClassService (final pass) |
| T068 | Package usage & exhaustion automation in AttendanceService |
| T069 | Role-based access e2e verification (owner vs trainer) tests in `backend/tests/integration/access-control.test.js` |
| T070 [P] | Client health considerations alert feature (frontend) |
| T071 [P] | Database transaction wrappers for enrollment + attendance in `backend/src/database/transaction.js` |

---
## Phase 3.10: Quality, Testing & Performance
| ID | Task |
|----|------|
| T072 [P] | Unit tests: validation/business rules `backend/tests/unit/validation.test.js` |
| T073 [P] | Unit tests: date/time utilities `backend/tests/unit/time.test.js` |
| T074 [P] | Unit tests: authentication helpers `backend/tests/unit/auth.test.js` |
| T075 [P] | Frontend component tests (Client Management) `frontend/tests/components/ClientManagement.test.jsx` |
| T076 [P] | Frontend component tests (Class Management) `frontend/tests/components/ClassManagement.test.jsx` |
| T077 [P] | Frontend component tests (Dashboard) `frontend/tests/components/Dashboard.test.jsx` |
| T078 | Performance profiling + target enforcement (<200ms API p95) |
| T079 [P] | OpenAPI generation & docs publishing `backend/docs/api.yaml` |
| T080 [P] | Developer & deployment guide `docs/user-manual.md` |
| T081 | Full quickstart scenario validation run (all 8 scenarios) |

---
## Dependencies (Summary)
Category order: Setup (T001–T007) → Tests (T008–T019) → DB/Models (T020–T029) → Services (T030–T037) → Endpoints (T038–T042) → Middleware/Infra (T043–T051) → Frontend Services (T052–T059) → Frontend Pages (T060–T066) → Business Rules (T067–T071) → Quality/Perf (T072–T081).

Key blocking rules:
- Tests (T008–T019) must exist & fail before implementing T020+
- Migrations (T020–T022) before models (T023–T029)
- Models before services (T030–T037)
- Services before routes (T038–T042)
- Auth middleware (T043, T049) before protected route verification
- Backend endpoints (T038–T042) before frontend API services (T052–T057)
- Frontend services before pages (T060–T066)
- Business rules refinement (T067–T071) after base services/routes

---
## Parallel Execution Examples
Example tasks invocations (agent syntax illustrative):
```
# After T001–T003:
Task: "T004 Configure ESLint backend" & Task: "T005 Configure ESLint frontend" & Task: "T006 SQLite connection" & Task: "T007 Env config"

# Contract tests (can launch together):
Task: "T008 Clients contract tests" | "T009 Classes contract tests" | "T010 Trainers contract tests" | "T011 Dashboard contract tests"

# Model layer (post T020–T022):
Task: "T023 Client model" "T024 Package model" "T025 PackageAssignment model" ... "T029 Attendance model"

# Frontend services (post backend routes):
Task: "T052 API client" "T053 Auth context" "T054 Client service" "T055 Class service" "T056 Trainer service" "T057 Dashboard service"
```

---
## Notes & Guidance
- Keep per-file atomic commits; ensure failing tests confirm red→green cycle.
- Consolidated contract test tasks (1 per contract file) per prompt rule (previous tasks.md had per-endpoint tasks—superseded).
- Use deterministic seeding (T022) for reproducible contract/integration test runs.
- Validate session + role flows early (T038, T043–T045) to prevent cascading failures.
- Performance (T078) should profile real scenario mix (enrollment, schedule listing, dashboard overview).

---
## Validation Checklist
- [ ] All contract files have test task (T008–T011)
- [ ] All entities mapped to model tasks (T023–T029)
- [ ] Tests precede implementation work
- [ ] Parallel tasks touch distinct files
- [ ] Each task lists an exact file path (or directory for page/components)
- [ ] Business rules covered (T015, T033, T067–T071)
- [ ] Quickstart scenarios mapped (T012–T019)
- [ ] Docs & performance tasks present (T078–T080)

**Total Tasks**: 81  
**Parallel-Friendly Tasks**: 60+  
**Contract Endpoints Covered**: 24 via grouped tests  
**Entities**: 7 (all planned)  

---
## Post-Generation Validation & Anomalies (Regenerated 2025-09-27)

### Changes vs Previous Version
1. Contract test tasks consolidated (4 instead of per-endpoint) to align with tasks.prompt rule.
2. Duplicate ID (old T015) eliminated by regeneration; numbering restarted cleanly.
3. Service file naming normalized to PascalCase (mirrors existing codebase files).
4. Added explicit deterministic seed task (T022) instead of proposed post-hoc T101.
5. Auth tasks reorganized: middleware (T043–T045, T049) separated from route implementation (T038) for clearer sequencing.

### Additional Recommended (Optional) Follow-Ups (Not Numbered)
| Label | Purpose |
|-------|---------|
| OPT-A | Add coverage reporting script (nyc / c8) for CI gate |
| OPT-B | Add load test script (k6 or autocannon) for T078 verification |
| OPT-C | Add accessibility audit task (axe) for core pages |

### Readiness Gate Before Moving Past Tests
Ensure T008–T019 fail for missing implementations BEFORE starting T020. If any are green prematurely, inspect that tests assert required behaviors (may need strengthening).

---
### Validation Summary
Structure adheres to tasks.prompt specification, dependencies explicit, and prior anomalies resolved without legacy ID retention (fresh authoritative task list).