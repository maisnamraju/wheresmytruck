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
import { ProductsPage } from '@/pages/master/products';
import { VehicleTypesPage } from '@/pages/master/vehicle-types';
import { DistributorsPage } from '@/pages/master/distributors';
import { PlantsPage } from '@/pages/master/plants';
import { AllocationsPage } from '@/pages/allocations';
import { ConfirmationsPage } from '@/pages/confirmations';
import DeliveryStatusPage from '@/pages/delivery-status';
import { PodPage } from '@/pages/pod';
import { CostClaimsPage } from '@/pages/cost-claims';
import { PengirimanPage } from '@/pages/pengiriman';
import { PerencanaanPage } from '@/pages/perencanaan';
import { OperasionalPage } from '@/pages/operasional';
import { BroadcastOrdersPage } from '@/pages/broadcast-orders';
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

const masterProductsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/master/products',
  component: ProductsPage,
});

const masterVehicleTypesRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/master/vehicle-types',
  component: VehicleTypesPage,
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

// Phase 4 routes
const pengirimanDaratRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/pengiriman/darat',
  component: () => <PengirimanPage mode="darat" />,
});

const pengirimanLautRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/pengiriman/laut',
  component: () => <PengirimanPage mode="laut" />,
});

const pengirimanUdaraRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/pengiriman/udara',
  component: () => <PengirimanPage mode="udara" />,
});

const perencanaanRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/perencanaan',
  component: PerencanaanPage,
});

const broadcastOrdersRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/broadcast-orders',
  component: BroadcastOrdersPage,
});

const operasionalRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/operasional',
  component: OperasionalPage,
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
    masterProductsRoute,
    masterVehicleTypesRoute,
    allocationsRoute,
    confirmationsRoute,
    deliveryStatusRoute,
    podRoute,
    costClaimsRoute,
    pengirimanDaratRoute,
    pengirimanLautRoute,
    pengirimanUdaraRoute,
    perencanaanRoute,
    broadcastOrdersRoute,
    operasionalRoute,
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
