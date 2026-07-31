'use client';

import Link from 'next/link';
import Image from 'next/image';
import type { AdventureCampaignCard, AdventureSectionPayload } from '@repo/types';
import { DEFAULT_ADVENTURE_SECTION_CONFIG } from '@repo/types';
import { PremiumTrackDivider } from '@/components/content/premium-theme';
import { cn } from '@/lib/utils';

function titleLines(title: string): string[] {
  return title
    .split(/\n|\\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 4);
}

function AdventureDecor() {
  const stroke = '#0B1220';
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.05]" aria-hidden>
      <svg className="absolute left-[6%] top-[20%] h-12 w-16" viewBox="0 0 80 56" fill="none">
        <rect x="4" y="8" width="72" height="40" rx="6" stroke={stroke} strokeWidth="2" strokeDasharray="4 3" />
        <circle cx="4" cy="28" r="6" fill="#FFFBE8" stroke={stroke} strokeWidth="2" />
        <circle cx="76" cy="28" r="6" fill="#FFFBE8" stroke={stroke} strokeWidth="2" />
      </svg>
      <svg className="absolute right-[10%] top-[16%] h-9 w-9" viewBox="0 0 40 40" fill={stroke}>
        <path d="M20 2l5 12h13l-10 8 4 13-12-8-12 8 4-13-10-8h13z" />
      </svg>
      <svg
        className="absolute bottom-[18%] left-[12%] h-11 w-11"
        viewBox="0 0 48 48"
        fill="none"
        stroke={stroke}
        strokeWidth="2"
      >
        <circle cx="14" cy="12" r="7" />
        <circle cx="34" cy="12" r="7" />
        <circle cx="24" cy="26" r="14" />
      </svg>
      <svg
        className="absolute bottom-[14%] right-[14%] h-10 w-10"
        viewBox="0 0 44 44"
        fill="none"
        stroke={stroke}
        strokeWidth="2"
      >
        <path d="M6 6h12v6a4 4 0 108 0V6h12v12h-6a4 4 0 100 8h6v12H26v-6a4 4 0 10-8 0v6H6V26h6a4 4 0 100-8H6V6z" />
      </svg>
    </div>
  );
}

function CampaignCard({ campaign }: { campaign: AdventureCampaignCard }) {
  const lines = titleLines(campaign.title);
  const image = campaign.desktopImageUrl || campaign.mobileImageUrl;
  const overlay = Math.min(0.85, Math.max(0.35, campaign.overlayOpacity || 0.7));
  const pos =
    campaign.textPosition === 'top'
      ? 'justify-start pt-8'
      : campaign.textPosition === 'center'
        ? 'justify-center'
        : 'justify-end pb-6';
  const accent = campaign.accentColor || '#FFD400';

  return (
    <Link
      href={campaign.href || '/explore'}
      aria-label={lines.join(' ') || 'Explore adventure'}
      className={cn(
        'group relative flex aspect-[4/5] w-[72vw] max-w-[280px] shrink-0 snap-center flex-col overflow-hidden rounded-[24px]',
        'shadow-[0_8px_24px_rgba(11,18,32,0.08)] transition-[transform,box-shadow] duration-300 ease-out',
        'hover:-translate-y-1.5 hover:shadow-[0_18px_40px_rgba(11,18,32,0.16)]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD400] focus-visible:ring-offset-2',
        'md:w-auto md:max-w-none',
      )}
    >
      {image ? (
        <Image
          src={image}
          alt=""
          fill
          sizes="(max-width:768px) 72vw, 20vw"
          className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(165deg, ${accent}55 0%, #FFF7D6 45%, #FFFBE8 100%)`,
          }}
        />
      )}

      <div
        className="absolute inset-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background: `linear-gradient(180deg, transparent 35%, rgba(0,0,0,${overlay * 0.85}) 78%, rgba(0,0,0,${Math.min(0.92, overlay + 0.1)}) 100%)`,
        }}
        aria-hidden
      />
      <div
        className="absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{ background: 'rgba(0,0,0,0.18)' }}
        aria-hidden
      />

      {campaign.badge ? (
        <span className="absolute left-4 top-4 z-[1] rounded-full bg-black/70 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white">
          {campaign.badge}
        </span>
      ) : null}

      <div className={cn('relative z-[1] flex h-full flex-col px-5', pos)}>
        <div className="transition-transform duration-300 group-hover:-translate-y-1">
          {lines.map((line, i) => (
            <p
              key={`${line}-${i}`}
              className={cn(
                'font-display font-bold uppercase leading-[0.95] tracking-tight',
                i === 0
                  ? 'text-3xl text-white md:text-4xl'
                  : i === lines.length - 1 && lines.length > 1
                    ? 'mt-1 text-xl md:text-2xl'
                    : 'mt-0.5 text-2xl text-white md:text-3xl',
              )}
              style={
                i === lines.length - 1 && lines.length > 1
                  ? { color: accent }
                  : undefined
              }
            >
              {line}
            </p>
          ))}
          {campaign.subtitle ? (
            <p className="mt-2 text-sm font-medium text-white/85">{campaign.subtitle}</p>
          ) : null}
        </div>

        <span
          className={cn(
            'mt-4 inline-flex w-fit items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-bold text-[#0B1220]',
            'translate-y-2 opacity-0 transition-all duration-300',
            'group-hover:translate-y-0 group-hover:opacity-100',
            'group-focus-visible:translate-y-0 group-focus-visible:opacity-100',
          )}
          style={{ backgroundColor: accent }}
        >
          {campaign.ctaLabel || 'Explore'} →
        </span>
      </div>
    </Link>
  );
}

