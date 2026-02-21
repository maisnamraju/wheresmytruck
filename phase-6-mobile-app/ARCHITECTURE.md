# Phase 6 - Mobile App (Responsive Web / PWA)

## Goal
Build a mobile-optimized interface for field operations (drivers and krani). Rather than a separate React Native app, this phase builds a Progressive Web App (PWA) using the same React codebase — reducing maintenance burden while providing native-like mobile experience.

## Duration: Weeks 14-16

## Depends On: All previous phases (the mobile app consumes the same API)

---

## 1. Why PWA Instead of Native

| Factor | PWA | React Native |
|--------|-----|-------------|
| **Codebase** | Same React repo, shared components | Separate codebase |
| **Deployment** | Instant (web deploy) | App store review cycle |
| **Camera access** | Yes (MediaDevices API) | Yes |
| **Offline** | Service Worker | Native capability |
| **Installation** | Add to Home Screen | Play Store / APK sideload |
| **Maintenance** | One team | Needs mobile-specific knowledge |

Given this is a logistics tool (not consumer app), PWA provides sufficient mobile capability without the overhead of a native app. Drivers install it via "Add to Home Screen" on Android Chrome.

If native is required later, the API is already built and the same Zod schemas can be reused with React Native.

---

## 2. PWA Configuration

### Vite PWA Plugin
```typescript
// apps/web/vite.config.ts
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: "Where's My Truck",
        short_name: 'WMT',
        description: 'Fleet Management Control Tower',
        theme_color: '#16a34a',
        background_color: '#ffffff',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/api\..*/i,
            handler: 'NetworkFirst',
            options: { cacheName: 'api-cache', expiration: { maxEntries: 100, maxAgeSeconds: 300 } },
          },
          {
            urlPattern: /\.(png|jpg|jpeg|svg|gif)$/,
            handler: 'CacheFirst',
            options: { cacheName: 'image-cache', expiration: { maxAgeSeconds: 86400 } },
          },
        ],
      },
    }),
  ],
});
```

---

## 3. Responsive Layout Strategy

### Breakpoint System
```
Mobile:  < 768px   → Single column, bottom nav, full-width forms
Tablet:  768-1024px → Sidebar collapsed, cards in grid
Desktop: > 1024px  → Full sidebar, table views (existing Phase 1-5 UI)
```

### Mobile Navigation (Bottom Tab Bar)
```
┌──────────────────────────────────────┐
│  ≡  Where's My Truck       🔍 🔄   │
├──────────────────────────────────────┤
│                                      │
│            Page Content              │
│                                      │
│                                      │
│                                      │
│                                      │
│                                      │
│                                      │
├──────────────────────────────────────┤
│  📦        ✅         🚛        📄  │
│ Allocate  Confirm  Delivery   POD   │
│                     Status          │
└──────────────────────────────────────┘
```

### Layout Component
```typescript
// apps/web/src/layouts/MobileLayout.tsx
export function AppLayout({ children }) {
  const isMobile = useMediaQuery('(max-width: 768px)');

  if (isMobile) {
    return (
      <div className="flex flex-col h-screen">
        <MobileTopBar />
        <main className="flex-1 overflow-y-auto p-4">{children}</main>
        <MobileBottomNav />
      </div>
    );
  }

  return (
    <div className="flex h-screen">
      <DesktopSidebar />
      <main className="flex-1 overflow-y-auto">
        <DesktopTopBar />
        <div className="p-6">{children}</div>
      </main>
    </div>
  );
}
```

---

## 4. Mobile-Specific Pages

### 4a. Allocation (Mobile View)
Matches PDF page 5 "App Based" section.

```
┌──────────────────────────────────────┐
│  ← 🚛  Allocation                   │
├──────────────────────────────────────┤
│  🔍 [Search...]             Q  🔄   │
│                                      │
│  ┌──────────────────────────────┐   │
│  │ Plant Description      DO    │   │
│  │ FFI Cikarang MDC  814583650 │   │
│  │ Name: PT. Sumil              │   │
│  ├──────────────────────────────┤   │
│  │ FFI Cikarang MDC  814583649 │   │
│  │ Name: PT. Sumil              │   │
│  ├──────────────────────────────┤   │
│  │ FFI Cikarang MDC  814583642 │   │
│  │ Name: PT. Sumil              │   │
│  ├──────────────────────────────┤   │
│  │ FFI Cikarang MDC  814579603 │   │
│  │ Name: Bukteria               │   │
│  └──────────────────────────────┘   │
│                                      │
├──────────────────────────────────────┤
│  📦       ✅        🚛        📄    │
│ Allocate Confirm  Delivery   POD    │
└──────────────────────────────────────┘
```

