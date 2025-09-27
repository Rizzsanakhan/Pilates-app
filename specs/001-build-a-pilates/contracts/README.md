# API Contracts Overview

**Feature**: Pilates Studio Management App  
**Phase**: 1 - API Design  
**Date**: 27 September 2025

## API Design Principles

- RESTful resource-based URLs
- Consistent JSON request/response format
- Standard HTTP status codes
- Role-based access control
- Request validation with detailed error messages

## Base URL Structure

```
Base URL: http://localhost:3000/api
Authentication: Session-based (Express sessions)
Content-Type: application/json
```

## Authentication Endpoints

### POST /api/auth/login
Login trainer or owner to the system.

**Request**:
```json
{
  "email": "trainer@studio.com",
  "password": "securePassword123"
}
```

**Response 200**:
```json
{
  "success": true,
  "data": {
    "trainer": {
      "id": 1,
      "firstName": "John",
      "lastName": "Smith",
      "email": "trainer@studio.com",
      "role": "trainer",
      "specializations": ["beginner", "advanced"]
    }
  },
  "message": "Login successful"
}
```

**Response 401**:
```json
{
  "success": false,
  "error": {
    "code": "INVALID_CREDENTIALS",
    "message": "Invalid email or password"
  }
}
```

### POST /api/auth/logout
Logout current user and destroy session.

**Response 200**:
```json
{
  "success": true,
  "message": "Logout successful"
}
```

### GET /api/auth/profile
Get current logged-in user profile.

**Response 200**:
```json
{
  "success": true,
  "data": {
    "trainer": {
      "id": 1,
      "firstName": "John",
      "lastName": "Smith",
      "email": "trainer@studio.com",
      "role": "trainer",
      "specializations": ["beginner", "advanced"]
    }
  }
}
```

**Response 401**:
```json
{
  "success": false,
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Authentication required"
  }
}
```

---

## Standard Response Format

All API responses follow this consistent format:

**Success Response**:
```json
{
  "success": true,
  "data": { /* Response payload */ },
  "message": "Operation completed successfully",
  "meta": { /* Optional metadata like pagination */ }
}
```

**Error Response**:
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error message",
    "details": { /* Optional additional error details */ }
  }
}
```

## Error Codes

- `VALIDATION_ERROR`: Request data validation failed
- `UNAUTHORIZED`: Authentication required
- `FORBIDDEN`: Insufficient permissions
- `NOT_FOUND`: Requested resource not found
- `BUSINESS_RULE_VIOLATION`: Studio constitution or business rule violation
- `CAPACITY_EXCEEDED`: Class or shift capacity limits exceeded
- `SCHEDULE_CONFLICT`: Trainer scheduling conflict
- `PACKAGE_INSUFFICIENT`: Client has no remaining sessions
- `INTERNAL_ERROR`: Server error

## Role-Based Access Control

**Owner Role**: Full access to all endpoints
**Trainer Role**: Limited access based on ownership (own classes, assigned clients)

Access control is enforced at the middleware level before reaching endpoint handlers.

---

**Contract Files**:
- [clients.yaml](./clients.yaml) - Client management endpoints
- [classes.yaml](./classes.yaml) - Class scheduling endpoints  
- [trainers.yaml](./trainers.yaml) - Trainer management endpoints
- [dashboard.yaml](./dashboard.yaml) - Dashboard metrics endpoints

**Status**: ✅ Complete