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
import { TripListPage } from '@/pages/trips';
import { TripDetailPage } from '@/pages/trip-detail';
import { UpdateStatusPage } from '@/pages/update-status';
import { PodSubmitPage } from '@/pages/pod-submit';
import { TrackPage } from '@/pages/track';
import { ProfilePage } from '@/pages/profile';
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
      throw redirect({ to: '/' });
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

// Dashboard (index)
const indexRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/',
  component: DashboardPage,
});

// Trips list
const tripsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/trips',
  component: TripListPage,
});

// Trip detail
const tripDetailRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/trips/$tripId',
  component: TripDetailPage,
});

// Update status
const updateStatusRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/trips/$tripId/update-status',
  component: UpdateStatusPage,
});

// POD submit
const podSubmitRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/trips/$tripId/pod',
  component: PodSubmitPage,
});

// Track
const trackRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/track',
  component: TrackPage,
});

// Profile
const profileRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/profile',
  component: ProfilePage,
});

// Build the route tree
const routeTree = rootRoute.addChildren([
  loginRoute,
  authenticatedRoute.addChildren([
    indexRoute,
    tripsRoute,
    tripDetailRoute,
    updateStatusRoute,
    podSubmitRoute,
    trackRoute,
    profileRoute,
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
