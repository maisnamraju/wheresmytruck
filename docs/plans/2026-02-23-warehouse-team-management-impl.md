# Warehouse Team Management Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Allow receiver_manager users to create and manage receiver_assistant users within their organization via a new "Kelola Tim" page.

**Architecture:** New `/api/team/assistants` backend routes restricted to receiver_manager, auto-scoping organizationId and role. New `/team` frontend page with table + create dialog, following existing patterns from the users master page.

**Tech Stack:** Elysia.js routes, Drizzle ORM, React + TanStack Query + react-hook-form + shadcn/ui

---

### Task 1: Add /team permission to receiver_manager role

**Files:**
- Modify: `packages/shared/src/constants.ts:200-204`

**Step 1: Add `/team` to ROLE_PERMISSIONS for receiver_manager**

In `packages/shared/src/constants.ts`, update the `RECEIVER_MANAGER` entry in `ROLE_PERMISSIONS`:

```typescript
[UserRole.RECEIVER_MANAGER]: [
  '/dashboard',
  '/delivery-status',
  '/pod',
  '/team',
],
```

**Step 2: Commit**

```bash
git add packages/shared/src/constants.ts
git commit -m "feat: add /team permission to receiver_manager role"
```

---

### Task 2: Create backend team routes

**Files:**
- Create: `apps/api/src/routes/team.ts`
- Modify: `apps/api/src/index.ts:27,63`

**Step 1: Create `apps/api/src/routes/team.ts`**

```typescript
import { Elysia, t } from 'elysia';
import { eq, and, count } from 'drizzle-orm';
import { db } from '@wmt/db';
import { users } from '@wmt/db';
import { UserRole } from '@wmt/shared';
import { jwtPlugin } from '../middleware/auth';
import {
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';

function omitPassword(user: typeof users.$inferSelect) {
  const { passwordHash, ...rest } = user;
  return rest;
}

export const teamRoutes = new Elysia({ prefix: '/team' })
  .use(jwtPlugin)
  // List receiver_assistant users in manager's org
  .get(
    '/assistants',
    async ({ query, user: currentUser }) => {
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);
      const offset = getPaginationOffset(page, limit);

      const conditions = and(
        eq(users.role, UserRole.RECEIVER_ASSISTANT),
        eq(users.organizationId, currentUser.organizationId!)
      );

      const [data, totalResult] = await Promise.all([
        db
          .select()
          .from(users)
          .where(conditions)
          .orderBy(getSortOrder(users.name, 'asc'))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(users)
          .where(conditions),
      ]);

      return paginatedResponse(data.map(omitPassword), totalResult[0].count, page, limit);
    },
    {
      role: [UserRole.RECEIVER_MANAGER],
      query: t.Object({
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
      }),
    }
  )
  // Create a receiver_assistant user in manager's org
  .post(
    '/assistants',
    async ({ body, user: currentUser, set }) => {
      // Check for duplicate email
      const existing = await db.query.users.findFirst({
        where: eq(users.email, body.email),
      });
      if (existing) {
        set.status = 409;
        return { error: 'Email already in use' };
      }

      const passwordHash = await Bun.password.hash(body.password);

      const [user] = await db
        .insert(users)
        .values({
          email: body.email,
          passwordHash,
          name: body.name,
          role: UserRole.RECEIVER_ASSISTANT,
          organizationId: currentUser.organizationId!,
          phone: body.phone,
        })
        .returning();

      set.status = 201;
      return omitPassword(user);
    },
    {
      role: [UserRole.RECEIVER_MANAGER],
      body: t.Object({
        email: t.String({ format: 'email' }),
        password: t.String({ minLength: 6 }),
        name: t.String({ minLength: 1 }),
        phone: t.Optional(t.String()),
      }),
    }
  )
  // Update a receiver_assistant user (name, phone, isActive)
  .patch(
    '/assistants/:id',
    async ({ params, body, user: currentUser, set }) => {
      const existing = await db.query.users.findFirst({
        where: eq(users.id, params.id),
      });
      if (!existing) {
        set.status = 404;
        return { error: 'User not found' };
      }
      // Ensure target is a receiver_assistant in the same org
      if (
        existing.role !== UserRole.RECEIVER_ASSISTANT ||
        existing.organizationId !== currentUser.organizationId
      ) {
        set.status = 403;
        return { error: 'Not allowed to modify this user' };
      }

      const [updated] = await db
        .update(users)
        .set({ ...body, updatedAt: new Date() })
        .where(eq(users.id, params.id))
        .returning();

      return omitPassword(updated);
    },
    {
      role: [UserRole.RECEIVER_MANAGER],
      params: t.Object({ id: t.String() }),
      body: t.Object({
        name: t.Optional(t.String({ minLength: 1 })),
        phone: t.Optional(t.String()),
        isActive: t.Optional(t.Boolean()),
      }),
    }
  );
```

**Step 2: Register team routes in `apps/api/src/index.ts`**

Add import at top (after line 27):
```typescript
import { teamRoutes } from './routes/team';
```

Add `.use(teamRoutes)` inside the `/api` group (after line 63, before the closing parenthesis):
```typescript
.use(teamRoutes)
```

**Step 3: Commit**

```bash
git add apps/api/src/routes/team.ts apps/api/src/index.ts
git commit -m "feat: add team management API routes for receiver_manager"
```

---

### Task 3: Create frontend Team page

**Files:**
- Create: `apps/web/src/pages/team.tsx`

**Step 1: Create `apps/web/src/pages/team.tsx`**

Follow the exact same pattern as `apps/web/src/pages/master/users.tsx` but simplified:
- No role/org select (auto-set on backend)
- Table shows: name, email, phone, status, actions
- Dialog for creating assistant: name, email, password, phone
- Toggle active/inactive via dropdown menu