### 4b. Order Confirmation (Mobile View)
Matches PDF pages 6-7 step-by-step flow.

**Step 1: Select menu**
```
┌──────────────────────────────────────┐
│  ≡  🚛                    🔍 🔄    │
├──────────────────────────────────────┤
│                                      │
│  📦 Allocation              ➤      │
│                                      │
│  ✅ Confirmation            ➤      │  ← User taps this
│                                      │
│  🚛 Delivery Status         ➤      │
│                                      │
│  📍 Realtime Tracking       ➤      │
│                                      │
│  📄 Submit Document         ➤      │
│                                      │
│                             »       │
│              Menu                    │
└──────────────────────────────────────┘
```

**Step 2: Select category**
```
┌──────────────────────────────────────┐
│  ←  🚛                              │
├──────────────────────────────────────┤
│  Transporter*                        │
│  PT. Maersk Indonesia                │
│                                      │
│  Category*                           │
│  [GT LAND] [GT SEA] [MT] [STO]      │
│                                      │
│                                      │
│                                      │
│                                      │
│  [Cancel]              [Save]        │
└──────────────────────────────────────┘
```

**Step 3: Select distributor + date**
```
┌──────────────────────────────────────┐
│  ←  🚛                              │
├──────────────────────────────────────┤
│  Transporter*                        │
│  PT. Maersk Indonesia                │
│                                      │
│  Category*                           │
│  [GT LAND] [GT SEA] [MT] [STO]      │
│             ▔▔▔▔▔                    │
│  Distributor*                        │
│  [Select distributor...        ▾]   │
│                                      │
│  Pickup Date*                        │
│  [22/08/2025                   📅]  │
│                                      │
│  [Cancel]              [Save]        │
└──────────────────────────────────────┘
```

**Steps 4-6: Confirm with vehicle details**
```
┌──────────────────────────────────────┐
│  ←  🚛                              │
├──────────────────────────────────────┤
│  Incoterms                      ▲   │
│  [Medan                        ▾]   │
│                                      │
│  Delivery Number*                    │
│  [814536774                      ]   │
│                                      │
│  Pickup Date*                        │
│  [22/08/2025                   📅]  │
│                                      │
│  [Cancel]              [Save]    ▼   │
├──────────────────────────────────────┤
│  Status*                             │
│  [✅ Confirm]  [❌ Not Confirm]      │
├──────────────────────────────────────┤
│  Exception*                          │
│  [Ya]  [Tidak]                       │
│                                      │
│  Vehicle Plat*                       │
│  [                              ]    │
│                                      │
│  Pickup Date*                        │
│  [16/08/2025                   📅]  │
│                                      │
│  Pickup Time*                        │
│  [12:30                        🕐]  │
│                                      │
│  [Cancel]              [Save]        │
└──────────────────────────────────────┘
```

### 4c. Delivery Status (Mobile View)
Matches PDF pages 8-10.

**Sub-menu selection:**
```
┌──────────────────────────────────────┐
│  ←  🚛                    🔍 🔄    │
├──────────────────────────────────────┤
│                                      │
│  🚛 Entrance MDC            ➤  ⟐  │
│                                      │
│  📦 Stuffing Process         ➤  ⟐⟐│
│                                      │
│  🚪 Exit MDC                ➤  ⟐  │
│                                      │
│                                      │
│                                      │
│              Menu                    │
└──────────────────────────────────────┘
```

**Entrance MDC form (mobile):**
```
┌──────────────────────────────────────┐
│  ←  🚛  Entrance MDC                │
├──────────────────────────────────────┤
│  Transporter: PT. Maersk Indonesia   │
│                                      │
│  Category*                           │
│  [GT LAND] [GT SEA] [MT] [STO]      │
│                                      │
│  Delivery Number*                ▲   │
│  [814536774, 814534872,         ]   │
│  [814539393, 814551552          ]   │
│                                      │
│  Vehicle No*                         │
│  [B9902TXT                      ]   │
│                                      │
│  Driver Phone*                       │
│  [                              ]   │
│                                      │
│  Status: [→) IN]                 ▼   │
│                                      │
│  ── Documents ──                     │
│  KTP*    [Ada ●] [Tidak Ada ○]      │
│  SIM*    [Ada ●] [Tidak Ada ○]      │
│  STNK*   [Ada ●] [Tidak Ada ○]     │
│  KIR*    [Ada ●] [Tidak Ada ○]      │
│                                      │
│  Truck Photo*                        │
│  [📷 Take Photo]                     │
│                                      │
│  [Cancel]              [Save]        │
└──────────────────────────────────────┘
```

