'use client';

import { useMemo, useState } from 'react';
import {
  ContentPageShell,
  SectionHeading,
} from '@/components/content/page-kit';
import { COMPANY_RELATED } from '@/components/content/page-kit/related';

const STORES = [
  {
    name: 'Khilona Junction — Indiranagar',
    city: 'Bengaluru',
    address: '100 Feet Road, Indiranagar, Bengaluru 560038',
    hours: '11:00 – 21:00',
  },
  {
    name: 'Khilona Junction — Bandra',
    city: 'Mumbai',
    address: 'Linking Road, Bandra West, Mumbai 400050',
    hours: '11:00 – 21:30',
  },
  {
    name: 'Khilona Junction — Kalkaji (Registered Office)',
    city: 'New Delhi',
    address: 'C-52A, LGF, Kalkaji, New Delhi 110019',
    hours: 'Mon–Sat, 10:00 – 19:00',
  },
  {
    name: 'Khilona Junction — Jubilee Hills',
    city: 'Hyderabad',
    address: 'Road No. 36, Jubilee Hills, Hyderabad 500033',
    hours: '11:00 – 21:00',
  },
];

export function StoreLocatorClient() {
  const [q, setQ] = useState('');
  const [city, setCity] = useState('All');

  const cities = useMemo(() => ['All', ...Array.from(new Set(STORES.map((s) => s.city)))], []);
  const filtered = STORES.filter((s) => {
    const matchesCity = city === 'All' || s.city === city;
    const matchesQ =
      !q ||
      s.name.toLowerCase().includes(q.toLowerCase()) ||
      s.address.toLowerCase().includes(q.toLowerCase()) ||
      s.city.toLowerCase().includes(q.toLowerCase());
    return matchesCity && matchesQ;
  });

  return (
    <ContentPageShell
      eyebrow="Company"
      title="Store locator"
      description="Visit a Khilona Junction experience store — touch, try, and take home the perfect toy."
      breadcrumbLabel="Store Locator"
      accent="store"
      related={COMPANY_RELATED.filter((l) => l.href !== '/store-locator')}
    >
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by area or city"
          className="h-12 flex-1 rounded-xl border border-input bg-white px-4 text-sm outline-none focus:ring-2 focus:ring-spark-400"
        />
        <select
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="h-12 rounded-xl border border-input bg-white px-4 text-sm"
        >
          {cities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_1fr]">
        <div className="space-y-3">
          <SectionHeading title={`${filtered.length} store${filtered.length === 1 ? '' : 's'}`} />
          {filtered.map((store) => (
            <article
              key={store.name}
              className="rounded-2xl border border-border/70 bg-white p-5 shadow-soft transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <h3 className="font-semibold text-foreground">{store.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{store.address}</p>
              <p className="mt-2 text-xs font-medium text-foreground">Hours: {store.hours}</p>
            </article>
          ))}
          {filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground">No stores match your search.</p>
          ) : null}
        </div>

        <div className="flex min-h-[320px] items-center justify-center rounded-3xl border border-dashed border-border bg-[#FFF8DC]/60 p-8 text-center">
          <div>
            <p className="font-display text-xl font-bold text-[#0B1220]">Map preview</p>
            <p className="mt-2 max-w-sm text-sm text-[#394150]">
              Interactive maps connect here in a future release. For now, use the store list for
              addresses and hours.
            </p>
          </div>
        </div>
      </div>
    </ContentPageShell>
  );
}
