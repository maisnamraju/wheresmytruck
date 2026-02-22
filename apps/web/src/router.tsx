import {
  createRouter,
  createRoute,
  createRootRoute,
  redirect,
  Outlet,
} from '@tanstack/react-router';
import { AppLayout } from '@/layouts/app-layout';
import { LoginPage } from '@/pages/login';
import { DashboardPage } from '@/pages/dashboard';
import { OrganizationsPage } from '@/pages/master/organizations';
import { UsersPage } from '@/pages/master/users';
import { VehiclesPage } from '@/pages/master/vehicles';
import { DistributorsPage } from '@/pages/master/distributors';
import { PlantsPage } from '@/pages/master/plants';
import { AllocationsPage } from '@/pages/allocations';
import { ConfirmationsPage } from '@/pages/confirmations';
import DeliveryStatusPage from '@/pages/delivery-status';
import { PodPage } from '@/pages/pod';
import { CostClaimsPage } from '@/pages/cost-claims';
import { useAuthStore } from '@/stores/auth';

// Root route
const rootRoute = createRootRoute({
  component: () => <Outlet />,
});

// Login route (public)
const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  component: LoginPage,
  beforeLoad: () => {
    const { isAuthenticated } = useAuthStore.getState();
    if (isAuthenticated) {
      throw redirect({ to: '/dashboard' });
    }
  },
});

// Authenticated layout route
const authenticatedRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'authenticated',
  component: () => (
    <AppLayout>
      <Outlet />
    </AppLayout>
  ),
  beforeLoad: () => {
    const { isAuthenticated } = useAuthStore.getState();
    if (!isAuthenticated) {
      throw redirect({ to: '/login' });
    }
  },
});

// Index route - redirect to dashboard
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/dashboard' });
  },
});

// Dashboard
const dashboardRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/dashboard',
  component: DashboardPage,
});

// Master Data routes
const masterOrganizationsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/master/organizations',
  component: OrganizationsPage,
});

const masterUsersRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/master/users',
  component: UsersPage,
});

const masterVehiclesRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/master/vehicles',
  component: VehiclesPage,
});

const masterDistributorsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/master/distributors',
  component: DistributorsPage,
});

const masterPlantsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/master/plants',
  component: PlantsPage,
});

// Phase 2 routes
const allocationsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/allocations',
  component: AllocationsPage,
});

const confirmationsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/confirmations',
  component: ConfirmationsPage,
});

// Phase 3 routes
const deliveryStatusRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/delivery-status',
  component: DeliveryStatusPage,
});

// Phase 5 routes
const podRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/pod',
  component: PodPage,
});

const costClaimsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/cost-claims',
  component: CostClaimsPage,
});

// Build the route tree
const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  authenticatedRoute.addChildren([
    dashboardRoute,
    masterOrganizationsRoute,
    masterUsersRoute,
    masterVehiclesRoute,
    masterDistributorsRoute,
    masterPlantsRoute,
    allocationsRoute,
    confirmationsRoute,
    deliveryStatusRoute,
    podRoute,
    costClaimsRoute,
  ]),
]);

// Create the router
export const router = createRouter({ routeTree });

// Type registration for type-safe routing
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
