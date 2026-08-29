'use client';

import Link from 'next/link';
import Image from 'next/image';
import {
  CollectionCard as CollectionCardBase,
  type CollectionCardProps,
} from '@repo/ui/patterns/collection-card';
import { isOptimizableImageHost } from '@/lib/image-utils';

type Props = Omit<CollectionCardProps, 'renderLink' | 'renderImage'> & {
  imageSizes?: string;
};

export function CollectionCard({
  imageSizes = '(max-width:768px) 100vw, 33vw',
  ...props
}: Props) {
  return (
    <CollectionCardBase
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
