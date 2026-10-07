import type { Metadata } from 'next';
import Link from 'next/link';
import { Button } from '@repo/ui/button';
import { PageIntro } from '@/components/account/ui/primitives';
import { ReturnsListClient } from '@/components/account/ReturnsListClient';

export const metadata: Metadata = { title: 'Returns' };

export default function ReturnsPage() {
  return (
    <>
      <PageIntro
        title="Returns"
        description="Track your returns and refunds"
        backHref="/account"
        action={
          <Button size="sm" variant="outline" asChild>
            <Link href="/account/returns/new">New return</Link>
          </Button>
        }
      />
      <ReturnsListClient />
    </>
  );
}
