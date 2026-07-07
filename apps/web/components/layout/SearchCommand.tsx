'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Search, Sparkles } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@repo/ui/popover';
import { SearchInput } from '@repo/ui/search-input';
import { catalogApi } from '@/lib/api';

export function SearchCommand() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<string[]>([]);

  const search = useCallback(async (q: string) => {
    setQuery(q);
    if (q.length < 2) {
      setResults([]);
      return;
    }
    try {
      const res = await catalogApi.search(q, 5);
      const hits = (res.data as { hits?: Array<{ name?: string }> })?.hits ?? [];
      setResults(hits.map((h) => h.name ?? '').filter(Boolean));
    } catch {
      setResults([]);
    }
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setOpen(false);
    router.push(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="hidden gap-2 lg:flex">
          <Sparkles className="h-4 w-4 text-trust-600" />
          AI Search
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-4" align="end">
        <form onSubmit={submit} className="space-y-3">
          <SearchInput
            value={query}
            onChange={search}
            placeholder="Search toys, brands, categories..."
            className="max-w-none"
          />
          {results.length > 0 && (
            <ul className="space-y-1 text-sm">
              {results.map((name) => (
                <li key={name}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted"
                    onClick={() => {
                      setQuery(name);
                      router.push(`/search?q=${encodeURIComponent(name)}`);
                      setOpen(false);
                    }}
                  >
                    <Search className="h-3.5 w-3.5 text-muted-foreground" />
                    {name}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Button type="submit" className="w-full bg-joy-700 hover:bg-joy-600">
            Search
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
