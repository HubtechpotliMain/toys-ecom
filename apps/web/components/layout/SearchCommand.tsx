'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Search, Sparkles } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@repo/ui/popover';
import { SearchInput } from '@repo/ui/search-input';
import { searchApi } from '@/lib/api';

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
      const res = await searchApi.suggestions(q, 5);
      const labels = (res.data?.suggestions ?? []).map((s) => s.label).filter(Boolean);
      setResults(labels);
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
            onChange={(e) => void search(e.target.value)}
            placeholder="Search toys, brands, categories…"
            autoFocus
          />
          {results.length > 0 && (
            <ul className="space-y-1">
              {results.map((label) => (
                <li key={label}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
                    onClick={() => {
                      setQuery(label);
                      setOpen(false);
                      router.push(`/search?q=${encodeURIComponent(label)}`);
                    }}
                  >
                    <Search className="h-3.5 w-3.5 text-muted-foreground" />
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Button type="submit" className="w-full" disabled={!query.trim()}>
            Search
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
