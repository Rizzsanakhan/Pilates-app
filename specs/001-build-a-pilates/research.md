# Research: Pilates Studio Management App

**Feature**: Pilates Studio Management App  
**Phase**: 0 - Technology Research & Decisions  
**Date**: 27 September 2025

## Research Overview

This document consolidates technology decisions and research findings for building the Pilates Studio Management App, addressing the technical unknowns identified in the planning phase.

## Key Technology Decisions

### Frontend Framework: React with Vite

**Decision**: React 18+ with Vite as the build tool  
**Rationale**: 
- React provides excellent component reusability for dashboard widgets, forms, and data tables
- Strong ecosystem for calendar components (react-big-calendar) essential for class scheduling
- Vite offers fast development with hot module replacement and optimized production builds
- TypeScript support available for better type safety with business rules

**Alternatives Considered**:
- Vue.js: Good option but React has better calendar/scheduling component ecosystem
- Svelte: Performance benefits but smaller ecosystem for business app components
- Next.js: Overkill for this local deployment scenario, adds unnecessary complexity

### Backend Framework: Express.js

**Decision**: Node.js with Express.js framework  
**Rationale**:
- JavaScript full-stack allows shared code/types between frontend and backend
- Express is lightweight and well-documented with extensive middleware ecosystem
- Easy to implement REST API patterns required for CRUD operations
- Good performance for the expected scale (50+ concurrent users)

**Alternatives Considered**:
- Fastify: Better performance but Express ecosystem is more mature
- NestJS: Over-engineered for this simple CRUD application
- Python/Flask: Would require context switching between languages

### Database: SQLite

**Decision**: SQLite 3 with better-sqlite3 Node.js driver  
**Rationale**:
- No server setup required - perfect for local deployment
- ACID compliance ensures data consistency for class bookings
- Built-in support for datetime operations (critical for shift scheduling)
- Easy backup and migration (single file database)
- Sufficient performance for expected scale (200 clients, 15 trainers)

**Alternatives Considered**:
- PostgreSQL: More robust but requires server setup and maintenance
- MySQL: Similar server requirements without significant benefits
- MongoDB: Document model doesn't fit relational nature of bookings/schedules

### State Management: React Context + Custom Hooks

**Decision**: React Context API with custom hooks for state management  
**Rationale**:
- Built-in solution reduces bundle size and complexity
- Sufficient for moderate state complexity (user auth, current selections)
- Custom hooks can encapsulate business logic (schedule validation, shift limits)
- Easy to upgrade to Redux later if needed

**Alternatives Considered**:
- Redux Toolkit: Adds complexity for current requirements
- Zustand: Lightweight alternative but React Context is sufficient

### UI Component Library: Headless UI + Tailwind CSS

**Decision**: Headless UI components with Tailwind CSS for styling  
**Rationale**:
- Tailwind provides rapid UI development with consistent design system
- Headless UI ensures accessibility compliance (important for studio management)
- Calendar components can be easily styled to match studio branding
- Responsive design built-in for tablet/mobile usage

**Alternatives Considered**:
- Material-UI: Heavy bundle size, harder to customize for studio branding
- Ant Design: Good for admin interfaces but less flexible styling
- Bootstrap: Older approach, less modern development experience

### Authentication Strategy: Simple Session-Based

**Decision**: Express sessions with bcrypt password hashing  
**Rationale**:
- Simple implementation suitable for local deployment
- Clear distinction between studio owners and trainers
- No external dependencies or services required
- Easy to implement role-based access control

**Alternatives Considered**:
- JWT tokens: More complex, unnecessary for local single-domain deployment
- OAuth: External service dependency not suitable for local deployment

### Testing Strategy: Vitest + Jest + Playwright

**Decision**: 
- Frontend: Vitest with React Testing Library
- Backend: Jest with Supertest for API testing
- E2E: Playwright for critical user journeys

**Rationale**:
- Vitest integrates seamlessly with Vite development workflow
- Jest is standard for Node.js API testing with excellent Express integration
- Playwright provides reliable cross-browser testing for business-critical workflows
- Focus on testing business rule enforcement (shift limits, scheduling conflicts)

**Alternatives Considered**:
- Cypress: Good E2E option but Playwright has better debugging tools
- Testing Library only: Insufficient for complex scheduling business logic

## Architecture Patterns

### API Design: RESTful with Resource-Based URLs

**Decision**: Standard REST API with clear resource mapping  
**Rationale**:
- Maps naturally to CRUD operations required by the specification
- Easy to understand and document
- Standard HTTP status codes for error handling
- Can be extended with GraphQL later if needed

**Resource Structure**:
- `/api/clients` - Client management operations
- `/api/classes` - Class scheduling and management
- `/api/trainers` - Trainer management and authentication
- `/api/dashboard` - Aggregated metrics and reports