```typescript
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Search, MoreHorizontal, UserCheck, UserX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { api } from '@/lib/api';

interface Assistant {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
}

interface PaginatedResponse {
  data: Assistant[];
  total: number;
  page: number;
  limit: number;
}

const createAssistantSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  phone: z.string().optional(),
});

type CreateAssistantForm = z.infer<typeof createAssistantSchema>;

export function TeamPage() {
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['team-assistants', { page }],
    queryFn: () =>
      api.get<PaginatedResponse>(`/team/assistants?page=${page}&limit=10`),
  });

  const createMutation = useMutation({
    mutationFn: (data: CreateAssistantForm) => api.post('/team/assistants', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['team-assistants'] });
      setDialogOpen(false);
      reset();
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.patch(`/team/assistants/${id}`, { isActive }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['team-assistants'] });
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateAssistantForm>({
    resolver: zodResolver(createAssistantSchema),
  });

  const onSubmit = (data: CreateAssistantForm) => {
    createMutation.mutate(data);
  };

  const assistants = data?.data || [];
  const total = data?.total || 0;
  const totalPages = Math.ceil(total / 10);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Kelola Tim</h1>
          <p className="text-sm text-muted-foreground">Manage your warehouse assistants</p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Tambah Asisten
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Tambah Asisten Baru</DialogTitle>
              <DialogDescription>Create a new warehouse assistant account.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input id="name" {...register('name')} />
                {errors.name && (
                  <p className="text-sm text-red-500">{errors.name.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" {...register('email')} />
                {errors.email && (
                  <p className="text-sm text-red-500">{errors.email.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input id="password" type="password" {...register('password')} />
                {errors.password && (
                  <p className="text-sm text-red-500">{errors.password.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Phone (optional)</Label>
                <Input id="phone" {...register('phone')} />
              </div>
              {createMutation.isError && (
                <p className="text-sm text-red-500">{(createMutation.error as Error).message}</p>
              )}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'Creating...' : 'Create'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="rounded-md border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-[70px]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8">
                  Loading...
                </TableCell>
              </TableRow>
            ) : assistants.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                  No assistants yet. Click "Tambah Asisten" to add one.
                </TableCell>
              </TableRow>
            ) : (
              assistants.map((assistant) => (
                <TableRow key={assistant.id}>
                  <TableCell className="font-medium">{assistant.name}</TableCell>
                  <TableCell>{assistant.email}</TableCell>
                  <TableCell>{assistant.phone || '-'}</TableCell>
                  <TableCell>
                    <Badge variant={assistant.isActive ? 'default' : 'secondary'}>
                      {assistant.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {assistant.isActive ? (
                          <DropdownMenuItem
                            onClick={() => toggleActiveMutation.mutate({ id: assistant.id, isActive: false })}
                            className="text-red-600"
                          >
                            <UserX className="mr-2 h-4 w-4" />
                            Deactivate
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem
                            onClick={() => toggleActiveMutation.mutate({ id: assistant.id, isActive: true })}
                          >
                            <UserCheck className="mr-2 h-4 w-4" />
                            Activate
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Showing {(page - 1) * 10 + 1} to {Math.min(page * 10, total)} of {total} results
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage(page - 1)}
              disabled={page === 1}
            >
              Previous
            </Button>
            <span className="text-sm">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage(page + 1)}
              disabled={page === totalPages}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/pages/team.tsx
git commit -m "feat: add Kelola Tim page for warehouse team management"
```

---

### Task 4: Register /team route in the router

**Files:**
- Modify: `apps/web/src/router.tsx`

**Step 1: Add import at top (after line 28)**

```typescript
import { TeamPage } from '@/pages/team';
```

**Step 2: Add route definition (after operasionalRoute, around line 318)**

```typescript
const teamRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/team',
  component: TeamPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState();
    if (!user || !hasAccess(user.role, '/team')) {
      throw redirect({ to: '/forbidden' });
    }
  },
});
```

**Step 3: Add teamRoute to the route tree (inside authenticatedRoute.addChildren, after operasionalRoute)**

```typescript
teamRoute,
```

**Step 4: Commit**

```bash
git add apps/web/src/router.tsx
git commit -m "feat: register /team route in frontend router"
```

---

### Task 5: Add "Kelola Tim" to sidebar navigation

**Files:**
- Modify: `apps/web/src/layouts/app-layout.tsx`

**Step 1: Add Users2 icon import (line 20)**

Add `Users2` to the lucide-react import on line 20 (alongside existing `Users`).

**Step 2: Add team nav item to the navigation array (after the Master Data group, around line 91)**

```typescript
{ label: 'Kelola Tim', icon: Users2, href: '/team' },
```

This goes as a top-level item after the Master Data group. The existing `hasAccess` filtering in `AppLayout` (line 239-254) will automatically show/hide it based on role.

**Step 3: Commit**

```bash
git add apps/web/src/layouts/app-layout.tsx
git commit -m "feat: add Kelola Tim to sidebar navigation"
```

---

### Task 6: Verify the feature works end-to-end

**Step 1: Check if app is running**

```bash
lsof -i :5173 && lsof -i :3000
```

If not running, start:
```bash
cd /Users/rajusingh/personal/frisianflag && bun dev
```

**Step 2: Verify API endpoints**

Test the backend by checking the server starts without errors.

**Step 3: Verify frontend**

Open browser and log in as a receiver_manager user. Confirm:
- "Kelola Tim" appears in sidebar
- The page loads with an empty table
- "Tambah Asisten" dialog opens and form submits
- Created assistant appears in the table
- Activate/deactivate toggle works

**Step 4: Commit (if any fixes needed)**

```bash
git add -A
git commit -m "fix: resolve any issues found during testing"
```
