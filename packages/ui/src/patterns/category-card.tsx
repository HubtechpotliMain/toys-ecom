'use client';

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Card } from '../components/card';
import { ImageFrame, type ImageFrameProps } from './image-frame';
import { productCardHover } from '../motion';

export interface CategoryCardProps {
  href: string;
  name: string;
  imageUrl?: string | null;
  productCount?: number;
  className?: string;
  renderLink?: (props: { href: string; className?: string; children: ReactNode }) => ReactNode;
  renderImage?: ImageFrameProps['renderImage'];
}

export function CategoryCard({
  href,
  name,
  imageUrl,
  productCount,
  className,
  renderLink,
  renderImage,
}: CategoryCardProps) {
  const link = renderLink ?? ((p) => <a href={p.href} className={p.className}>{p.children}</a>);

  return (
    <motion.div variants={productCardHover} initial="rest" whileHover="hover" className={className}>
      <Card className="group overflow-hidden border-0 shadow-soft rounded-friendly hover:shadow-lift">
        {link({
          href,
          className: 'block',
          children: (
            <>
              <ImageFrame src={imageUrl} alt={name} aspectRatio="video" renderImage={renderImage} />
              <div className="p-comfort">
                <h3 className="text-heading-md">{name}</h3>
                {productCount != null && (
                  <p className="text-body-sm text-muted-foreground">{productCount} products</p>
                )}
              </div>
            </>
          ),
        })}
      </Card>
    </motion.div>
  );
}
