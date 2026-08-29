import Link from 'next/link';
import Image from 'next/image';
import { Card, CardContent } from '@repo/ui/card';
import type { Category } from '@/lib/api-types';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface CategoryGridProps {
  categories: Category[];
}

export function CategoryGrid({ categories }: CategoryGridProps) {
  if (categories.length === 0) return null;

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {categories.map((category) => (
        <Link key={category.id} href={`/categories/${category.slug}`}>
          <Card className="overflow-hidden transition-shadow hover:shadow-md">
            <div className="relative aspect-[4/3] bg-muted">
              {category.imageUrl ? (
                <Image
                  src={category.imageUrl}
                  alt={category.name}
                  fill
                  className="object-cover"
                  sizes="(max-width: 640px) 50vw, 25vw"
                  unoptimized={!isOptimizableImageHost(category.imageUrl)}
                />
              ) : (
                <div className="flex h-full items-center justify-center text-2xl font-bold text-muted-foreground/30">
                  {category.name.charAt(0)}
                </div>
              )}
            </div>
            <CardContent className="p-3">
              <h3 className="font-medium">{category.name}</h3>
              {category.productCount !== undefined && (
                <p className="text-xs text-muted-foreground">
                  {category.productCount} products
                </p>
              )}
            </CardContent>
          </Card>
        </Link>
      ))}
    </div>
  );
}
