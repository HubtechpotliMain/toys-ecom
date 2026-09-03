'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { MoreHorizontal } from 'lucide-react';
import { Button } from '@repo/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@repo/ui/dropdown-menu';
import { isStepUpRequired } from '@/lib/api-client';
import {
  cancelInvitation,
  resendInvitation,
  resetAdminPassword,
  resetAdminTwoFactor,
  revokeAllAdminSessions,
  setAdminStatus,
  type AdminRow,
} from '@/lib/api/admins';
import { ConfirmActionDialog, type ConfirmConfig } from './confirm-action-dialog';

interface AdminActionsMenuProps {
  admin: AdminRow;
  /** True when this row is the signed-in admin — self-service is not offered here. */
  isSelf: boolean;
  onStepUpRequired: (retry: () => void, action: string) => void;
  onMessage: (message: string) => void;
}

/**
 * Per-administrator actions.
 *
 * The genuinely destructive ones (2FA reset, password reset, disable, sign out
 * everywhere) go through a typed confirmation and require a reason, which is
 * written into the audit record. None of them can be applied to your own
 * account from here.
 */
export function AdminActionsMenu({
  admin,
  isSelf,
  onStepUpRequired,
  onMessage,
}: AdminActionsMenuProps) {
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admins'] });

  /** Wrap a mutation so a step-up refusal reopens the dialog and retries. */
  const run = (
    fn: (reason?: string) => Promise<{ message: string }>,
    actionLabel: string,
    reason?: string,
  ) => {
    const attempt = () => {
      fn(reason)
        .then((result) => {
          onMessage(result.message);
          refresh();
        })
        .catch((err: unknown) => {
          if (isStepUpRequired(err)) {
            onStepUpRequired(attempt, actionLabel);
            return;
          }
          onMessage(err instanceof Error ? err.message : 'That action failed.');
        });
    };
    attempt();
  };

  const resend = useMutation({
    mutationFn: () => resendInvitation(admin.id),
    onSuccess: (r) => {
      onMessage(r.message);
      refresh();
    },
    onError: (err: unknown) =>
      onMessage(err instanceof Error ? err.message : 'Unable to re-send the invitation.'),
  });

  const fullName = `${admin.firstName} ${admin.lastName}`;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" aria-label={`Actions for ${fullName}`}>
            <MoreHorizontal className="h-4 w-4" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel>{fullName}</DropdownMenuLabel>
          <DropdownMenuSeparator />

          {admin.status === 'invited' ? (
            <>
              <DropdownMenuItem disabled={resend.isPending} onSelect={() => resend.mutate()}>
                Re-send invitation
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={isSelf}
                onSelect={() =>
                  setConfirm({
                    title: 'Cancel this invitation?',
                    description: `The link emailed to ${admin.email} will stop working and the pending account will be disabled.`,
                    confirmWord: null,
                    confirmLabel: 'Cancel invitation',
                    destructive: true,
                    requiresReason: false,
                    onConfirm: () =>
                      run(() => cancelInvitation(admin.id), 'cancel an invitation'),
                  })
                }
              >
                Cancel invitation
              </DropdownMenuItem>
            </>
          ) : null}

          <DropdownMenuItem
            disabled={isSelf}
            onSelect={() =>
              setConfirm({
                title: 'Reset this administrator’s password?',
                description: `${fullName} will be emailed a link to choose a new password. Their active sessions will be signed out immediately.`,
                confirmWord: null,
                confirmLabel: 'Send reset link',
                destructive: false,
                requiresReason: true,
                onConfirm: (reason) =>
                  run((r) => resetAdminPassword(admin.id, r), 'reset a password', reason),
              })
            }
          >
            Reset password…
          </DropdownMenuItem>

          <DropdownMenuItem
            disabled={isSelf}
            onSelect={() =>
              setConfirm({
                title: 'Reset two-factor authentication?',
                description: `This invalidates ${fullName}'s current authenticator and recovery codes, and signs out all their sessions. They will be required to set up a new authenticator at their next sign-in — two-factor authentication is never simply switched off.`,
                confirmWord: admin.email,
                confirmLabel: 'Reset two-factor',
                destructive: true,
                requiresReason: true,
                onConfirm: (reason) =>
                  run((r) => resetAdminTwoFactor(admin.id, r), 'reset two-factor authentication', reason),
              })
            }
          >
            Reset two-factor…
          </DropdownMenuItem>

          <DropdownMenuItem
            disabled={isSelf || admin.activeSessions === 0}
            onSelect={() =>
              setConfirm({
                title: 'Sign out every device?',
                description: `All ${admin.activeSessions} active ${
                  admin.activeSessions === 1 ? 'session' : 'sessions'
                } for ${fullName} will end immediately.`,
                confirmWord: null,
                confirmLabel: 'Sign out all devices',
                destructive: true,
                requiresReason: true,
                onConfirm: (reason) =>
                  run((r) => revokeAllAdminSessions(admin.id, r), 'sign out all devices', reason),
              })
            }
          >
            Sign out all devices…
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          {admin.status === 'active' ? (
            <DropdownMenuItem
              disabled={isSelf}
              onSelect={() =>
                setConfirm({
                  title: 'Disable this administrator?',
                  description: `${fullName} will lose access immediately and all their sessions will be signed out. Their account and audit history are kept.`,
                  confirmWord: admin.email,
                  confirmLabel: 'Disable account',
                  destructive: true,
                  requiresReason: true,
                  onConfirm: (reason) =>
                    run((r) => setAdminStatus(admin.id, 'disabled', r), 'disable an account', reason),
                })
              }
            >
              Disable account…
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              disabled={isSelf || admin.status === 'invited'}
              onSelect={() =>
                setConfirm({
                  title: 'Re-enable this administrator?',
                  description: `${fullName} will be able to sign in again with their password and authenticator app.`,
                  confirmWord: null,
                  confirmLabel: 'Re-enable account',
                  destructive: false,
                  requiresReason: false,
                  onConfirm: (reason) =>
                    run((r) => setAdminStatus(admin.id, 'active', r), 're-enable an account', reason),
                })
              }
            >
              Re-enable account
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmActionDialog config={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
