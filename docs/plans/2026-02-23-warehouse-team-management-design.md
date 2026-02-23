# Warehouse Team Management Design

**Date:** 2026-02-23
**Status:** Approved

## Summary

Allow `receiver_manager` users to create and manage `receiver_assistant` users within their own organization via a new "Kelola Tim" page. No changes to `receiver_assistant` permissions — they already have delivery-status and pod access.

## Backend Changes

### New API Endpoints (routes/team.ts)

| Method | Endpoint | Auth | Purpose |
|--------|----------|------|---------|
| GET | `/api/team/assistants` | receiver_manager | List receiver_assistant users in manager's org |
| POST | `/api/team/assistants` | receiver_manager | Create receiver_assistant user in manager's org |
| PATCH | `/api/team/assistants/:id` | receiver_manager | Update assistant (name, phone, isActive) |

### POST /api/team/assistants

- **Input:** `{ email, password, name, phone? }`
- **Auto-set:** `role = receiver_assistant`, `organizationId = user's organizationId`
- **Validation:** email uniqueness, password min 6 chars
- **Response:** 201 Created + user object (no passwordHash)

### GET /api/team/assistants

- **Query params:** `page`, `limit`
- **Filter:** `role = receiver_assistant AND organizationId = user's organizationId`
- **Response:** Paginated user list

### PATCH /api/team/assistants/:id

- **Input:** `{ name?, phone?, isActive? }`
- **Validation:** Target user must be receiver_assistant in same org
- **Response:** Updated user object

## Frontend Changes

### New Route: /team

- **Page:** "Kelola Tim" (Team Management)
- **Access:** receiver_manager only
- **Menu location:** New top-level sidebar item for receiver_manager

### Page Layout

- Table: name, email, phone, active status, actions
- "Tambah Asisten" button -> dialog form (name, email, password, phone)
- Toggle active/inactive per user

## What Stays the Same

- receiver_assistant permissions: delivery-status + pod (already working)
- Admin user creation at /master/users (unchanged)
- All existing roles and route permissions
