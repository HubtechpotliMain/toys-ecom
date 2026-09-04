'use client';

import { Fragment, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Check, Minus, ShieldCheck } from 'lucide-react';
import { ErrorState } from '@/components/error-state';
import { SearchInput } from '@/components/search-input';
import { getPermissionMatrix, type MatrixPermission } from '@/lib/api/permission-matrix';

/**
 * Which role can do what, generated from the authorization model rather than
 * written down here.
 *
 * The columns are the roles in the database and the rows are the permissions
 * the API's route decorators actually enforce, so this cannot drift from what
 * the guard does — the two read the same metadata. That matters because the
 * failure this replaces was invisible: the Products page requires `plm:read`
 * while the `admin` role held only `catalog:read`, and the only evidence was a
 * bare 403 inside an otherwise working page.
 *
 * A cell is not simply on or off. Three different things stop a request, and
 * they need different fixes:
 *
 *   granted        — the role has it
 *   not granted    — a policy decision; grant it in Roles if it should be
 *   not grantable  — no `admin_permissions` row, so nobody can grant it at all
 *
 * Read-only by design. Editing grants happens on the Roles screen, where it is
 * behind `rbac:write` and step-up re-authentication.
 */

type Filter = 'all' | 'gaps';

function Cell({ state }: { state: 'granted' | 'denied' | 'ungrantable' }) {
  if (state === 'ungrantable') {
    return (
      <span
        title="No admin_permissions row exists, so this cannot be granted to any role."
        className="inline-flex h-5 w-5 items-center justify-center rounded text-amber-600 dark:text-amber-400"
      >
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
        <span className="sr-only">Not grantable</span>
      </span>
    );
  }
  if (state === 'granted') {
    return (
      <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
        <Check className="h-3.5 w-3.5" aria-hidden />
        <span className="sr-only">Granted</span>
      </span>
    );
  }
  return (
    <span className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground/50">
      <Minus className="h-3.5 w-3.5" aria-hidden />
      <span className="sr-only">Not granted</span>
    </span>
  );
}

