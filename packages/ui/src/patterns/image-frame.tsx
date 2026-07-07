'use client';

import type { ReactNode } from 'react';
import { cn } from '../lib/utils';

export interface ImageFrameProps {
  src?: string | null;
  alt: string;
  aspectRatio?: 'square' | 'video' | 'portrait';
  className?: string;
  priority?: boolean;
  children?: ReactNode;
  renderImage?: (props: {
    src: string;
    alt: string;
    className: string;
    fill?: boolean;
  }) => ReactNode;
}

const aspectClasses = {
  square: 'aspect-square',
  video: 'aspect-video',
  portrait: 'aspect-[3/4]',
};

export function ImageFrame({
  src,
  alt,
  aspectRatio = 'square',
  className,
  children,
  renderImage,
}: ImageFrameProps) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-friendly bg-surface-mist',
        aspectClasses[aspectRatio],
        className,
      )}
    >
      {src ? (
        renderImage ? (
          renderImage({
            src,
            alt,
            className: 'object-cover transition-transform duration-300',
            fill: true,
          })
        ) : (
          <img src={src} alt={alt} className="h-full w-full object-cover" />
        )
      ) : (
        <div className="flex h-full items-center justify-center text-surface-ink-muted text-body-sm">
          No image
        </div>
      )}
      {children}
    </div>
  );
}
