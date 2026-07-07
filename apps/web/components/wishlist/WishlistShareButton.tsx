'use client';

import { useState } from 'react';
import { Share2, Check } from 'lucide-react';
import { Button } from '@repo/ui/button';

export function WishlistShareButton() {
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const url = `${window.location.origin}/wishlist`;
    if (navigator.share) {
      await navigator.share({ title: 'My Khilona wishlist', url });
      return;
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Button type="button" variant="outline" size="sm" onClick={share} className="min-h-11">
      {copied ? <Check className="mr-2 h-4 w-4" /> : <Share2 className="mr-2 h-4 w-4" />}
      {copied ? 'Link copied' : 'Share wishlist'}
    </Button>
  );
}