### Data Validation: Schema-Based with Joi

**Decision**: Joi for request validation with custom business rule validators  
**Rationale**:
- Comprehensive schema validation for complex business rules
- Custom validators for studio constitution rules (shift limits, time slots)
- Clear error messages for frontend validation feedback
- Easy to maintain and extend as business rules evolve

**Alternatives Considered**:
- Yup: Good option but Joi has more robust business rule validation features
- Manual validation: Too error-prone for complex scheduling rules

### Error Handling: Centralized Middleware

**Decision**: Custom Express error handling middleware with structured error responses  
**Rationale**:
- Consistent error format for frontend consumption
- Centralized logging and monitoring
- Business rule violations clearly distinguished from technical errors
- User-friendly error messages for studio staff

## Performance Considerations

### Database Optimization

**Strategy**: 
- Indexes on frequently queried fields (client names, class dates, trainer IDs)
- Connection pooling with better-sqlite3
- Prepared statements for repeated queries

### Frontend Optimization

**Strategy**:
- Code splitting by page routes
- Lazy loading for calendar components
- Optimistic updates for better UX during booking operations
- Client-side caching for relatively static data (trainers, packages)

### API Performance

**Strategy**:
- Response compression middleware
- Caching headers for static configuration data
- Batch operations for attendance marking
- Database query optimization for dashboard metrics

## Security Considerations

### Data Protection

**Strategy**:
- Input sanitization to prevent SQL injection
- Rate limiting for authentication endpoints
- CORS configuration for frontend-only access
- Sensitive data encryption at rest (client health information)

### Access Control

**Strategy**:
- Role-based middleware (owner vs trainer permissions)
- Session timeout for security
- Audit logging for data modifications
- Validation of business rule compliance server-side

## Development Workflow

### Local Development

**Setup**:
- Docker Compose for consistent development environment
- Hot reload for both frontend and backend
- Database seeding scripts for testing
- Environment variable management with dotenv

### Code Quality

**Standards**:
- ESLint + Prettier for code formatting
- Husky pre-commit hooks for quality gates
- TypeScript for better type safety (optional enhancement)
- API documentation with OpenAPI/Swagger

## Migration and Deployment

### Database Migration Strategy

**Approach**:
- Version-controlled migration scripts
- Backup automation before migrations
- Rollback procedures for failed updates
- Data validation after migrations

### Deployment Strategy

**Approach**:
- Single server deployment with PM2 process management
- Automated backup scheduling
- Health check endpoints for monitoring
- Simple update process with minimal downtime

## Additional Phase 0 Consolidated Decisions (Appended)

### Overlapping Trainer Sessions
- Decision: Reject create/update with HTTP 409 if overlap for same trainer.
- Rationale: Prevent double booking and downstream attendance conflicts.
- Alternatives: Allow with warning (operational risk), auto-shift (implicit mutation unacceptable).

### Attendance Editing Window
- Decision: Allow edits until local day end; persist updatedAt.
- Rationale: Trainers can correct mistakes; prevents historical tampering.
- Alternatives: Immutable (too rigid), unlimited edits (audit risk).

### Package Remaining Session Decrement
- Decision: Decrement only when marking attendance present (first transition from absent/unset to present).
- Rationale: Avoid penalizing no-shows; matches actual utilization.
- Alternatives: Decrement at enrollment (overconsumption risk), at class end (race conditions if delayed).

### Revenue Metric Scope
- Decision: revenueToday = sum of package purchase prices created today.
- Rationale: Simple, directly tied to sales; defers complex accrual logic.
- Alternatives: Amortized per session (needs historical distribution), recognized-on-attendance (dual tracking complexity).

### Error Envelope
- Decision: { error: { code, message, details? } } for all non-2xx responses.
- Rationale: Predictable frontend handling and contract tests.
- Alternatives: Mixed shapes (harder to parse consistently).

### Transactions for Enrollment
- Decision: Use transaction wrapping capacity check + insert.
- Rationale: Prevent oversubscription on concurrent enrollment attempts.
- Alternatives: No transaction (race condition risk).

### Shift Derivation
- Decision: Derive shift as enum {MORNING, EVENING} from startTime at service layer.
- Rationale: Reduces stored redundancy while enabling indexed filtering if later persisted.
- Alternatives: Store raw shift string only (derivation still needed for validation).

### Time Storage
- Decision: Persist ISO 8601 UTC; convert to local display in frontend.
- Rationale: Eliminates DST edge issues in backend logic.
- Alternatives: Local naive timestamps (ambiguous at DST boundaries).

---

**Research Status**: ✅ Complete  
**Next Phase**: Design & Contracts (Phase 1)