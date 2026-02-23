import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { useAuthStore } from '@/stores/auth';

const DEMO_ACCOUNTS = [
  {
    group: 'Sender',
    accounts: [
      { name: 'Admin FFI', email: 'admin@ffi.co.id', role: 'admin', org: 'Frisian Flag Indonesia' },
      { name: 'Manager FFI', email: 'manager@ffi.co.id', role: 'sender_manager', org: 'Frisian Flag Indonesia' },
      { name: 'Assistant FFI', email: 'assistant@ffi.co.id', role: 'sender_assistant', org: 'Frisian Flag Indonesia' },
    ],
  },
  {
    group: 'Transporter',
    accounts: [
      { name: 'Manager Maersk', email: 'manager@maersk.co.id', role: 'transporter_manager', org: 'PT Maersk Indonesia' },
      { name: 'Budi Santoso', email: 'transporterDriver@maersk.co.id', role: 'transporter_driver', org: 'PT Maersk Indonesia' },
    ],
  },
  {
    group: 'Receiver',
    accounts: [
      { name: 'Warehouse Manager', email: 'warehouse@distjkt.co.id', role: 'receiver_manager', org: 'PT Distribusi Jakarta Utama' },
      { name: 'Assistant Dist JKT', email: 'assistant@distjkt.co.id', role: 'receiver_assistant', org: 'PT Distribusi Jakarta Utama' },
    ],
  },
];

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuthStore();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const handleDemoLogin = async (email: string) => {
    try {
      setDemoLoading(email);
      setError(null);
      await login(email, 'password123');
      navigate({ to: '/dashboard' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed');
    } finally {
      setDemoLoading(null);
    }
  };

  const onSubmit = async (data: LoginForm) => {
    try {
      setLoading(true);
      setError(null);
      await login(data.email, data.password);
      navigate({ to: '/dashboard' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-green-600 text-white font-bold text-xl">
            W
          </div>
          <CardTitle className="text-2xl">Where's My Truck</CardTitle>
          <CardDescription>Sign in to your fleet management account</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {error && (
              <div className="rounded-md bg-red-50 p-3 text-sm text-red-600">{error}</div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="admin@example.com"
                {...register('email')}
              />
              {errors.email && (
                <p className="text-sm text-red-500">{errors.email.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                placeholder="Enter your password"
                {...register('password')}
              />
              {errors.password && (
                <p className="text-sm text-red-500">{errors.password.message}</p>
              )}
            </div>
            <Button type="submit" className="w-full" disabled={loading || !!demoLoading}>
              {loading ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>

          <div className="relative my-4">
            <Separator />
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-white px-2 text-xs text-muted-foreground">
              or use a demo account
            </span>
          </div>

          <div className="space-y-3">
            {DEMO_ACCOUNTS.map((group) => (
              <div key={group.group}>
                <p className="text-xs font-medium text-muted-foreground mb-1.5">{group.group}</p>
                <div className="space-y-1.5">
                  {group.accounts.map((account) => (
                    <button
                      key={account.email}
                      type="button"
                      disabled={loading || !!demoLoading}
                      onClick={() => handleDemoLogin(account.email)}
                      className="flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-sm transition-colors hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <div>
                        <span className="font-medium">{account.name}</span>
                        <span className="ml-2 text-xs text-muted-foreground">{account.org}</span>
                      </div>
                      <Badge variant="secondary" className="text-xs">
                        {demoLoading === account.email ? 'Signing in...' : account.role.replace('_', ' ')}
                      </Badge>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
