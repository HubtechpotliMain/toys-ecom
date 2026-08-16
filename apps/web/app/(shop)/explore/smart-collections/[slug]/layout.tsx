import type { Metadata } from 'next';

// Smart collections are personalised server-side and client-rendered.
// The page component is a Client Component ('use client') so it cannot export
// `metadata` itself — we set it here from the nearest Server Component layout.
//
// These pages should never be indexed:
//  • They require a session/guest cookie — Googlebot would see an empty list.
//  • The content is dynamic and user-specific, not a canonical destination.
//  • HTTP 404 cannot be returned from a Client Component, so the HTTP status
//    is always 200; noindex ensures crawlers don't cache the empty state.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function SmartCollectionSlugLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
