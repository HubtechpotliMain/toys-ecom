'use client';

import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { Button } from '@repo/ui/button';
import type { Banner } from '@/lib/api-types';

interface HeroBannerProps {
  banners: Banner[];
}

export function HeroBanner({ banners }: HeroBannerProps) {
  if (banners.length === 0) {
    return (
      <section className="relative overflow-hidden rounded-xl bg-gradient-to-br from-primary/10 to-primary/5 px-6 py-16 sm:px-12 sm:py-24">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">
            Toys that spark joy
          </h1>
          <p className="mt-4 max-w-lg text-lg text-muted-foreground">
            Discover the best toys for kids of all ages. Quality, safety, and fun guaranteed.
          </p>
          <Button asChild size="lg" className="mt-6">
            <Link href="/products">
              Shop now <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </motion.div>
      </section>
    );
  }

  const banner = banners[0]!;

  return (
    <section className="relative overflow-hidden rounded-xl">
      <div className="relative aspect-[21/9] min-h-[200px] sm:min-h-[320px]">
        <Image
          src={banner.imageUrl}
          alt={banner.title}
          fill
          className="object-cover"
          sizes="100vw"
          priority
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/60 to-transparent" />
        <div className="absolute inset-0 flex items-center px-6 sm:px-12">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5 }}
            className="max-w-lg text-white"
          >
            <h1 className="text-2xl font-bold sm:text-4xl">{banner.title}</h1>
            {banner.linkUrl && (
              <Button asChild size="lg" className="mt-4" variant="secondary">
                <Link href={banner.linkUrl}>
                  Shop now <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            )}
          </motion.div>
        </div>
      </div>
    </section>
  );
}
