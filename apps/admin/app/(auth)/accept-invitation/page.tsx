import { Suspense } from 'react';
import AcceptInvitationForm from './accept-invitation-form';

export const metadata = { title: 'Accept invitation · Khilona Junction Admin' };

export default function AcceptInvitationPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center text-sm text-muted-foreground">
          Loading…
        </div>
      }
    >
      <AcceptInvitationForm />
    </Suspense>
  );
}
