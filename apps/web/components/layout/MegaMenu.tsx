'use client';

import Link from 'next/link';
import { Popover, PopoverContent, PopoverTrigger } from '@repo/ui/popover';
import { Button } from '@repo/ui/button';
import { ChevronDown } from 'lucide-react';
import { AGE_BANDS, MEGA_QUICK_LINKS, SITE_NAME } from '@/lib/navigation';
import type { Brand, DiscoveryNavTree } from '@/lib/api-types';

interface MegaMenuProps {
  discovery: DiscoveryNavTree | null;
  brands: Brand[];
}

export function MegaMenu({ discovery, brands }: MegaMenuProps) {
  const interests = discovery?.interest ?? [];
  const occasions = discovery?.occasion ?? [];

  return (
    <nav aria-label="Explore">
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" className="hidden gap-1 font-medium lg:flex">
          Explore <ChevronDown className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[min(100vw-2rem,900px)] border-border/60 p-0 shadow-floating"
        align="start"
      >
        <div className="grid gap-0 md:grid-cols-4">
          <div className="border-b p-4 md:border-b-0 md:border-r">
            <p className="mb-3 text-label uppercase text-muted-foreground">Explore by Age</p>
            <ul className="space-y-1">
              {AGE_BANDS.map((age) => (
                <li key={age.href}>
                  <Link href={age.href} className="flex items-center gap-2 rounded-button px-2 py-1.5 text-body-sm transition-colors hover:bg-surface-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <span aria-hidden>{age.emoji}</span> {age.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="border-b p-4 md:border-b-0 md:border-r">
            <p className="mb-3 text-label uppercase text-muted-foreground">Explore by Interest</p>
            <ul className="space-y-1">
              {interests.slice(0, 6).map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/explore/interest/${item.slug}`}
                    className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-surface-mist"
                  >
                    <span>{item.emoji ?? '✨'}</span> {item.name}
                  </Link>
                </li>
              ))}
            </ul>
            {occasions.length > 0 && (
              <>
                <p className="mb-2 mt-4 text-label uppercase text-muted-foreground">Occasions</p>
                <ul className="space-y-1">
                  {occasions.map((item) => (
                    <li key={item.id}>
                      <Link href={`/explore/occasion/${item.slug}`} className="text-sm hover:text-joy-700">
                        {item.emoji} {item.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          <div className="border-b p-4 md:border-b-0 md:border-r">
            <p className="mb-3 text-label uppercase text-muted-foreground">Brands</p>
            <ul className="mb-4 space-y-1">
              {brands.slice(0, 6).map((brand) => (
                <li key={brand.id}>
                  <Link href={`/brands/${brand.slug}`} className="text-sm hover:text-joy-700">
                    {brand.name}
                  </Link>
                </li>
              ))}
            </ul>
            <Link href="/brands" className="text-sm font-medium text-trust-700 hover:underline">
              View all brands →
            </Link>
          </div>
          <div className="p-4">
            <p className="mb-2 text-label uppercase text-muted-foreground">Quick links</p>
            <ul className="space-y-1">
              {MEGA_QUICK_LINKS.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-sm text-trust-700 hover:underline">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
            <Link
              href="/explore"
              className="mt-4 inline-block rounded-friendly bg-joy-700 px-3 py-2 text-sm font-medium text-white hover:bg-joy-800"
            >
              Explore hub
            </Link>
          </div>
        </div>
        <div className="border-t bg-surface-mist/50 px-4 py-2 text-center text-tiny text-muted-foreground">
          {SITE_NAME} — premium toys, trusted by parents across India
        </div>
      </PopoverContent>
    </Popover>
    </nav>
  );
}
