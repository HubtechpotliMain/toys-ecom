import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { Button, Field, Pressable, Text, colors, space, toast } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { api } from '@/core/api/client';
import { errorMessage } from '@/core/api/errors';
import { qk } from '@/core/api/query-keys';
import { useAuthStore } from '@/features/auth/store';
import { RequireAuth } from '@/features/auth/components/RequireAuth';

export default function WriteReviewRoute() {
  const { id, name, slug } = useLocalSearchParams<{ slug: string; id: string; name?: string }>();
  const productId = String(id ?? '');
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const qc = useQueryClient();
  const status = useAuthStore((s) => s.status);

  const submit = useMutation({
    mutationFn: () => api.post('/reviews', { productId, rating, title: title.trim() || undefined, comment: comment.trim() }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.product.reviews(productId) });
      void qc.invalidateQueries({ queryKey: qk.product.detail(String(slug)) });
      toast.success('Thanks! Your review is being checked and will appear soon.');
      router.back();
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't submit your review.")),
  });

  if (status !== 'authenticated') return <RequireAuth title="Sign in to write a review" />;

  const valid = rating >= 1 && comment.trim().length >= 10;
  return (
    <Screen>
      <Header title="Write a review" subtitle={name ? String(name) : undefined} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4] }} keyboardShouldPersistTaps="handled">
          <View style={{ gap: space[2] }}>
            <Text variant="label" color={colors.textSecondary}>
              YOUR RATING
            </Text>
            <View style={{ flexDirection: 'row', gap: space[2] }} accessibilityRole="radiogroup">
              {[1, 2, 3, 4, 5].map((i) => (
                <Pressable key={i} accessibilityRole="radio" accessibilityLabel={`${i} star${i > 1 ? 's' : ''}`} accessibilityState={{ selected: rating === i }} onPress={() => setRating(i)} haptic="selection" style={{ padding: 4 }}>
                  <Ionicons name={rating >= i ? 'star' : 'star-outline'} size={34} color={colors.spark[600]} />
                </Pressable>
              ))}
            </View>
          </View>
          <Field label="Title (optional)" value={title} onChangeText={setTitle} maxLength={120} placeholder="Sum it up in a few words" />
          <Field label="Your review" value={comment} onChangeText={setComment} multiline numberOfLines={5} maxLength={5000} placeholder="What did your child enjoy? How is the quality?" hint="At least 10 characters" />
          <Button title="Submit review" onPress={() => submit.mutate()} disabled={!valid} loading={submit.isPending} fullWidth size="lg" />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
