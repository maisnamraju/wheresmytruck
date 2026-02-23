import {
  createRouter,
  createRoute,
  createRootRoute,
  redirect,
  Outlet,
} from '@tanstack/react-router';
import { hasAccess, ROLE_PERMISSIONS, UserRole } from '@wmt/shared';
import { AppLayout } from '@/layouts/app-layout';
import { LoginPage } from '@/pages/login';
import { ForbiddenPage } from '@/pages/forbidden';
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
import { TeamPage } from '@/pages/team';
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

// Index route - redirect to first allowed route
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    const { isAuthenticated, user } = useAuthStore.getState();
    if (!isAuthenticated) throw redirect({ to: '/login' });
    const permissions = ROLE_PERMISSIONS[user?.role as UserRole] || [];
    const firstRoute = permissions.includes('*') ? '/dashboard' : (permissions[0] || '/forbidden');
    throw redirect({ to: firstRoute });
  },
});

// Forbidden route
const forbiddenRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/forbidden',
  component: ForbiddenPage,
});

// Dashboard
const dashboardRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/dashboard',
  component: DashboardPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState();
    if (!user || !hasAccess(user.role, '/dashboard')) {
      throw redirect({ to: '/forbidden' });
    }
  },
});

// Master Data routes
const masterOrganizationsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/master/organizations',
  component: OrganizationsPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState();
    if (!user || !hasAccess(user.role, '/master/organizations')) {
      throw redirect({ to: '/forbidden' });
    }
  },
});

const masterUsersRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/master/users',
  component: UsersPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState();
    if (!user || !hasAccess(user.role, '/master/users')) {
      throw redirect({ to: '/forbidden' });
    }
  },
});

const masterVehiclesRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/master/vehicles',
  component: VehiclesPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState();
    if (!user || !hasAccess(user.role, '/master/vehicles')) {
      throw redirect({ to: '/forbidden' });
    }
  },
});

const masterDistributorsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/master/distributors',
  component: DistributorsPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState();
    if (!user || !hasAccess(user.role, '/master/distributors')) {
      throw redirect({ to: '/forbidden' });
    }
  },
});

const masterPlantsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/master/plants',
  component: PlantsPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState();
    if (!user || !hasAccess(user.role, '/master/plants')) {
      throw redirect({ to: '/forbidden' });
    }
  },
});

const masterProductsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/master/products',
  component: ProductsPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState();
    if (!user || !hasAccess(user.role, '/master/products')) {
      throw redirect({ to: '/forbidden' });
    }
  },
});

const masterVehicleTypesRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/master/vehicle-types',
  component: VehicleTypesPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState();
    if (!user || !hasAccess(user.role, '/master/vehicle-types')) {
      throw redirect({ to: '/forbidden' });
    }
  },
});

// Phase 2 routes
const allocationsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/allocations',
  component: AllocationsPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState();
    if (!user || !hasAccess(user.role, '/allocations')) {
      throw redirect({ to: '/forbidden' });
    }
  },
});

const confirmationsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/confirmations',
  component: ConfirmationsPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState();
    if (!user || !hasAccess(user.role, '/confirmations')) {
      throw redirect({ to: '/forbidden' });
    }
  },
});

// Phase 3 routes
const deliveryStatusRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/delivery-status',
  component: DeliveryStatusPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState();
    if (!user || !hasAccess(user.role, '/delivery-status')) {
      throw redirect({ to: '/forbidden' });
    }
  },
});

// Phase 5 routes
const podRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/pod',
  component: PodPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState();
    if (!user || !hasAccess(user.role, '/pod')) {
      throw redirect({ to: '/forbidden' });
    }
  },
});

const costClaimsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/cost-claims',
  component: CostClaimsPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState();
    if (!user || !hasAccess(user.role, '/cost-claims')) {
      throw redirect({ to: '/forbidden' });
    }
  },
});

// Phase 4 routes
const pengirimanDaratRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/pengiriman/darat',
  component: () => <PengirimanPage mode="darat" />,
  beforeLoad: () => {
    const { user } = useAuthStore.getState();
    if (!user || !hasAccess(user.role, '/pengiriman/darat')) {
      throw redirect({ to: '/forbidden' });
    }
  },
});

const pengirimanLautRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/pengiriman/laut',
  component: () => <PengirimanPage mode="laut" />,
  beforeLoad: () => {
    const { user } = useAuthStore.getState();
    if (!user || !hasAccess(user.role, '/pengiriman/laut')) {
      throw redirect({ to: '/forbidden' });
    }
  },
});

const pengirimanUdaraRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/pengiriman/udara',
  component: () => <PengirimanPage mode="udara" />,
  beforeLoad: () => {
    const { user } = useAuthStore.getState();
    if (!user || !hasAccess(user.role, '/pengiriman/udara')) {
      throw redirect({ to: '/forbidden' });
    }
  },
});

const perencanaanRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/perencanaan',
  component: PerencanaanPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState();
    if (!user || !hasAccess(user.role, '/perencanaan')) {
      throw redirect({ to: '/forbidden' });
    }
  },
});

const broadcastOrdersRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/broadcast-orders',
  component: BroadcastOrdersPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState();
    if (!user || !hasAccess(user.role, '/broadcast-orders')) {
      throw redirect({ to: '/forbidden' });
    }
  },
});

const operasionalRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/operasional',
  component: OperasionalPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState();
    if (!user || !hasAccess(user.role, '/operasional')) {
      throw redirect({ to: '/forbidden' });
    }
  },
});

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

// Build the route tree
const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  authenticatedRoute.addChildren([
    forbiddenRoute,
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
    teamRoute,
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
