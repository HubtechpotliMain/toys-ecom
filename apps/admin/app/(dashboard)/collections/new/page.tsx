'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { FormInput, FormTextarea, FormSelect } from '@/components/forms';
import { collectionsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';

interface CollectionForm {
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  collectionType: string;
  rulesJson: string;
  isActive: boolean;
}

export default function NewCollectionPage() {
  const router = useRouter();
  const queryClient = getQueryClient();
  const { control, handleSubmit, register } = useForm<CollectionForm>({
    defaultValues: {
      name: '',
      slug: '',
      description: '',
      imageUrl: '',
      collectionType: 'manual',
      rulesJson: '{}',
      isActive: true,
    },
  });

  const mutation = useMutation({
    mutationFn: (data: CollectionForm) => {
      let rules: Record<string, unknown> | undefined;
      try {
        rules = data.rulesJson.trim() ? JSON.parse(data.rulesJson) : undefined;
      } catch {
        throw new Error('Invalid rules JSON');
      }
      const { rulesJson: _, ...rest } = data;
      return collectionsApi.create({ ...rest, rules });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.collections.all });
      router.push('/collections');
    },
  });

  return (
    <>
      <Button variant="ghost" asChild className="mb-4">
        <Link href="/collections">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Link>
      </Button>
      <PageHeader title="New Collection" description="Create a curated product collection" />
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Collection details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit((d) => mutation.mutate(d))} className="space-y-4 max-w-xl">
            <FormInput control={control} name="name" label="Name" required />
            <FormInput control={control} name="slug" label="Slug" placeholder="auto from name if empty" />
            <FormTextarea control={control} name="description" label="Description" />
            <FormInput control={control} name="imageUrl" label="Image URL" />
            <FormSelect
              control={control}
              name="collectionType"
              label="Type"
              options={[
                { value: 'manual', label: 'Manual' },
                { value: 'rule_based', label: 'Rule based' },
                { value: 'trending', label: 'Trending' },
                { value: 'festival', label: 'Festival' },
                { value: 'marketing', label: 'Marketing' },
              ]}
            />
            <FormTextarea control={control} name="rulesJson" label="Rules (JSON)" placeholder='{"priceMax":999,"ageMin":36}' />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" {...register('isActive')} />
              Active
            </label>
            <Button type="submit" disabled={mutation.isPending}>
              Create collection
            </Button>
          </form>
        </CardContent>
      </Card>
    </>
  );
}
