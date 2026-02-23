import React, { useState } from 'react';
import { Link, useLocation } from '@tanstack/react-router';
import {
  LayoutDashboard,
  Truck,
  Package,
  Calendar,
  Settings,
  Database,
  Building2,
  Users,
  Users2,
  CarFront,
  Store,
  Factory,
  ChevronDown,
  ChevronRight,
  Search,
  LogOut,
  User,
  Menu,
  Ship,
  Plane,
  ClipboardList,
  CheckCircle,
  Activity,
  FileText,
  DollarSign,
  Radio,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuthStore } from '@/stores/auth';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { cn } from '@/lib/utils';
import { hasAccess } from '@wmt/shared';

interface NavItem {
  label: string;
  icon: React.ElementType;
  href?: string;
  children?: { label: string; href: string; icon: React.ElementType }[];
}

const navigation: NavItem[] = [
  { label: 'Dashboard', icon: LayoutDashboard, href: '/dashboard' },
  {
    label: 'Pengiriman',
    icon: Truck,
    children: [
      { label: 'Darat', href: '/pengiriman/darat', icon: Truck },
      { label: 'Laut', href: '/pengiriman/laut', icon: Ship },
      { label: 'Udara', href: '/pengiriman/udara', icon: Plane },
    ],
  },
  {
    label: 'Pesanan',
    icon: Package,
    children: [
      { label: 'Allocation', href: '/allocations', icon: ClipboardList },
      { label: 'Confirmation', href: '/confirmations', icon: CheckCircle },
      { label: 'Delivery Status', href: '/delivery-status', icon: Activity },
      { label: 'Submit Document', href: '/pod', icon: FileText },
      { label: 'Cost Claims', href: '/cost-claims', icon: DollarSign },
      { label: 'Broadcast Orders', href: '/broadcast-orders', icon: Radio },
    ],
  },
  { label: 'Perencanaan', icon: Calendar, href: '/perencanaan' },
  { label: 'Operasional', icon: Settings, href: '/operasional' },
  {
    label: 'Master Data',
    icon: Database,
    children: [
      { label: 'Organizations', href: '/master/organizations', icon: Building2 },
      { label: 'Users', href: '/master/users', icon: Users },
      { label: 'Vehicles', href: '/master/vehicles', icon: CarFront },
      { label: 'Distributors', href: '/master/distributors', icon: Store },
      { label: 'Plants', href: '/master/plants', icon: Factory },
      { label: 'Products', href: '/master/products', icon: Package },
      { label: 'Vehicle Types', href: '/master/vehicle-types', icon: Truck },
    ],
  },
  { label: 'Kelola Tim', icon: Users2, href: '/team' },
];

// Mobile bottom nav items — key pages for field operations
const mobileNavItems = [
  { label: 'Allocate', icon: ClipboardList, href: '/allocations' },
  { label: 'Confirm', icon: CheckCircle, href: '/confirmations' },
  { label: 'Delivery', icon: Activity, href: '/delivery-status' },
  { label: 'POD', icon: FileText, href: '/pod' },
];

