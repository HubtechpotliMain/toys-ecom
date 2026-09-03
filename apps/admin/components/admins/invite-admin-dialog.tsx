'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, MailCheck, UserPlus } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@repo/ui/dialog';
import { inviteAdmin, listAssignableRoles } from '@/lib/api/admins';
import { isStepUpRequired } from '@/lib/api-client';

interface InviteAdminDialogProps {
  onStepUpRequired: (retry: () => void, action: string) => void;
}

/**
 * Create an administrator by invitation.
 *
 * There is no password field, by design: the Super Admin creating the account
 * must never choose or learn the new administrator's password. The invitee
 * sets their own via a single-use emailed link, then enrols their own
 * authenticator.
 */
export function InviteAdminDialog({ onStepUpRequired }: InviteAdminDialogProps) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [roleId, setRoleId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const { data: roles } = useQuery({
    queryKey: ['assignable-roles'],
    queryFn: listAssignableRoles,
    enabled: open,
  });

  const reset = () => {
    setFirstName('');
    setLastName('');
    setEmail('');
    setRoleId('');
    setError(null);
    setSentTo(null);
  };

  const invite = useMutation({
    mutationFn: () => inviteAdmin({ email: email.trim(), firstName, lastName, roleId }),
    onSuccess: (result) => {
      setSentTo(result.email);
      void queryClient.invalidateQueries({ queryKey: ['admins'] });
    },
    onError: (err: unknown) => {
      if (isStepUpRequired(err)) {
        setOpen(false);
        onStepUpRequired(() => {
          setOpen(true);
          invite.mutate();
        }, 'invite an administrator');
        return;
      }
      setError(err instanceof Error ? err.message : 'Unable to send the invitation.');
    },
  });

  const ready = firstName.trim() && lastName.trim() && email.includes('@') && roleId;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <UserPlus className="mr-2 h-4 w-4" aria-hidden />
          Invite administrator
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        {sentTo ? (
          <>
            <DialogHeader>
              <DialogTitle>Invitation sent</DialogTitle>
              <DialogDescription>They have three days to accept it.</DialogDescription>
            </DialogHeader>
            <div className="flex items-start gap-3 rounded-md border bg-muted/40 p-3 text-sm">
              <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
              <p>
                We emailed <span className="font-medium">{sentTo}</span> a single-use link. They
                will set their own password and then be required to configure two-factor
                authentication before they can use the panel.
              </p>
            </div>
            <DialogFooter>
              <Button
                onClick={() => {
                  setOpen(false);
                  reset();
                }}
              >
                Done
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Invite an administrator</DialogTitle>
              <DialogDescription>
                They will receive an email to set their own password. You will not see or choose it.
              </DialogDescription>
            </DialogHeader>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                invite.mutate();
              }}
              className="space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="invite-first" className="block text-sm font-medium">
                    First name
                  </label>
                  <Input
                    id="invite-first"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    autoFocus
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="invite-last" className="block text-sm font-medium">
                    Last name
                  </label>
                  <Input
                    id="invite-last"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="invite-email" className="block text-sm font-medium">
                  Work email
                </label>
                <Input
                  id="invite-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@khilonajunction.com"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="invite-role" className="block text-sm font-medium">
                  Role
                </label>
                <select
                  id="invite-role"
                  value={roleId}
                  onChange={(e) => setRoleId(e.target.value)}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  required
                >
                  <option value="">Select a role…</option>
                  {roles?.map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name}
                    </option>
                  ))}
                </select>
              </div>

              {error ? (
                <div
                  role="alert"
                  className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                  {error}
                </div>
              ) : null}

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={invite.isPending || !ready}>
                  {invite.isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                      Sending…
                    </>
                  ) : (
                    'Create & send invitation'
                  )}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
