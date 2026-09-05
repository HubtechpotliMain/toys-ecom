import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { Button, Field, LoadingState, Text, colors, space, toast } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { useProfile, useUpdateProfile } from '@/features/account/hooks';
import { useAuthStore } from '@/features/auth/store';
import { RequireAuth } from '@/features/auth/components/RequireAuth';
import { authApi } from '@/features/auth/api';
import { errorMessage } from '@/core/api/errors';

export default function ProfileRoute() {
  const status = useAuthStore((s) => s.status);
  const signOut = useAuthStore((s) => s.signOut);
  const profile = useProfile();
  const update = useUpdateProfile();
  const [form, setForm] = useState({ firstName: '', lastName: '', phone: '' });
  const [pw, setPw] = useState({ current: '', next: '' });
  const [pwBusy, setPwBusy] = useState(false);

  const [seeded, setSeeded] = useState<string | null>(null);
  if (profile.data && seeded !== profile.data.id) {
    setSeeded(profile.data.id);
    setForm({ firstName: profile.data.firstName ?? '', lastName: profile.data.lastName ?? '', phone: profile.data.phone ?? '' });
  }

  if (status !== 'authenticated') return <RequireAuth />;

  const changePassword = async () => {
    if (pw.next.length < 8) return toast.error('New password must be at least 8 characters.');
    setPwBusy(true);
    try {
      await authApi.changePassword(pw.current, pw.next);
      toast.success('Password changed. Other devices have been signed out.');
      setPw({ current: '', next: '' });
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't change the password."));
    } finally {
      setPwBusy(false);
    }
  };

  const requestDelete = () =>
    Alert.alert('Delete account?', 'We will process your request and remove your data as described in our privacy policy. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Request deletion',
        style: 'destructive',
        onPress: async () => {
          try {
            await authApi.requestDelete();
            toast.success('Deletion requested. We have emailed you a confirmation.');
            await signOut();
            router.replace('/(tabs)');
          } catch (err) {
            toast.error(errorMessage(err));
          }
        },
      },
    ]);

  return (
    <Screen>
      <Header title="Profile" />
      {profile.isLoading ? (
        <LoadingState />
      ) : (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[12] }} keyboardShouldPersistTaps="handled">
            <Field label="Email" value={profile.data?.email ?? ''} editable={false} />
            <Field label="First name" value={form.firstName} onChangeText={(t) => setForm((f) => ({ ...f, firstName: t }))} autoComplete="given-name" />
            <Field label="Last name" value={form.lastName} onChangeText={(t) => setForm((f) => ({ ...f, lastName: t }))} autoComplete="family-name" />
            <Field label="Mobile" value={form.phone} onChangeText={(t) => setForm((f) => ({ ...f, phone: t }))} keyboardType="phone-pad" autoComplete="tel" />
            <Button title="Save changes" fullWidth onPress={() => update.mutate({ firstName: form.firstName.trim() || undefined, lastName: form.lastName.trim() || undefined, phone: form.phone.trim() || undefined })} loading={update.isPending} />

            <Text variant="headingSm" style={{ marginTop: space[4] }} accessibilityRole="header">
              Change password
            </Text>
            <Field label="Current password" value={pw.current} onChangeText={(t) => setPw((p) => ({ ...p, current: t }))} secureTextEntry autoComplete="current-password" />
            <Field label="New password" value={pw.next} onChangeText={(t) => setPw((p) => ({ ...p, next: t }))} secureTextEntry autoComplete="new-password" hint="At least 8 characters. Signing in with a code? You can set a password here." />
            <Button title="Update password" variant="outline" fullWidth onPress={changePassword} loading={pwBusy} disabled={!pw.current || !pw.next} />

            <Text variant="headingSm" style={{ marginTop: space[4] }} accessibilityRole="header">
              Danger zone
            </Text>
            <Text variant="bodySm" color={colors.textSecondary}>
              Deleting your account removes your profile, addresses and wishlist. Order records are retained as required by law.
            </Text>
            <Button title="Delete my account" variant="danger" onPress={requestDelete} />
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </Screen>
  );
}
