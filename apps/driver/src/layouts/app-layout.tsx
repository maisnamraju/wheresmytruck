import { Outlet } from '@tanstack/react-router';

export function AppLayout({ children }: { children?: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      {children || <Outlet />}
    </div>
  );
}