### 4d. Submit Document / POD (Mobile View)
Matches PDF page 12.

```
┌──────────────────────────────────────┐
│  ←  🚛  Submit Document             │
├──────────────────────────────────────┤
│  Vendor*                             │
│  [SMS                           ]   │
│                                      │
│  Delivery Number*                    │
│  [                              ]   │
│                                      │
│  Distributor*                        │
│  [                              ]   │
│                                      │
│  [Cancel]              [Save]        │
├──────────────────────────────────────┤
│  (After selecting DO)                │
│                                      │
│  Distributor ID                      │
│  [315638                        ]   │
│                                      │
│  Distributor                         │
│  [INDOMARET DC CIREBON         ▾]   │
│                                      │
│  Vehicle No*                         │
│  [                              ]   │
│                                      │
│  POD*                                │
│  [📷 Take Photo]                     │
│                                      │
│  [Cancel]              [Save]        │
└──────────────────────────────────────┘
```

---

## 5. Camera Integration

```typescript
// apps/web/src/hooks/useCamera.ts
export function useCamera() {
  const capturePhoto = async (): Promise<File | null> => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.capture = 'environment'; // Rear camera on mobile

    return new Promise((resolve) => {
      input.onchange = (e) => {
        const file = (e.target as HTMLInputElement).files?.[0] ?? null;
        resolve(file);
      };
      input.click();
    });
  };

  const uploadToGarage = async (file: File, bucket: string): Promise<string> => {
    // 1. Get pre-signed URL
    const { url, key } = await api.post('/uploads/presign', {
      bucket,
      contentType: file.type,
    });
    // 2. Upload directly to Garage
    await fetch(url, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } });
    // 3. Return the S3 key
    return key;
  };

  return { capturePhoto, uploadToGarage };
}
```

---

## 6. Offline Support (Service Worker)

### Offline Queue for Status Updates
When connectivity is lost, status updates are queued in IndexedDB and synced when online:

```typescript
// apps/web/src/lib/offline-queue.ts
import { openDB } from 'idb';

const DB_NAME = 'wmt-offline';
const STORE_NAME = 'pending-actions';

export async function queueAction(action: PendingAction) {
  const db = await openDB(DB_NAME, 1, {
    upgrade(db) { db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true }); },
  });
  await db.add(STORE_NAME, { ...action, createdAt: Date.now() });
}

export async function syncPendingActions() {
  const db = await openDB(DB_NAME, 1);
  const actions = await db.getAll(STORE_NAME);
  for (const action of actions) {
    try {
      await fetch(action.url, { method: action.method, body: JSON.stringify(action.body), headers: action.headers });
      await db.delete(STORE_NAME, action.id);
    } catch {
      break; // Still offline, stop trying
    }
  }
}

// Listen for online event
window.addEventListener('online', syncPendingActions);
```

### What Works Offline
- View cached allocation list
- Fill out delivery status forms (queued for sync)
- Take photos (stored in IndexedDB, uploaded on reconnect)

### What Requires Connectivity
- Real-time tracking map
- Dashboard KPIs
- Initial login

---

## 7. Deliverables Checklist

- [ ] PWA manifest + service worker configuration
- [ ] Responsive layout: desktop sidebar ↔ mobile bottom nav
- [ ] Mobile allocation list view (card-based, matches PDF)
- [ ] Mobile confirmation multi-step form (6 steps from PDF)
- [ ] Mobile delivery status sub-menu (Entrance/Stuffing/Exit)
- [ ] Mobile entrance MDC form with doc checklist + camera
- [ ] Mobile stuffing form with START/FINISH buttons
- [ ] Mobile exit MDC form
- [ ] Mobile POD submission with camera capture
- [ ] Camera integration (rear camera, file upload fallback)
- [ ] Offline queue for status updates (IndexedDB)
- [ ] Automatic sync on reconnect
- [ ] Add to Home Screen prompt
- [ ] Touch-optimized inputs (larger tap targets, mobile-friendly date/time pickers)
