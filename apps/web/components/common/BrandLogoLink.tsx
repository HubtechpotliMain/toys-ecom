import Link from 'next/link';
import { BrandLogo, type BrandLogoProps } from '@/components/common/BrandLogo';
import { BRAND_LOGO_HOME_ARIA } from '@/lib/brand-logo';
import { cn } from '@/lib/utils';

type BrandLogoLinkProps = BrandLogoProps;

export function BrandLogoLink({ className, ...props }: BrandLogoLinkProps) {
  return (
    <Link
      href="/"
      aria-label={BRAND_LOGO_HOME_ARIA}
      className={cn(
        'group/logo inline-flex shrink-0 items-center rounded-button',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 focus-visible:ring-offset-2',
        className,
      )}
    >
      <BrandLogo {...props} />
    </Link>
  );
}
