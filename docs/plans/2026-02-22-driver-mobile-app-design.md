# Driver Mobile App (PWA) - Design Document

**Date:** 2026-02-22
**Status:** Approved

## Overview

A mobile-optimized React PWA for drivers in the Where's My Truck fleet management system. The app provides a dashboard-first experience where drivers can view their daily stats, manage assigned trips, progress through the 9-stage delivery state machine, submit proof of delivery, and broadcast GPS location in real-time.

## Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Platform | React PWA | Shares existing stack, no app store needed, fast to build |
| Offline support | Online only | Simplest approach, sufficient for current needs |
| App location | `apps/driver` in monorepo | Clean separation from admin web app, shares packages |
| GPS tracking | Real-time (30s interval) | Enables live tracking on admin dashboard |
| Cost claims | Vendor planner only | Driver focuses on delivery operations + POD |

## Architecture

| Aspect | Decision |
|--------|----------|
| Framework | React 18 + Vite |
| Routing | TanStack Router |
| Server state | TanStack Query |
| Client state | Zustand (auth, GPS) |
| UI | Tailwind CSS + shadcn/ui (mobile-first) |
| Forms | React Hook Form + Zod |
| Auth | Same JWT flow as web app |
| Photos | Native camera via `<input capture>`, pre-signed S3 upload |
| GPS | `navigator.geolocation.watchPosition()`, 30s POST |
| PWA | Service worker for app shell, web manifest for install |
| Dev port | 5174 |

## Navigation Structure

Bottom tab navigation with 4 tabs:

| Tab | Icon | Purpose |
|-----|------|---------|
| Home | Home | Dashboard with today's stats + quick actions |
| Trips | Truck | List of assigned trips (active/upcoming/done) |
| Track | MapPin | GPS tracking toggle + status |
| Profile | User | Driver info, logout |

### Screen Flow

```
Home (dashboard)
  └─ Tap active trip card → Trip Detail
       └─ Tap "Update Status" → Status Update Form
       └─ Tap "Submit POD" → POD Camera Screen

Trips (list with Active/Upcoming/Done tabs)
  └─ Tap any trip → Trip Detail

Track (GPS toggle + stats)

Profile (driver info + logout)
```

## Screen Designs

### 1. Home Dashboard

Top-to-bottom layout:
- **Header:** Greeting + driver name, vehicle plate, org name
- **Stat cards (3):** Active Trips | Pending Today | Done Today
- **GPS indicator:** Tracking status + last broadcast time
- **Active trip card:** Trip code, DO count, route summary, current status, next action, "Update Status" button
- **Next up card:** Next planned trip preview

Data: `GET /api/delivery-status` filtered by driverId + today's date.

### 2. Trips List

Three filter tabs: Active | Upcoming | Done

Each trip card shows:
- Trip code
- DO count + route (origin → destination)
- Status indicator with color (planned=gray, in-progress=yellow, completed=green)
- Timestamp of last update

### 3. Trip Detail

- **Header:** Trip code, vehicle plate, DO count
- **Progress bar:** Visual 6/9 stages indicator
- **Stepper:** All 9 stages listed vertically with checkmarks (done), arrow (current), empty circles (remaining)
- **Update Status button:** Opens form for next valid transition
- **DO cards:** Each delivery order with plant, distributor, volume, weight, individual status
- **Submit POD button:** Appears only when trip DOs reach `completed`

### 4. Status Update Form

Dynamic form per stage:

| Stage | Fields |
|-------|--------|
| Entrance MDC | Vehicle plate verification (auto-filled), driver phone, document checklist (KTP/SIM/STNK/KIR toggles), truck photo (camera) |
| Stuffing Start | Auto-timestamp, optional notes |
| Stuffing Finish | Auto-timestamp, optional notes |
| Exit MDC | Exit volume (CBM), exit vehicle plate, exit driver phone |
| Arrival Destination | Auto-timestamp, auto GPS coordinates |
| Unloading Start | Auto-timestamp, optional notes |
| Unloading Finish | Auto-timestamp, optional notes |
| Completed | Auto-timestamp |

Photo capture: `<input type="file" accept="image/*" capture="environment">` → preview → upload via pre-signed URL → store document key in transition metadata.

API: `PATCH /api/delivery-status/:id/{stage-endpoint}`

### 5. POD Submission

- Select DO from completed trip
- Capture/select delivery receipt photo
- Upload to Garage `pod-documents` bucket via pre-signed URL
- Submit via `POST /api/pod`
- Shows status (submitted/verified/rejected) with rejection reason if applicable
- Allows resubmission on rejection

### 6. GPS Track Screen

- Large toggle with ON/OFF state indicator
- Broadcasting interval: every 30 seconds
- Current position display (lat, lng, accuracy)
- Last broadcast timestamp
- Active trip reference
- Today's stats: broadcasts sent, uptime, estimated distance

### 7. Profile Screen

- Driver name, email, phone
- Organization name
- Assigned vehicle (plate, capacity CBM/KG)
- Monthly stats: trips completed, DOs delivered, PODs submitted
- App version
- Logout button

## GPS Tracking System

### Client-side
1. Driver toggles ON → `navigator.geolocation.watchPosition()` with high accuracy
2. Every 30 seconds, POST position to server
3. Auto-prompt to enable on `entrance_mdc` transition
4. Auto-suggest disable on `completed` transition

### Server-side (new endpoints)
- `POST /api/tracking/location` — accepts GPS payload, stores in Redis (latest) + PostgreSQL (history)
- `GET /api/tracking/latest/:tripId` — returns latest position for admin dashboard

### GPS Payload
```json
{
  "tripId": "uuid",
  "latitude": -6.5921,
  "longitude": 106.8942,
  "accuracy": 12,
  "speed": 45,
  "heading": 180,
  "timestamp": "2026-02-22T14:32:00Z"
}
```

### Redis key pattern
`tracking:trip:{tripId}` — stores latest position JSON with 1-hour TTL.

## New Backend Additions

### New DB table: `location_logs`

| Column | Type | Description |
|--------|------|-------------|
| id | uuid | Primary key |
| tripId | uuid | FK to trips |
| driverId | uuid | FK to users |
| latitude | decimal(10,7) | GPS latitude |
| longitude | decimal(10,7) | GPS longitude |
| accuracy | decimal(6,1) | GPS accuracy in meters |
| speed | decimal(5,1) | Speed in km/h (nullable) |
| heading | decimal(5,1) | Heading in degrees (nullable) |
| timestamp | timestamptz | Client-side timestamp |
| createdAt | timestamptz | Server receipt time |

### New API endpoints
- `POST /api/tracking/location` — driver role, org-scoped
- `GET /api/tracking/latest/:tripId` — any authenticated role

## Shared Code Reuse

| Package | What's reused |
|---------|---------------|
| `packages/shared` | Zod schemas, TypeScript types, constants, `VALID_TRANSITIONS` |
| `packages/db` | Drizzle schema types (frontend uses types only, no direct DB) |
| `packages/s3` | Pre-signed URL generation patterns (server-side only) |

## PWA Configuration

- **Web manifest:** App name, icons, theme color, display: standalone
- **Service worker:** App shell caching (HTML/JS/CSS), no data caching (online-only)
- **Install prompt:** Show "Add to Home Screen" banner on first visit
