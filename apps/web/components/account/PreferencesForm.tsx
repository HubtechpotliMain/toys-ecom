'use client';

import { Switch } from '@repo/ui/switch';
import { Label } from '@repo/ui/label';
import { ThemeToggle } from '@repo/ui/theme-toggle';
import { usePreferences } from '@/hooks/use-preferences';
import { Panel, Section } from './ui/primitives';
import { RowListSkeleton } from './ui/skeletons';

interface ToggleRowProps {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}

/**
 * The label is the hit target, not just the 44px switch: on a phone the
 * easiest thing to hit is the whole row, and `htmlFor` gives that for free
 * while keeping the control a real checkbox for assistive tech.
 */
function ToggleRow({ id, label, description, checked, disabled, onChange }: ToggleRowProps) {
  return (
    <div className="flex min-h-[3.25rem] items-center justify-between gap-4 px-4 py-3">
      <div className="min-w-0">
        <Label htmlFor={id} className="block cursor-pointer text-sm font-medium text-foreground">
          {label}
        </Label>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </div>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        className="shrink-0"
      />
    </div>
  );
}

export function PreferencesForm() {
  const { preferences, isLoading, update, isUpdating } = usePreferences();

  if (isLoading || !preferences) {
    return <RowListSkeleton rows={4} />;
  }

  const toggle = (key: keyof typeof preferences, value: boolean) => {
    void update({ [key]: value });
  };

  return (
    <>
      <Section
        title="Notifications"
        quiet
        description="Phone is the primary contact on this account — account recovery and OTPs always use it."
      >
        <Panel>
          <div className="divide-y divide-border/70">
            <ToggleRow
              id="email-notif"
              label="Email"
              checked={preferences.notificationEmail}
              disabled={isUpdating}
              onChange={(v) => toggle('notificationEmail', v)}
            />
            <ToggleRow
              id="sms-notif"
              label="SMS"
              checked={preferences.notificationSms}
              disabled={isUpdating}
              onChange={(v) => toggle('notificationSms', v)}
            />
            <ToggleRow
              id="push-notif"
              label="Push"
              checked={preferences.notificationPush}
              disabled={isUpdating}
              onChange={(v) => toggle('notificationPush', v)}
            />
            <ToggleRow
              id="marketing-email"
              label="Offers and promotions"
              description="Occasional emails about sales and new arrivals."
              checked={preferences.marketingEmail ?? false}
              disabled={isUpdating}
              onChange={(v) => toggle('marketingEmail', v)}
            />
          </div>
        </Panel>
      </Section>

      <Section title="Appearance" quiet>
        <Panel>
          <div className="flex min-h-[3.25rem] items-center justify-between gap-4 px-4 py-3">
            <span className="text-sm font-medium text-foreground">Theme</span>
            <ThemeToggle />
          </div>
        </Panel>
      </Section>
    </>
  );
}