export function ChooseYourAdventure({ data }: { data: AdventureSectionPayload | null }) {
  const config = data?.enabled
    ? data
    : data
      ? { ...data, enabled: false }
      : { ...DEFAULT_ADVENTURE_SECTION_CONFIG, campaigns: [] as AdventureCampaignCard[] };

  if (!config.enabled) return null;
  const campaigns = (config.campaigns ?? []).slice(0, 12);
  if (!campaigns.length) return null;

  return (
    <section
      className="relative overflow-hidden"
      style={{
        background: 'linear-gradient(180deg, #FFFBE8 0%, #FFF7D6 50%, #FFFBE8 100%)',
        color: '#0B1220',
        paddingTop: 80,
        paddingBottom: 80,
      }}
      aria-labelledby="choose-your-adventure-heading"
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 70% 45% at 50% 0%, rgba(255,212,0,0.12), transparent 70%)',
        }}
        aria-hidden
      />
      {config.showDecorations ? <AdventureDecor /> : null}

      <div
        className="relative z-[1] mx-auto w-full max-w-[1400px]"
        style={{ paddingLeft: 'clamp(1rem, 5vw, 80px)', paddingRight: 'clamp(1rem, 5vw, 80px)' }}
      >
        <PremiumTrackDivider className="opacity-20" />

        <div className="flex flex-col gap-3 py-8 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
          <div className="min-w-0 max-w-2xl">
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#6B7280]">
              Play platforms
            </p>
            <h2
              id="choose-your-adventure-heading"
              className="font-display text-3xl font-bold tracking-tight md:text-4xl lg:text-[2.75rem]"
            >
              {config.heading}
            </h2>
            {config.subtitle ? (
              <p className="mt-3 text-lg font-medium leading-relaxed text-[#394150]">
                {config.subtitle}
              </p>
            ) : null}
          </div>
          <Link
            href={config.viewAllHref || '/explore'}
            className="inline-flex shrink-0 items-center gap-1 self-start rounded-full border border-[#0B1220]/12 bg-white/80 px-5 py-2.5 text-sm font-semibold text-[#0B1220] transition hover:border-transparent hover:bg-[#FFD400] sm:self-auto"
          >
            {config.viewAllLabel || 'View All'} →
          </Link>
        </div>
      </div>

      {/* Mobile / tablet: horizontal snap */}
      <div
        className={cn(
          'relative z-[1] flex gap-3 overflow-x-auto px-[clamp(1rem,5vw,80px)] pb-2',
          'snap-x snap-mandatory [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          'lg:hidden',
        )}
      >
        {campaigns.map((c) => (
          <CampaignCard key={c.id} campaign={c} />
        ))}
      </div>

      {/* Desktop: 5 equal portrait cards */}
      <div
        className="relative z-[1] mx-auto hidden max-w-[1400px] grid-cols-5 gap-4 lg:grid"
        style={{ paddingLeft: 'clamp(1rem, 5vw, 80px)', paddingRight: 'clamp(1rem, 5vw, 80px)' }}
      >
        {campaigns.slice(0, 5).map((c) => (
          <CampaignCard key={c.id} campaign={c} />
        ))}
      </div>

      <div
        className="relative z-[1] mx-auto mt-10 w-full max-w-[1400px]"
        style={{ paddingLeft: 'clamp(1rem, 5vw, 80px)', paddingRight: 'clamp(1rem, 5vw, 80px)' }}
      >
        <PremiumTrackDivider className="opacity-20" />
      </div>
    </section>
  );
}