export function PermissionMatrixPanel() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['permission-matrix'],
    queryFn: getPermissionMatrix,
  });

  const roles = data?.roles ?? [];

  // Membership tests per role, so rendering a wide matrix stays linear.
  const effectiveByRole = useMemo(
    () => new Map(roles.map((r) => [r.id, new Set(r.effective)])),
    [roles],
  );

  const rows = useMemo(() => {
    const all = data?.permissions ?? [];
    const q = search.trim().toLowerCase();
    return all.filter((p) => {
      if (filter === 'gaps' && !p.gap) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.module.toLowerCase().includes(q) ||
        p.routes.some((r) => r.toLowerCase().includes(q))
      );
    });
  }, [data?.permissions, filter, search]);

  // Grouped by module so a long list reads as sections rather than a wall.
  const grouped = useMemo(() => {
    const byModule = new Map<string, MatrixPermission[]>();
    for (const p of rows) {
      const list = byModule.get(p.module) ?? [];
      list.push(p);
      byModule.set(p.module, list);
    }
    return [...byModule.entries()];
  }, [rows]);

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  const summary = data?.summary;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <ShieldCheck className="h-4 w-4" aria-hidden />
            Permission matrix
          </h2>
          <p className="text-sm text-muted-foreground">
            Generated from the API&rsquo;s route requirements and the roles in the database.
            Read-only — grants are edited under Roles.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-[220px]">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search permission, module or route..."
            />
          </div>
          <button
            type="button"
            onClick={() => setFilter(filter === 'gaps' ? 'all' : 'gaps')}
            aria-pressed={filter === 'gaps'}
            className={`rounded-md border px-3 py-2 text-sm ${
              filter === 'gaps'
                ? 'border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
                : 'border-input hover:bg-accent'
            }`}
          >
            Only problems
          </button>
        </div>
      </div>

      {summary ? (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Permissions enforced', value: summary.enforcedPermissions },
            { label: 'Grantable in database', value: summary.grantablePermissions },
            { label: 'Not grantable', value: summary.missingInDatabase, warn: true },
            { label: 'Granted but unused', value: summary.unusedByCode },
          ].map((stat) => (
            <div key={stat.label} className="rounded-lg border bg-card p-3">
              <dt className="text-xs text-muted-foreground">{stat.label}</dt>
              <dd
                className={`text-xl font-semibold ${
                  stat.warn && stat.value > 0 ? 'text-amber-600 dark:text-amber-400' : ''
                }`}
              >
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      {summary && summary.missingInDatabase > 0 ? (
        <p className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            {summary.missingInDatabase} permission
            {summary.missingInDatabase === 1 ? ' is' : 's are'} required by a route but missing
            from the database, so no role can be given{' '}
            {summary.missingInDatabase === 1 ? 'it' : 'them'}. The API registers these on the next
            restart; until then everyone except super admins is denied.
          </span>
        </p>
      ) : null}

      {data && data.undeclaredRoutes.length > 0 ? (
        <details className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm dark:border-amber-900/60 dark:bg-amber-950/40">
          <summary className="cursor-pointer font-medium text-amber-950 dark:text-amber-100">
            {data.undeclaredRoutes.length} admin route
            {data.undeclaredRoutes.length === 1 ? '' : 's'} declare no permission and are denied to
            everyone
          </summary>
          <ul className="mt-2 space-y-0.5 font-mono text-xs text-amber-900 dark:text-amber-200">
            {data.undeclaredRoutes.map((route) => (
              <li key={route}>{route}</li>
            ))}
          </ul>
        </details>
      ) : null}

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th scope="col" className="p-3 text-left font-medium">
                Permission
              </th>
              {roles.map((role) => (
                <th key={role.id} scope="col" className="p-3 text-center font-medium">
                  <span className="block">{role.name}</span>
                  <span className="block text-xs font-normal text-muted-foreground">
                    {role.isSuperAdmin
                      ? 'all permissions'
                      : `${role.adminCount} admin${role.adminCount === 1 ? '' : 's'}`}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={roles.length + 1} className="p-6 text-center text-muted-foreground">
                  Loading permissions...
                </td>
              </tr>
            ) : null}
            {!isLoading && !grouped.length ? (
              <tr>
                <td colSpan={roles.length + 1} className="p-6 text-center text-muted-foreground">
                  {filter === 'gaps'
                    ? 'No gaps: every enforced permission is grantable.'
                    : 'No permissions match that search.'}
                </td>
              </tr>
            ) : null}
            {grouped.map(([module, permissions]) => (
              <Fragment key={module}>
                <tr className="border-t bg-muted/30">
                  <th
                    scope="colgroup"
                    colSpan={roles.length + 1}
                    className="p-2 px-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                  >
                    {module}
                  </th>
                </tr>
                {permissions.map((permission) => (
                  <tr key={permission.name} className="border-t">
                    <th scope="row" className="p-3 text-left font-normal">
                      <span className="font-mono text-xs">{permission.name}</span>
                      {permission.gap === 'unused_by_code' ? (
                        <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          no route uses this
                        </span>
                      ) : null}
                      {permission.routes.length ? (
                        <span
                          className="ml-2 text-xs text-muted-foreground"
                          title={permission.routes.join('\n')}
                        >
                          {permission.routes.length} route
                          {permission.routes.length === 1 ? '' : 's'}
                        </span>
                      ) : null}
                    </th>
                    {roles.map((role) => (
                      <td key={role.id} className="p-3 text-center">
                        <Cell
                          state={
                            !permission.grantable && !role.isSuperAdmin
                              ? 'ungrantable'
                              : effectiveByRole.get(role.id)?.has(permission.name)
                                ? 'granted'
                                : 'denied'
                          }
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
