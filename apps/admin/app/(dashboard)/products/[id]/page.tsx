'use client';

import { use, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createProductSchema, type CreateProductInput, type ProductDetail } from '@repo/types';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { FormInput, FormTextarea, FormSelect, FormCheckbox } from '@/components/forms';
import { ErrorState } from '@/components/error-state';
import { productsApi, categoriesApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';
import { formatCurrency } from '@/lib/utils';

export default function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const queryClient = getQueryClient();

  const { data: product, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.products.detail(id),
    queryFn: async () => {
      const res = await productsApi.get(id);
      return res.data as ProductDetail;
    },
  });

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
    reset,
    formState: { isSubmitting },
  } = useForm<CreateProductInput>({
    resolver: zodResolver(createProductSchema),
  });

  const mutation = useMutation({
    mutationFn: (data: CreateProductInput) => productsApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.products.detail(id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
    },
  });

  useEffect(() => {
    if (product) {
      reset({
        name: product.name,
        description: product.description ?? '',
        shortDescription: product.shortDescription ?? '',
        categoryId: '',
        basePrice: parseFloat(product.basePrice),
        compareAtPrice: product.compareAtPrice ? parseFloat(product.compareAtPrice) : undefined,
        isActive: true,
        isFeatured: product.isFeatured,
        metaTitle: product.metaTitle ?? '',
        metaDescription: product.metaDescription ?? '',
      });
    }
  }, [product, reset]);

  if (isError) {
    return (
      <>
        <Button variant="ghost" asChild className="mb-4">
          <Link href="/products">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Products
          </Link>
        </Button>
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  if (isLoading || !product) {
    return <div className="animate-pulse h-96 rounded-lg bg-muted" />;
  }

  return (
    <>
      <Button variant="ghost" asChild className="mb-4">
        <Link href="/products">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Products
        </Link>
      </Button>

      <PageHeader title={product.name} description={`Slug: ${product.slug}`} />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg">Edit Product</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit((d) => mutation.mutate(d))} className="space-y-6">
              <div className="grid gap-6 md:grid-cols-2">
                <FormInput control={control} name="name" label="Product Name" required />
                <FormSelect
                  control={control}
                  name="categoryId"
                  label="Category"
                  options={(categories ?? []).map((c) => ({ label: c.name, value: c.id }))}
                />
                <FormInput control={control} name="basePrice" label="Base Price (₹)" type="number" required />
                <FormInput control={control} name="compareAtPrice" label="Compare at Price (₹)" type="number" />
              </div>
              <FormTextarea control={control} name="shortDescription" label="Short Description" />
              <FormTextarea control={control} name="description" label="Description" rows={6} />
              <div className="flex gap-6">
                <FormCheckbox control={control} name="isActive" label="Active" />
                <FormCheckbox control={control} name="isFeatured" label="Featured" />
              </div>
              {mutation.isSuccess && (
                <p className="text-sm text-green-600">Product updated successfully.</p>
              )}
              <Button type="submit" disabled={isSubmitting || mutation.isPending}>
                {(isSubmitting || mutation.isPending) && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Save Changes
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Variants</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {product.variants.map((v) => (
              <div key={v.id} className="rounded-md border p-3 text-sm">
                <p className="font-medium">{v.sku}</p>
                <p className="text-muted-foreground">{formatCurrency(v.price)}</p>
                <p className={v.inStock ? 'text-green-600' : 'text-destructive'}>
                  {v.inStock ? 'In stock' : 'Out of stock'}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
