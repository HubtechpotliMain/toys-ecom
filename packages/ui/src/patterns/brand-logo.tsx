import { cn } from '../lib/utils';

type BrandLogoProps = {
  src?: string;
  alt?: string;
  className?: string;
  /** Compact mark for sidebar / favicon contexts */
  variant?: 'full' | 'mark';
};

export function BrandLogo({
  src = '/branding/logo.png',
  alt = 'Khilona Junction',
  className,
  variant = 'full',
}: BrandLogoProps) {
  return (
    <img
      src={src}
      alt={alt}
      className={cn(
        'h-auto w-auto object-contain',
        variant === 'full' ? 'max-h-12' : 'max-h-8 max-w-8',
        className,
      )}
    />
  );
}
