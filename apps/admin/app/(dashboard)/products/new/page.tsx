'use client';

import { useRouter } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createProductSchema, type CreateProductInput } from '@repo/types';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { FormInput, FormTextarea, FormSelect, FormCheckbox } from '@/components/forms';
import { productsApi, categoriesApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';

export default function NewProductPage() {
  const router = useRouter();
  const queryClient = getQueryClient();

  const { data: categories } = useQuery({
    queryKey: queryKeys.categories.list(),
    queryFn: async () => {
      const res = await categoriesApi.list({ limit: 100 });
      return (res.data ?? []) as { id: string; name: string }[];
    },
  });

  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<CreateProductInput>({
    resolver: zodResolver(createProductSchema),
    defaultValues: {
      name: '',
      description: '',
      categoryId: '',
      basePrice: 0,
      gstRate: 18,
      isActive: false,
      isFeatured: false,
    },
  });

  const mutation = useMutation({
    mutationFn: (data: CreateProductInput) => productsApi.create(data),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
      if (res.data && typeof res.data === 'object' && 'id' in res.data) {
        router.push(`/products/${(res.data as { id: string }).id}`);
      } else {
        router.push('/products');
      }
    },
  });

  return (
    <>
      <Button variant="ghost" asChild className="mb-4">
        <Link href="/products">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Products
        </Link>
      </Button>

      <PageHeader title="Add Product" description="Create a new product in your catalog" />

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Product Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit((d) => mutation.mutate(d))} className="space-y-6">
            <div className="grid gap-6 md:grid-cols-2">
              <FormInput control={control} name="name" label="Product Name" required />
              <FormSelect
                control={control}
                name="categoryId"
                label="Category"
                required
                options={(categories ?? []).map((c) => ({ label: c.name, value: c.id }))}
              />
              <FormInput
                control={control}
                name="basePrice"
                label="Base Price (₹)"
                type="number"
                required
              />
              <FormInput
                control={control}
                name="compareAtPrice"
                label="Compare at Price (₹)"
                type="number"
              />
              <FormInput control={control} name="hsnCode" label="HSN Code" />
              <FormInput
                control={control}
                name="gstRate"
                label="GST Rate (%)"
                type="number"
              />
            </div>
            <FormTextarea control={control} name="shortDescription" label="Short Description" />
            <FormTextarea control={control} name="description" label="Description" rows={6} />
            <div className="flex gap-6">
              <FormCheckbox control={control} name="isActive" label="Active" />
              <FormCheckbox control={control} name="isFeatured" label="Featured" />
            </div>
            {mutation.isError && (
              <p className="text-sm text-destructive">Failed to create product. Please try again.</p>
            )}
            <div className="flex gap-3">
              <Button type="submit" disabled={isSubmitting || mutation.isPending}>
                {(isSubmitting || mutation.isPending) && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Create Product
              </Button>
              <Button type="button" variant="outline" asChild>
                <Link href="/products">Cancel</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </>
  );
}
