'use client';

import Link from 'next/link';
import {
  Heart,
  Info,
  LifeBuoy,
  Mail,
  Package,
  Route,
  User,
  type LucideIcon,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { mobileNavFade } from '@/components/layout/mobile-nav/MobileNavMotion';
import { STATION_SERVICES } from '@/lib/mobile-station-nav';
import { cn } from '@/lib/utils';

const SERVICE_ICONS: Record<string, LucideIcon> = {
  Package,
  Heart,
  Route,
  LifeBuoy,
  Info,
  Mail,
  User,
};

interface StationServicesProps {
  onNavigate: () => void;
}

export function StationServices({ onNavigate }: StationServicesProps) {
  return (
    <motion.nav
      initial={mobileNavFade.initial}
      animate={{ ...mobileNavFade.animate, transition: { ...mobileNavFade.animate.transition, delay: 0.2 } }}
      className="border-t border-border/30 bg-surface-cloud/50 px-4 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      aria-label="Station services"
    >
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        Station Services
      </h3>
      <div className="mt-3 h-px bg-border/40" aria-hidden />
      <ul className="mt-3 space-y-0.5">
        {STATION_SERVICES.map((item) => {
          const Icon = SERVICE_ICONS[item.icon] ?? Info;
          return (
            <li key={item.href + item.label}>
              <Link
                href={item.href}
                onClick={onNavigate}
                className={cn(
                  'flex min-h-11 items-center gap-3 rounded-button px-3 py-2',
                  'text-[15px] font-medium text-surface-ink',
                  'transition-colors duration-swift hover:bg-surface-mist hover:text-joy-700',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500',
                )}
              >
                <Icon className="h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </motion.nav>
  );
}
