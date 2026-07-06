'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { adminLoginSchema } from '@repo/types';
import type { z } from 'zod';
import { Package2, Loader2 } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { FormInput } from '@/components/forms';
import { loginAdmin } from '@/lib/auth';
import { ApiError } from '@/lib/api-client';

type AdminLoginInput = z.infer<typeof adminLoginSchema>;

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<AdminLoginInput>({
    resolver: zodResolver(adminLoginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (data: AdminLoginInput) => {
    setError(null);
    try {
      await loginAdmin(data.email, data.password);
      const redirect = searchParams.get('redirect') ?? '/dashboard';
      router.push(redirect);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else if (err instanceof TypeError) {
        setError('Cannot reach the API. Make sure the backend is running on http://localhost:3001');
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Unable to sign in. Please check your credentials.');
      }
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            <Package2 className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="text-2xl">Toy Admin</CardTitle>
          <p className="text-sm text-muted-foreground">Sign in to manage your store</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <FormInput
              control={control}
              name="email"
              label="Email"
              type="email"
              placeholder="admin@toyecom.com"
              required
            />
            <FormInput
              control={control}
              name="password"
              label="Password"
              type="password"
              placeholder="••••••••"
              required
            />
            {error && (
              <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </div>
            )}
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                'Sign in'
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
