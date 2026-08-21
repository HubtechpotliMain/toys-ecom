'use client';

import { Switch } from '@repo/ui/switch';
import { Label } from '@repo/ui/label';
import { usePreferences } from '@/hooks/use-preferences';
import { ThemeToggle } from '@repo/ui/theme-toggle';
import { LoadingRows } from '@/components/common/LoadingRows';

export function PreferencesForm() {
  const { preferences, isLoading, update, isUpdating } = usePreferences();

  if (isLoading || !preferences) {
    return <LoadingRows rows={4} className="space-y-2" />;
  }

  const toggle = (key: keyof typeof preferences, value: boolean) => {
    void update({ [key]: value });
  };

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <h2 className="font-semibold">Notifications</h2>
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="email-notif">Email notifications</Label>
          <Switch
            id="email-notif"
            checked={preferences.notificationEmail}
            onCheckedChange={(v) => toggle('notificationEmail', v)}
            disabled={isUpdating}
          />
        </div>
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="sms-notif">SMS notifications</Label>
          <Switch
            id="sms-notif"
            checked={preferences.notificationSms}
            onCheckedChange={(v) => toggle('notificationSms', v)}
            disabled={isUpdating}
          />
        </div>
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="push-notif">Push notifications</Label>
          <Switch
            id="push-notif"
            checked={preferences.notificationPush}
            onCheckedChange={(v) => toggle('notificationPush', v)}
            disabled={isUpdating}
          />
        </div>
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="marketing-email">Marketing emails</Label>
          <Switch
            id="marketing-email"
            checked={preferences.marketingEmail ?? false}
            onCheckedChange={(v) => toggle('marketingEmail', v)}
            disabled={isUpdating}
          />
        </div>
      </section>
      <section className="space-y-4">
        <h2 className="font-semibold">Appearance</h2>
        <ThemeToggle />
      </section>
    </div>
  );
}
