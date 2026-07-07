'use client';

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Card } from '../components/card';
import { ImageFrame } from './image-frame';
import { productCardHover } from '../motion';
import type { ImageFrameProps } from './image-frame';

export interface CollectionCardProps {
  href: string;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  className?: string;
  renderLink?: (props: { href: string; className?: string; children: ReactNode }) => ReactNode;
  renderImage?: ImageFrameProps['renderImage'];
}

export function CollectionCard({
  href,
  name,
  description,
  imageUrl,
  className,
  renderLink,
  renderImage,
}: CollectionCardProps) {
  const link = renderLink ?? ((p) => <a href={p.href} className={p.className}>{p.children}</a>);

  return (
    <motion.div variants={productCardHover} initial="rest" whileHover="hover" className={className}>
      <Card className="relative overflow-hidden border-0 shadow-soft rounded-friendly">
        {link({
          href,
          className: 'block',
          children: (
            <>
              <ImageFrame src={imageUrl} alt={name} aspectRatio="video" renderImage={renderImage} />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
              <div className="absolute bottom-0 p-comfort text-white">
                <h3 className="text-heading-md">{name}</h3>
                {description && <p className="text-body-sm opacity-90 line-clamp-2">{description}</p>}
              </div>
            </>
          ),
        })}
      </Card>
    </motion.div>
  );
}
