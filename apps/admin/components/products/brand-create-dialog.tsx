'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@repo/ui/dialog';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { brandsApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { getQueryClient } from '@/lib/query-client';

function slugify(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

type BrandCreateDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (brand: { id: string; name: string }) => void;
};

export function BrandCreateDialog({ open, onOpenChange, onCreated }: BrandCreateDialogProps) {
  const queryClient = getQueryClient();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [website, setWebsite] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: async () => {
      const res = await brandsApi.create({
        name: name.trim(),
        slug: (slug || slugify(name)).trim(),
        websiteUrl: website.trim() || undefined,
        description: description.trim() || undefined,
        isActive: true,
      });
      return res.data as { id: string; name: string };
    },
    onSuccess: async (brand) => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ['brands'] });
      onCreated({ id: brand.id, name: brand.name ?? name.trim() });
      onOpenChange(false);
      setName('');
      setSlug('');
      setWebsite('');
      setDescription('');
    },
    onError: (err) => setError(getQueryErrorMessage(err)),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create brand</DialogTitle>
          <DialogDescription>
            Add a brand and it will be selected on this product automatically.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 py-2">
          <div className="space-y-1">
            <label className="text-sm font-medium">Brand name</label>
            <Input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!slug || slug === slugify(name)) setSlug(slugify(e.target.value));
              }}
              placeholder="e.g. LEGO"
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium">Slug</label>
            <Input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="lego" />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium">Website</label>
            <Input value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://" />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium">Description</label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!name.trim() || create.isPending}
            onClick={() => create.mutate()}
          >
            {create.isPending ? 'Saving…' : 'Save brand'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
