'use client';

import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Carousel, CarouselSlide } from '@repo/ui/carousel';
import { fadeSlideIn } from '@repo/ui/motion';
import { TrainAnimation } from '@/components/home/TrainAnimation';
import type { Banner, HeroSection } from '@/lib/api-types';

interface HeroCarouselProps {
  banners: Banner[];
  hero: HeroSection[];
}

function HeroSlide({
  title,
  subtitle,
  imageUrl,
  mobileImageUrl,
  ctaHref,
  ctaText,
  priority,
}: {
  title: string;
  subtitle?: string | null;
  imageUrl: string;
  mobileImageUrl?: string | null;
  ctaHref?: string | null;
  ctaText?: string | null;
  priority?: boolean;
}) {
  return (
    <div className="relative aspect-[4/5] min-h-[420px] w-full sm:aspect-[21/9] sm:min-h-[380px]">
      <picture>
        {mobileImageUrl && <source media="(max-width: 640px)" srcSet={mobileImageUrl} />}
        <Image
          src={imageUrl}
          alt={title}
          fill
          className="object-cover"
          sizes="100vw"
          priority={priority}
        />
      </picture>
      <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/40 to-transparent" />
      <div className="absolute inset-0 flex items-center px-6 sm:px-16">
        <motion.div
          variants={fadeSlideIn}
          initial="initial"
          animate="animate"
          className="max-w-xl text-white"
        >
          <h1 className="text-display-lg font-display sm:text-display-xl">{title}</h1>
          {subtitle && <p className="mt-4 text-body-lg text-white/90">{subtitle}</p>}
          {ctaHref && (
            <Button asChild size="lg" className="mt-6 bg-joy-600 hover:bg-joy-500">
              <Link href={ctaHref}>
                {ctaText ?? 'Shop now'} <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          )}
        </motion.div>
      </div>
    </div>
  );
}

export function HeroCarousel({ banners, hero }: HeroCarouselProps) {
  const slides =
    banners.length > 0
      ? banners.map((b) => ({
          title: b.title,
          subtitle: null,
          imageUrl: b.imageUrl,
          mobileImageUrl: b.mobileImageUrl,
          ctaHref: b.linkUrl,
        }))
      : hero.length > 0
        ? hero.map((h) => ({
            title: h.title,
            subtitle: h.subtitle,
            imageUrl: h.imageUrl ?? 'https://images.unsplash.com/photo-1558060370-d644479cb6f7?w=1600',
            mobileImageUrl: null,
            ctaHref: h.ctaLink,
            ctaText: h.ctaText,
          }))
        : [
            {
              title: 'Toys that spark joy',
              subtitle: "India's premium toy destination — safe, fun, and delivered with love.",
              imageUrl: 'https://images.unsplash.com/photo-1558060370-d644479cb6f7?w=1600',
              mobileImageUrl: null,
              ctaHref: '/products',
              ctaText: 'Explore toys',
            },
          ];

  if (slides.length === 1) {
    const s = slides[0]!;
    return (
      <section className="relative overflow-hidden">
        <HeroSlide {...s} priority />
        <TrainAnimation />
      </section>
    );
  }

  return (
    <section className="relative overflow-hidden">
      <Carousel showDots showProgress showArrows autoplayMs={6000} ariaLabel="Hero carousel">
        {slides.map((slide, i) => (
          <CarouselSlide key={i}>
            <HeroSlide {...slide} priority={i === 0} />
          </CarouselSlide>
        ))}
      </Carousel>
      <TrainAnimation />
    </section>
  );
}
