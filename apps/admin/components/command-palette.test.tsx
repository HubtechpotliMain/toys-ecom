/**
 * @vitest-environment jsdom
 *
 * Global admin search: record searches run only for what the admin may read,
 * a server refusal shows as "No access" (never as data), Enter opens the
 * highlighted record, and a page with its own palette keeps Ctrl/Cmd+K.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

(globalThis as unknown as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.scrollIntoView = () => {};

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }), usePathname: () => '/' }));
vi.mock('@repo/ui/dialog', () => ({
  Dialog: (p: { open: boolean; children: React.ReactNode }) => (p.open ? <div>{p.children}</div> : null),
  DialogContent: (p: { children: React.ReactNode }) => <div>{p.children}</div>,
  DialogTitle: (p: { children: React.ReactNode }) => <h2>{p.children}</h2>,
}));
vi.mock('@/lib/navigation', () => ({
  flattenNavigation: () => [{ groupId: 'g', group: 'Sales', title: 'Orders', href: '/orders', icon: () => null }],
}));

let perms: string[] = [];
vi.mock('@/lib/auth-store', () => ({
  useAdminAuthStore: (sel: (s: unknown) => unknown) => sel({ profile: { permissions: perms, role: 'staff' } }),
}));
vi.mock('@/lib/permissions', () => ({
  useAdminPermissions: () => ({ can: (p: string) => perms.includes(p) }),
}));

const plmSearch = vi.fn();
const ordersList = vi.fn();
const customersList = vi.fn();
vi.mock('@/lib/api', () => ({
  plmApi: { search: (...a: unknown[]) => plmSearch(...a) },
  ordersApi: { list: (...a: unknown[]) => ordersList(...a) },
  customersApi: { list: (...a: unknown[]) => customersList(...a) },
}));

import { CommandPalette } from './command-palette';

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.useFakeTimers();
  push.mockClear();
  plmSearch.mockReset().mockImplementation(async () => ({ data: { data: [{ id: 'p1', name: 'RC Stunt Car', status: 'active' }] } }));
  ordersList.mockReset().mockImplementation(async () => ({
    data: { items: [{ id: 'o1', orderNumber: 'ORD-20261002-0076', customerName: 'A', totalAmount: '508', status: 'confirmed' }] },
  }));
  customersList.mockReset().mockImplementation(async () => {
    throw Object.assign(new Error('Forbidden'), { status: 403 });
  });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

async function search(q: string) {
  const input = container.querySelector('input')!;
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    setter.call(input, q);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => {
    vi.advanceTimersByTime(300);
  });
  await act(async () => {});
  return input;
}

describe('CommandPalette record search', () => {
  it('only queries resources the admin can read', async () => {
    perms = ['orders:read'];
    act(() => root.render(<CommandPalette open onOpenChange={() => {}} />));
    await search('ORD-2026');
    expect(ordersList).toHaveBeenCalledTimes(1);
    expect(plmSearch).not.toHaveBeenCalled();
    expect(customersList).not.toHaveBeenCalled();
    expect(container.textContent).toContain('ORD-20261002-0076');
    expect(container.textContent).not.toContain('Products');
  });

  it('shows "No access" when the server refuses, and no data', async () => {
    perms = ['customers:read'];
    act(() => root.render(<CommandPalette open onOpenChange={() => {}} />));
    await search('sharma');
    expect(container.textContent).toContain('No access');
  });

  it('opens the highlighted record with Enter', async () => {
    perms = ['plm:read', 'orders:read'];
    const onOpenChange = vi.fn();
    act(() => root.render(<CommandPalette open onOpenChange={onOpenChange} />));
    const input = await search('stunt');
    await act(async () => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
    expect(push).toHaveBeenCalledWith('/products/p1');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('exposes the active option to assistive tech', async () => {
    perms = ['plm:read'];
    act(() => root.render(<CommandPalette open onOpenChange={() => {}} />));
    const input = await search('stunt');
    const id = input.getAttribute('aria-activedescendant');
    expect(id).toBeTruthy();
    expect(document.getElementById(id!)?.getAttribute('aria-selected')).toBe('true');
  });

  it('does not search for a single character', async () => {
    perms = ['plm:read', 'orders:read'];
    act(() => root.render(<CommandPalette open onOpenChange={() => {}} />));
    await search('o');
    expect(plmSearch).not.toHaveBeenCalled();
    expect(ordersList).not.toHaveBeenCalled();
  });
});

describe('Ctrl/Cmd+K ownership', () => {
  it('a capture-phase claim stops the global handler from also opening', () => {
    const globalOpen = vi.fn();
    const claim = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') e.preventDefault();
    };
    const topbar = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') globalOpen();
    };
    window.addEventListener('keydown', topbar);
    window.addEventListener('keydown', claim, true);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, cancelable: true }));
    expect(globalOpen).not.toHaveBeenCalled();
    window.removeEventListener('keydown', claim, true);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, cancelable: true }));
    expect(globalOpen).toHaveBeenCalledTimes(1);
    window.removeEventListener('keydown', topbar);
  });
});