function SidebarItem({ item }: { item: NavItem }) {
  const [expanded, setExpanded] = useState(false);
  const location = useLocation();
  const isActive = item.href
    ? location.pathname === item.href
    : item.children?.some((child) => location.pathname === child.href);

  if (item.children) {
    return (
      <div>
        <button
          onClick={() => setExpanded(!expanded)}
          className={cn(
            'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-green-50 hover:text-green-700',
            isActive && 'text-green-700'
          )}
        >
          <item.icon className="h-5 w-5" />
          <span className="flex-1 text-left">{item.label}</span>
          {expanded ? (
            <ChevronDown className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
          )}
        </button>
        {expanded && (
          <div className="ml-4 mt-1 space-y-1 border-l border-gray-200 pl-3">
            {item.children.map((child) => (
              <Link
                key={child.href}
                to={child.href}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-green-50 hover:text-green-700',
                  location.pathname === child.href &&
                    'bg-green-50 font-medium text-green-700'
                )}
              >
                <child.icon className="h-4 w-4" />
                {child.label}
              </Link>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <Link
      to={item.href!}
      className={cn(
        'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-green-50 hover:text-green-700',
        isActive && 'bg-green-50 text-green-700'
      )}
    >
      <item.icon className="h-5 w-5" />
      {item.label}
    </Link>
  );
}

function MobileTopBar() {
  const { user, logout } = useAuthStore();

  return (
    <header className="flex h-14 items-center justify-between border-b bg-white px-4">
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-green-600 text-white font-bold text-xs">
          W
        </div>
        <span className="font-semibold text-gray-900 text-sm">WMT</span>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
            <Avatar className="h-7 w-7">
              <AvatarFallback className="bg-green-100 text-green-700 text-xs">
                {user?.name?.charAt(0)?.toUpperCase() || 'U'}
              </AvatarFallback>
            </Avatar>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuLabel className="text-xs">{user?.name}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={logout} className="text-red-600 text-xs">
            <LogOut className="mr-2 h-3 w-3" />
            Logout
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}

function MobileBottomNav() {
  const location = useLocation();
  const { user } = useAuthStore();

  const filteredMobileNav = mobileNavItems.filter((item) =>
    hasAccess(user?.role || '', item.href)
  );

  return (
    <nav className="flex h-16 items-center justify-around border-t bg-white">
      {filteredMobileNav.map((item) => {
        const isActive = location.pathname === item.href;
        return (
          <Link
            key={item.href}
            to={item.href}
            className={cn(
              'flex flex-col items-center gap-1 px-3 py-2 text-xs transition-colors min-w-[60px]',
              isActive ? 'text-green-700' : 'text-gray-500'
            )}
          >
            <item.icon className={cn('h-5 w-5', isActive && 'text-green-700')} />
            <span className={cn(isActive && 'font-medium')}>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function getBreadcrumb(pathname: string): string[] {
  const parts = pathname.split('/').filter(Boolean);
  return parts.map((part) => part.charAt(0).toUpperCase() + part.slice(1));
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const isMobile = useMediaQuery('(max-width: 768px)');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const { user, logout } = useAuthStore();
  const location = useLocation();
  const breadcrumbs = getBreadcrumb(location.pathname);

  const filteredNavigation = navigation
    .map((item) => {
      if (item.href) {
        return hasAccess(user?.role || '', item.href) ? item : null;
      }
      if (item.children) {
        const allowedChildren = item.children.filter((child) =>
          hasAccess(user?.role || '', child.href)
        );
        return allowedChildren.length > 0
          ? { ...item, children: allowedChildren }
          : null;
      }
      return item;
    })
    .filter(Boolean) as NavItem[];

  if (isMobile) {
    return (
      <div className="flex flex-col h-screen bg-gray-50">
        <MobileTopBar />
        <main className="flex-1 overflow-y-auto p-4">{children}</main>
        <MobileBottomNav />
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <aside
        className={cn(
          'flex flex-col border-r bg-white transition-all duration-300',
          sidebarCollapsed ? 'w-16' : 'w-64'
        )}
      >
        {/* Sidebar Header */}
        <div className="flex h-16 items-center gap-2 border-b px-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-green-600 text-white font-bold text-sm">
            W
          </div>
          {!sidebarCollapsed && (
            <span className="font-semibold text-gray-900">Where's My Truck</span>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {!sidebarCollapsed &&
            filteredNavigation.map((item) => <SidebarItem key={item.label} item={item} />)}
        </nav>
      </aside>

      {/* Main Area */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Topbar */}
        <header className="flex h-16 items-center justify-between border-b bg-white px-6">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search..."
                className="w-64 pl-9"
              />
            </div>
          </div>

          <div className="flex items-center gap-4">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="flex items-center gap-2">
                  <Avatar className="h-8 w-8">
                    <AvatarFallback className="bg-green-100 text-green-700 text-xs">
                      {user?.name?.charAt(0)?.toUpperCase() || 'U'}
                    </AvatarFallback>
                  </Avatar>
                  {user?.name && (
                    <span className="text-sm font-medium">{user.name}</span>
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>My Account</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem>
                  <User className="mr-2 h-4 w-4" />
                  Profile
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={logout} className="text-red-600">
                  <LogOut className="mr-2 h-4 w-4" />
                  Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Breadcrumb */}
        <div className="border-b bg-white px-6 py-2">
          <nav className="flex items-center gap-2 text-sm text-muted-foreground">
            <Link to="/dashboard" className="hover:text-foreground">
              Home
            </Link>
            {breadcrumbs.map((crumb, index) => (
              <React.Fragment key={index}>
                <span>/</span>
                <span className={index === breadcrumbs.length - 1 ? 'text-foreground font-medium' : ''}>
                  {crumb}
                </span>
              </React.Fragment>
            ))}
          </nav>
        </div>

        {/* Content */}
        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}
