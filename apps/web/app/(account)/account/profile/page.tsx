'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { accountApi } from '@/lib/api';
import type { UserProfile } from '@/lib/api-types';
import { InlineError, PageIntro, Panel } from '@/components/account/ui/primitives';

const profileSchema = z.object({
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  phone: z.string().min(10).max(15).optional().or(z.literal('')),
});

type ProfileForm = z.infer<typeof profileSchema>;

export default function ProfilePage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileForm>({ resolver: zodResolver(profileSchema) });

  useEffect(() => {
    // The access token lives in an HttpOnly cookie and is never readable from client JS —
    // requests go through /api/proxy, which attaches it server-side. Gating on
    // clientAuth.getAccessToken() (always null) meant this fetch never ran.
    accountApi.getProfile('').then((res) => {
      if (res.data) {
        setProfile(res.data);
        reset({
          firstName: res.data.firstName ?? '',
          lastName: res.data.lastName ?? '',
          phone: res.data.phone ?? '',
        });
      }
    });
  }, [reset]);

  const onSubmit = async (data: ProfileForm) => {
    setError(null);
    setSuccess(false);
    try {
      const res = await accountApi.updateProfile(data, '');
      if (res.data) {
        setProfile(res.data);
        setSuccess(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    }
  };

  return (
    <>
      <PageIntro title="Profile" description="Your personal details" backHref="/account" />

      {/*
        One panel around the whole form, not one per field. Fields stack on a
        phone and only pair up at `sm`, because two 160px-wide name inputs
        side by side on a 360px screen is the kind of grid that looked fine in
        a desktop mock and is unusable in a hand.
      */}
      <Panel className="p-4 sm:p-6">
        <form onSubmit={handleSubmit(onSubmit)} className="max-w-md space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" value={profile?.email ?? ''} disabled />
            <p className="text-xs text-muted-foreground">
              Your phone number is the primary contact for this account; email cannot be changed here.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="firstName">First name</Label>
              <Input id="firstName" autoComplete="given-name" {...register('firstName')} />
              {errors.firstName && (
                <p className="text-sm text-ember-700" role="alert">
                  {errors.firstName.message}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lastName">Last name</Label>
              <Input id="lastName" autoComplete="family-name" {...register('lastName')} />
              {errors.lastName && (
                <p className="text-sm text-ember-700" role="alert">
                  {errors.lastName.message}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="phone">Phone</Label>
            <Input id="phone" type="tel" inputMode="tel" autoComplete="tel" {...register('phone')} />
          </div>

          {error && <InlineError message={error} />}
          {success && (
            <p className="rounded-lg bg-forest-600/10 px-3 py-2 text-sm text-forest-700" role="status">
              Profile updated.
            </p>
          )}

          <Button type="submit" disabled={isSubmitting} className="w-full sm:w-auto">
            {isSubmitting ? 'Saving…' : 'Save changes'}
          </Button>
        </form>
      </Panel>
    </>
  );
}
