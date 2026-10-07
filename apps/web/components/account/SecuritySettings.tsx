'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { changePasswordSchema, type ChangePasswordInput } from '@repo/types';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { authApi } from '@/lib/api';
import { useAuth } from '@/hooks/use-auth';
import { InlineError, Panel, Section } from './ui/primitives';

export function SecuritySettings() {
  const { token } = useAuth();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
  });

  const onSubmit = async (data: ChangePasswordInput) => {
    if (!token) return;
    setError(null);
    setMessage(null);
    try {
      await authApi.changePassword(data, token);
      setMessage('Password updated. Other sessions have been signed out.');
      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change password');
    }
  };

  return (
    <Section title="Password" description="Changing it signs you out everywhere else.">
      <Panel className="p-4 sm:p-6">
        <form onSubmit={handleSubmit(onSubmit)} className="max-w-md space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="currentPassword">Current password</Label>
            <Input
              id="currentPassword"
              type="password"
              autoComplete="current-password"
              {...register('currentPassword')}
            />
            {errors.currentPassword && (
              <p className="text-sm text-ember-700" role="alert">
                {errors.currentPassword.message}
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="newPassword">New password</Label>
            <Input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              {...register('newPassword')}
            />
            {errors.newPassword && (
              <p className="text-sm text-ember-700" role="alert">
                {errors.newPassword.message}
              </p>
            )}
          </div>
          {message && (
            <p className="rounded-lg bg-forest-600/10 px-3 py-2 text-sm text-forest-700" role="status">
              {message}
            </p>
          )}
          {error && <InlineError message={error} />}
          <Button type="submit" disabled={isSubmitting || !token} className="w-full sm:w-auto">
            {isSubmitting ? 'Updating…' : 'Update password'}
          </Button>
        </form>
      </Panel>
    </Section>
  );
}
