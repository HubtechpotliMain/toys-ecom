import { Gift } from 'lucide-react';
import type { ProductGifting } from '@repo/types';

interface ProductGiftSectionProps {
  gifting: ProductGifting | null;
}

export function ProductGiftSection({ gifting }: ProductGiftSectionProps) {
  if (!gifting) return null;

  const hasContent =
    (gifting.occasions?.length ?? 0) > 0 ||
    gifting.giftWrap ||
    gifting.giftMessage ||
    gifting.giftNote;

  if (!hasContent) return null;

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4 text-sm">
      <h2 className="flex items-center gap-2 font-semibold">
        <Gift className="h-4 w-4 text-primary" /> Gifting
      </h2>
      {(gifting.occasions?.length ?? 0) > 0 ? (
        <p className="text-muted-foreground">
          Perfect for: {gifting.occasions!.join(', ')}
        </p>
      ) : null}
      <ul className="list-inside list-disc space-y-1 text-muted-foreground">
        {gifting.giftWrap ? <li>Gift wrap available</li> : null}
        {gifting.giftMessage ? <li>Personalised gift message</li> : null}
        {gifting.genderNeutral ? <li>Gender-neutral gift option</li> : null}
      </ul>
      {gifting.giftNote ? <p className="text-muted-foreground">{gifting.giftNote}</p> : null}
    </section>
  );
}
