import { router } from 'expo-router';
import { openIncomingUrl } from '../handler';
import { useAuthStore } from '@/features/auth/store';

const push = router.push as jest.Mock;

beforeEach(() => {
  push.mockClear();
  useAuthStore.setState({ status: 'guest', user: null, pendingRedirect: null });
});

describe('incoming URL handler', () => {
  it('opens allow-listed storefront URLs in the app', () => {
    expect(openIncomingUrl('https://www.khilonajunction.com/products/wooden-blocks')).toBe(true);
    expect(push).toHaveBeenCalledWith({ pathname: '/products/[slug]', params: { slug: 'wooden-blocks' } });
  });

  it('refuses anything outside the allow-list without navigating', () => {
    expect(openIncomingUrl('https://www.khilonajunction.com/checkout/success?order=1')).toBe(false);
    expect(openIncomingUrl('https://evil.example.com/products/x')).toBe(false);
    expect(openIncomingUrl('not a url')).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });

  it('parks an auth-only route behind the login modal and remembers where to go', () => {
    const url = 'https://www.khilonajunction.com/account/orders/2f1c1a3e-9b1a-4c7e-8d2a-1a2b3c4d5e6f';
    expect(openIncomingUrl(url, 'push')).toBe(true);
    expect(push).toHaveBeenCalledWith('/auth/login');
    const pending = JSON.parse(useAuthStore.getState().pendingRedirect ?? 'null') as { pathname: string; params: Record<string, string> };
    expect(pending.pathname).toBe('/account/orders/[id]');
    expect(pending.params['id']).toBe('2f1c1a3e-9b1a-4c7e-8d2a-1a2b3c4d5e6f');
  });

  it('goes straight to the order when already signed in', () => {
    useAuthStore.setState({ status: 'authenticated', user: { id: 'u1', email: 'u@x.com', firstName: null, lastName: null, role: 'customer' } as never });
    openIncomingUrl('https://www.khilonajunction.com/account/orders', 'push');
    expect(push).toHaveBeenCalledWith({ pathname: '/account/orders', params: undefined });
    expect(useAuthStore.getState().pendingRedirect).toBeNull();
  });
});
