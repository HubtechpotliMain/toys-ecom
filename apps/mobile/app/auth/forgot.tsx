import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Field, Pressable, Text, colors, space } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { authApi } from '@/features/auth/api';
import { errorMessage } from '@/core/api/errors';

export default function ForgotPasswordRoute() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) return setError('Enter a valid email address.');
    setBusy(true);
    setError(null);
    try {
      await authApi.forgotPassword(email.trim().toLowerCase());
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen>
      <Header title="" left={<View />} right={<Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} style={{ padding: space[2] }}><Ionicons name="close" size={26} color={colors.text} /></Pressable>} />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4] }} keyboardShouldPersistTaps="handled">
        <Text variant="displayLg" accessibilityRole="header">
          Reset password
        </Text>
        {sent ? (
          <>
            <Text variant="bodyMd" color={colors.textSecondary}>
              {`If an account exists for ${email.trim()}, we've emailed a link to reset the password. The link opens on our website.`}
            </Text>
            <Button title="Back to sign in" onPress={() => router.replace('/auth/login')} />
          </>
        ) : (
          <>
            <Text variant="bodyMd" color={colors.textSecondary}>
              {"Enter your email and we'll send a reset link. You can also sign in with a one-time code instead of a password."}
            </Text>
            <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" error={error} returnKeyType="send" onSubmitEditing={submit} />
            <Button title="Send reset link" size="lg" fullWidth onPress={submit} loading={busy} />
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
