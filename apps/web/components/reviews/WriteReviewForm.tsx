'use client';

import { useState } from 'react';
import { Button } from '@repo/ui/button';
import { Textarea } from '@repo/ui/textarea';
import { Input } from '@repo/ui/input';
import { Checkbox } from '@repo/ui/checkbox';
import { Label } from '@repo/ui/label';
import { useAuth } from '@/hooks/use-auth';
import { reviewsApi } from '@/lib/api';

interface WriteReviewFormProps {
  productId: string;
  onSuccess?: () => void;
}

export function WriteReviewForm({ productId, onSuccess }: WriteReviewFormProps) {
  const { token, isAuthenticated } = useAuth();
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (!isAuthenticated) {
    return <p className="text-sm text-muted-foreground">Sign in to write a review.</p>;
  }

  const uploadImage = async (file: File) => {
    if (!token || imageUrls.length >= 5) return;
    setUploading(true);
    try {
      const presign = await reviewsApi.presignImage(
        { filename: file.name, contentType: file.type, size: file.size },
        token,
      );
      const { uploadUrl, publicUrl } = presign.data!;
      await fetch(uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } });
      setImageUrls((prev) => [...prev, publicUrl]);
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    if (!token || comment.length < 10) return;
    setSubmitting(true);
    setMessage(null);
    try {
      await reviewsApi.create(
        { productId, rating, title: title || undefined, comment, imageUrls, isAnonymous },
        token,
      );
      setMessage('Thank you! Your review is pending moderation.');
      setComment('');
      setTitle('');
      setImageUrls([]);
      onSuccess?.();
    } catch {
      setMessage('Could not submit review. Verified purchase may be required.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3 rounded-xl border bg-card p-4">
      <h3 className="font-medium">Write a review</h3>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" onClick={() => setRating(n)} className="text-2xl" aria-label={`Rate ${n} stars`}>
            {n <= rating ? '★' : '☆'}
          </button>
        ))}
      </div>
      <Input placeholder="Title (optional)" value={title} onChange={(e) => setTitle(e.target.value)} />
      <Textarea
        placeholder="Share your experience (min 10 characters)"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        rows={4}
      />
      <div>
        <Label htmlFor="review-photos" className="text-sm">
          Add photos (optional)
        </Label>
        <Input
          id="review-photos"
          type="file"
          accept="image/*"
          disabled={uploading || imageUrls.length >= 5}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void uploadImage(file);
            e.target.value = '';
          }}
        />
        {imageUrls.length > 0 && (
          <p className="mt-1 text-xs text-muted-foreground">{imageUrls.length} photo(s) attached</p>
        )}
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id="anon" checked={isAnonymous} onCheckedChange={(v) => setIsAnonymous(v === true)} />
        <Label htmlFor="anon" className="text-sm font-normal">
          Post anonymously
        </Label>
      </div>
      <Button onClick={submit} disabled={submitting || uploading || comment.length < 10}>
        {submitting ? 'Submitting…' : 'Submit review'}
      </Button>
      {message && <p className="text-sm text-muted-foreground">{message}</p>}
    </div>
  );
}
