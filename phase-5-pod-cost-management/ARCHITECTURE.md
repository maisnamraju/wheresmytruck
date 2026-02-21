# Phase 5 - POD & Cost Management

## Goal
Implement Proof of Delivery (POD) document submission and the additional cost claim/approval workflow.

## Duration: Weeks 12-13

## Depends On: Phase 3 (delivery statuses), Phase 1 (Garage S3 for documents)

---

## 1. POD (Proof of Delivery) - Submit Document

### Business Context
After delivery is complete, the transporter submits a signed Delivery Order (DO) document as proof that the customer (distributor) received the goods. The DO page must show a visible stamp from the distributor. This applies specifically to MT (Modern Trade) shipments.

### Database Schema

```typescript
// packages/db/src/schema/pod-documents.ts
export const podDocuments = pgTable('pod_documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  deliveryOrderId: uuid('delivery_order_id').references(() => deliveryOrders.id).notNull(),
  tripId: uuid('trip_id').references(() => trips.id),

  // Vendor and distributor info
  vendorOrgId: uuid('vendor_org_id').references(() => organizations.id).notNull(),
  distributorId: uuid('distributor_id').references(() => distributors.id).notNull(),
  distributorName: varchar('distributor_name', { length: 255 }), // Manual override allowed

  // Vehicle info
  vehiclePlate: varchar('vehicle_plate', { length: 20 }).notNull(),

  // Document
  documentKey: varchar('document_key', { length: 500 }).notNull(),  // S3 key in Garage
  documentUrl: varchar('document_url', { length: 1000 }),           // Cached pre-signed URL

  // Status
  status: varchar('status', { length: 30 }).notNull().default('submitted'),
    // 'submitted' | 'verified' | 'rejected'
  verifiedBy: uuid('verified_by').references(() => users.id),
  verifiedAt: timestamp('verified_at'),
  rejectionReason: varchar('rejection_reason', { length: 500 }),

  submittedBy: uuid('submitted_by').references(() => users.id).notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});
```

### POD Submission Flow (matches PDF page 12)
```
1. Open Submit Document menu
2. Select Vendor (auto-filled for vendor users)
3. Enter Delivery Number (DO number)
4. Select/type Distributor name
   - Dropdown of known distributors
   - Free text if not in list
5. Enter vehicle plate number
6. Upload stamped DO page photo
   - Camera capture or file upload
   - Must show distributor stamp clearly
7. Save
```

### API Endpoints

```
GET    /api/pod                    — List POD submissions (filterable)
POST   /api/pod                    — Submit new POD
GET    /api/pod/:id                — Get POD details (includes pre-signed doc URL)
PATCH  /api/pod/:id/verify         — FFI admin verifies POD
PATCH  /api/pod/:id/reject         — FFI admin rejects POD with reason
GET    /api/pod/stats              — POD submission/verification stats
```

### Submit POD Request
```typescript
// POST /api/pod
{
  deliveryOrderId: string;    // DO number lookup → uuid
  doNumber: string;           // For display/search
  distributorId?: string;     // From dropdown
  distributorName: string;    // Manual or from dropdown
  vehiclePlate: string;
  documentKey: string;        // S3 key from pre-signed upload
}
```

### Frontend: Submit Document Page (`/pod`)

```
┌──────────────────────────────────────────────────────────────┐
│  Submit Document - POD Monitoring                            │
├──────────────────────────────────────────────────────────────┤
│  ┌─ POD List ──────────────────────────────────────────────┐ │
│  │ Submitted(45)  Verified(30)  Rejected(3)  All(78)       │ │
│  │                                                          │ │
│  │  ┌──────────────────────────────────────────────────┐   │ │
│  │  │ DO: 814536774  │  Dist: INDOMARET DC CIREBON    │   │ │
│  │  │ Vehicle: B9167TFY  │  Status: ✅ Verified        │   │ │
│  │  │ Submitted: 17 Mar 2025  │  [View Doc 📄]        │   │ │
│  │  └──────────────────────────────────────────────────┘   │ │
│  │  ┌──────────────────────────────────────────────────┐   │ │
│  │  │ DO: 814534872  │  Dist: PT Bina Sari            │   │ │
│  │  │ Vehicle: D9020AG  │  Status: ⏳ Submitted         │   │ │
│  │  │ Submitted: 17 Mar 2025  │  [View Doc 📄]        │   │ │
│  │  └──────────────────────────────────────────────────┘   │ │
│  └──────────────────────────────────────────────────────────┘ │
│                                                              │
│  [+ Submit New POD]                                          │
└──────────────────────────────────────────────────────────────┘
```

### Submit New POD Dialog
```
┌──────────────────────────────────────┐
│  Submit POD                          │
│                                      │
│  Vendor*                             │
│  [SMS (auto-filled)          ]       │
│                                      │
│  Delivery Number*                    │
│  [                           ]       │
│                                      │
│  Distributor*                        │
│  [INDOMARET DC CIREBON    ▾ ]       │
│  (or type manually)                  │
│                                      │
│  Distributor ID                      │
│  [315638 (auto-filled)      ]       │
│                                      │
│  Vehicle No*                         │
│  [                           ]       │
│                                      │
│  POD Document*                       │
│  [📷 Upload Photo]                   │
│  ┌─────────────────────┐            │
│  │   [Preview image]    │            │
│  │   stamped_do.jpg     │            │
│  └─────────────────────┘            │
│                                      │
│  [Cancel]              [Save]        │
└──────────────────────────────────────┘
```

### Document Viewer
When clicking "View Doc", open a dialog with:
- Full-size image of the stamped DO
- Zoom in/out controls
- Download button
- For FFI admins: Verify / Reject buttons

