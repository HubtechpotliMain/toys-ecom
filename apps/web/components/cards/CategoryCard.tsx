'use client';

import Link from 'next/link';
import Image from 'next/image';
import {
  CategoryCard as CategoryCardBase,
  type CategoryCardProps,
} from '@repo/ui/patterns/category-card';
import { isOptimizableImageHost } from '@/lib/image-utils';

type Props = Omit<CategoryCardProps, 'renderLink' | 'renderImage'> & {
  imageSizes?: string;
};

export function CategoryCard({
  imageSizes = '(max-width:768px) 50vw, 25vw',
  ...props
}: Props) {
  return (
    <CategoryCardBase
      {...props}
      renderLink={({ href, className, children }) => (
        <Link href={href} className={className}>
          {children}
        </Link>
      )}
      renderImage={({ src, alt, className }) => (
        <Image src={src} alt={alt} fill className={className} sizes={imageSizes} unoptimized={!isOptimizableImageHost(src)} />
      )}
    />
  );
}
