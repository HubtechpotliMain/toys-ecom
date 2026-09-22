'use client';

import { useState, FormEvent } from 'react';
import { apiFetch } from '@/lib/api-client';
import { ShopContainer } from '@/components/layout/ShopContainer';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import type { SearchView } from '@repo/types';
import { ProductCard } from '@/components/products/ProductCard';
import { toProductCardProduct } from '@/lib/product-view/adapters';

type GiftResult = {
  explanation: string;
  chips: string[];
  products: SearchView[];
  total: number;
  correlationId: string;
} | null;

export default function GiftFinderPage() {
  const [age, setAge] = useState('');
  const [occasion, setOccasion] = useState('');
  const [budget, setBudget] = useState('');
  const [interests, setInterests] = useState('');
  const [gender, setGender] = useState('');
  const [learningGoals, setLearningGoals] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<GiftResult>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!age && !occasion && !interests) {
      setError('Please fill in at least the child\'s age, occasion, or interests.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<GiftResult>('/cx/gift-finder', {
        method: 'POST',
        body: { age, occasion, budget, interests, gender, learningGoals },
      });
      setResult(res.data ?? null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const handleChip = (chip: string) => {
    setInterests((prev) => prev ? `${prev}, ${chip}` : chip);
    setResult(null);
  };

  return (
    <ShopContainer>
      <div className="py-10">
        {/* Document H1: SectionHeader renders an h2, which left this page with no H1. */}
        <header className="mb-6">
          <h1 className="text-display-sm font-bold text-foreground">Toy Gift Finder</h1>
          <p className="mt-2 text-muted-foreground">
            Tell us about the child and occasion — we&apos;ll suggest perfect toys.
          </p>
        </header>

        <form onSubmit={(e) => void handleSubmit(e)} className="mx-auto mt-8 max-w-2xl space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium">Child age</label>
              <input
                type="text"
                placeholder="e.g. 4 years"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full rounded-friendly border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-joy-500"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Occasion</label>
              <input
                type="text"
                placeholder="e.g. Birthday, Diwali, Christmas"
                value={occasion}
                onChange={(e) => setOccasion(e.target.value)}
                className="w-full rounded-friendly border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-joy-500"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Budget (₹)</label>
              <input
                type="text"
                placeholder="e.g. 1000"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="w-full rounded-friendly border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-joy-500"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Interests</label>
              <input
                type="text"
                placeholder="e.g. STEM, dinosaurs, building blocks"
                value={interests}
                onChange={(e) => setInterests(e.target.value)}
                className="w-full rounded-friendly border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-joy-500"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Gender (optional)</label>
              <input
                type="text"
                placeholder="Optional"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full rounded-friendly border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-joy-500"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Learning goals</label>
              <input
                type="text"
                placeholder="e.g. motor skills, coding basics"
                value={learningGoals}
                onChange={(e) => setLearningGoals(e.target.value)}
                className="w-full rounded-friendly border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-joy-500"
              />
            </div>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-friendly bg-spark-500 py-3 font-semibold text-surface-ink hover:bg-spark-600 disabled:opacity-60"
          >
            {loading ? 'Finding gifts…' : 'Find gifts 🎁'}
          </button>
        </form>

        {result && (
          <div className="mx-auto mt-10 max-w-5xl">
            <p className="mb-4 text-center text-base text-muted-foreground">{result.explanation}</p>

            {result.chips.length > 0 && (
              <div className="mb-6 flex flex-wrap justify-center gap-2">
                {result.chips.map((chip) => (
                  <button
                    key={chip}
                    onClick={() => handleChip(chip)}
                    className="rounded-full border border-joy-200 bg-joy-50 px-4 py-1.5 text-sm font-medium text-joy-700 hover:bg-joy-100"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}

            {result.products.length > 0 ? (
              <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {result.products.map((product) => (
                  <ProductCard key={product.id} product={toProductCardProduct(product)} />
                ))}
              </div>
            ) : (
              <p className="py-12 text-center text-muted-foreground">
                No products found. Try broader criteria or a different occasion.
              </p>
            )}
          </div>
        )}
      </div>
    </ShopContainer>
  );
}
