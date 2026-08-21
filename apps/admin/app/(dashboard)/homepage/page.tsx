'use client';

import Link from 'next/link';
import { ArrowRight, Compass, LayoutGrid, Megaphone, Menu, TrainFront } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';

const HOMEPAGE_SECTIONS = [
  {
    title: 'Announcement Bar',
    description:
      'Manage the scrolling announcement strip above the header — add, reorder, enable/disable, and link messages.',
    href: '/homepage/sections/announcement-bar',
    icon: Megaphone,
  },
  {
    title: 'Header Category Navigation',
    description:
      'Configure the 10 featured categories displayed in the main navigation below the header.',
    href: '/homepage/sections/header-category-navigation',
    icon: Menu,
  },
  {
    title: 'Shop by Category',
    description:
      'Enable the section, edit heading and layout, select categories, and drag to reorder.',
    href: '/homepage/sections/shop-by-category',
    icon: LayoutGrid,
  },
  {
    title: 'Choose Your Adventure',
    description:
      'Lifestyle campaign cards — upload images, stacked titles, collection links, schedule, and reorder.',
    href: '/homepage/sections/choose-your-adventure',
    icon: Compass,
  },
  {
    title: 'Trusted Brands Junction',
    description:
      'Premium dual-row brand marquee with cream/gold theme, scroll speed, badges, and CTA cards.',
    href: '/homepage/sections/trusted-brands',
    icon: TrainFront,
  },
] as const;

export default function HomepagePage() {
  return (
    <>
      <PageHeader
        title="Homepage"
        description="Configure homepage sections and content"
      />
      <div className="grid gap-6 md:grid-cols-2">
        {HOMEPAGE_SECTIONS.map((section) => {
          const Icon = section.icon;
          return (
            <Card key={section.href}>
              <CardHeader>
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-joy-100 text-joy-800">
                  <Icon className="h-5 w-5" aria-hidden />
                </div>
                <CardTitle className="text-lg">{section.title}</CardTitle>
                <CardDescription>{section.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <Button asChild>
                  <Link href={section.href}>
                    Manage section
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </>
  );
}