---

## 2. Add Cost Approval

### Business Context
Transporters can claim additional costs beyond the base shipping rate:
- **Overnight**: Driver had to stay overnight due to delays
- **Toll**: Toll road fees incurred
- **Other**: Any additional costs with justification

These claims require approval from FFI before payment.

### Database Schema

```typescript
// packages/db/src/schema/cost-claims.ts
export const costClaims = pgTable('cost_claims', {
  id: uuid('id').primaryKey().defaultRandom(),
  tripId: uuid('trip_id').references(() => trips.id).notNull(),
  deliveryOrderId: uuid('delivery_order_id').references(() => deliveryOrders.id),
  vendorOrgId: uuid('vendor_org_id').references(() => organizations.id).notNull(),

  // Claim details
  claimType: varchar('claim_type', { length: 30 }).notNull(),
    // 'overnight' | 'toll' | 'other'
  amount: decimal('amount', { precision: 12, scale: 2 }).notNull(),
  currency: varchar('currency', { length: 3 }).notNull().default('IDR'),
  description: text('description'),

  // Supporting documents
  documentKeys: jsonb('document_keys').$type<string[]>().default([]),
    // Array of S3 keys for receipts/evidence photos

  // Approval workflow
  status: varchar('status', { length: 30 }).notNull().default('pending'),
    // 'pending' | 'approved' | 'rejected'
  reviewedBy: uuid('reviewed_by').references(() => users.id),
  reviewedAt: timestamp('reviewed_at'),
  reviewNotes: text('review_notes'),

  submittedBy: uuid('submitted_by').references(() => users.id).notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});
```

### API Endpoints

```
GET    /api/cost-claims              — List claims (vendor sees own, FFI sees all)
POST   /api/cost-claims              — Submit new claim
GET    /api/cost-claims/:id          — Get claim details
PATCH  /api/cost-claims/:id/approve  — FFI approves claim
PATCH  /api/cost-claims/:id/reject   — FFI rejects claim with notes
GET    /api/cost-claims/stats        — Summary: pending/approved/rejected totals + amounts
```

### Submit Claim Request
```typescript
// POST /api/cost-claims
{
  tripId: string;
  deliveryOrderId?: string;
  claimType: 'overnight' | 'toll' | 'other';
  amount: number;
  description?: string;
  documentKeys: string[];    // S3 keys for uploaded receipts
}
```

### Frontend: Cost Claims Page (`/cost-claims`)

```
┌──────────────────────────────────────────────────────────────┐
│  Add Cost Approval                                           │
├──────────────────────────────────────────────────────────────┤
│  Summary                                                     │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐       │
│  │ Pending  │ │ Approved │ │ Rejected │ │ Total    │       │
│  │ 12       │ │ 45       │ │ 3        │ │ IDR 45M  │       │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘       │
│                                                              │
│  [+ Submit Claim]                 Filter: [All ▾] [Date ▾]  │
│                                                              │
│  ┌───────────────────────────────────────────────────────┐   │
│  │ Trip: TRIP-20250822001  │  Type: Overnight            │   │
│  │ Amount: IDR 350,000    │  Status: ⏳ Pending          │   │
│  │ Submitted: 17 Mar 2025 │  [View Details]              │   │
│  │ Description: "Driver waited overnight at Madiun..."   │   │
│  └───────────────────────────────────────────────────────┘   │
│  ┌───────────────────────────────────────────────────────┐   │
│  │ Trip: TRIP-20250821005  │  Type: Toll                 │   │
│  │ Amount: IDR 125,000    │  Status: ✅ Approved         │   │
│  │ Submitted: 16 Mar 2025 │  [View Details]              │   │
│  └───────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────┘
```

### Claim Detail / Review Dialog (FFI Admin view)
```
┌──────────────────────────────────────┐
│  Cost Claim Review                   │
│                                      │
│  Trip: TRIP-20250822001              │
│  DO: 814536774                       │
│  Vendor: PT Maersk Indonesia         │
│                                      │
│  Type: Overnight                     │
│  Amount: IDR 350,000                 │
│                                      │
│  Description:                        │
│  Driver waited overnight at Madiun   │
│  distribution center due to late     │
│  unloading schedule.                 │
│                                      │
│  Supporting Documents:               │
│  [📄 receipt_1.jpg] [📄 hotel.jpg]   │
│                                      │
│  ── Admin Review ──                  │
│  Notes:                              │
│  [                              ]    │
│                                      │
│  [Reject]              [Approve]     │
└──────────────────────────────────────┘
```

---

## 3. Notification Integration

When cost claims change status, notify relevant users:

```typescript
// On approval/rejection, publish to Redis
await redis.publish('notifications', JSON.stringify({
  type: 'cost_claim_status',
  recipientOrgId: claim.vendorOrgId,
  claimId: claim.id,
  status: 'approved', // or 'rejected'
  amount: claim.amount,
  tripCode: trip.tripCode,
}));
```

Frontend shows toast notifications via WebSocket for real-time feedback.

---

## 4. Deliverables Checklist

- [ ] pod_documents table + migrations
- [ ] cost_claims table + migrations
- [ ] POD submission endpoint with Garage S3 document upload
- [ ] POD list page with status tabs (submitted, verified, rejected)
- [ ] POD submit dialog with distributor dropdown + manual entry
- [ ] POD document viewer with zoom and download
- [ ] POD verification/rejection workflow (FFI admin)
- [ ] Cost claim submission with type selection (overnight/toll/other)
- [ ] Cost claim receipt upload (multiple files)
- [ ] Cost claim list page with summary stats
- [ ] Cost claim review dialog for FFI admins (approve/reject with notes)
- [ ] Notification events for claim status changes
