import { memo, useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { z } from 'zod';
import { Button, Field, Pressable, Text, colors, space } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { errorMessage, isApiClientError } from '@/core/api/errors';
import { authApi } from './api';
import { useAuthStore } from './store';
import { analytics } from '@/core/analytics/analytics';
import { finishLogin } from './navigation';

const schema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(100),
  lastName: z.string().trim().min(1, 'Last name is required').max(100),
  email: z.string().trim().email('Enter a valid email address'),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, '').replace(/^(?:\+91|91|0)/, ''))
    .refine((v) => v === '' || /^[6-9]\d{9}$/.test(v), 'Enter a valid 10-digit mobile number'),
  password: z.string().min(8, 'Use at least 8 characters').max(128),
});

type Errors = Partial<Record<keyof z.infer<typeof schema>, string>>;

export const RegisterScreen = memo(function RegisterScreen() {
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', phone: '', password: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const completeSignIn = useAuthStore((s) => s.completeSignIn);

  useEffect(() => analytics.screen('register'), []);

  const set = (k: keyof typeof form) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = useCallback(async () => {
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) next[issue.path[0] as keyof Errors] = issue.message;
      setErrors(next);
      return;
    }
    setServerError(null);
    setBusy(true);
    try {
      const session = await authApi.register({ ...parsed.data, email: parsed.data.email.toLowerCase(), phone: parsed.data.phone || undefined });
      analytics.track('signup', { method: 'password' });
      await completeSignIn(session, 'signup');
      finishLogin();
    } catch (err) {
      if (isApiClientError(err) && err.status === 409) setServerError('An account with this email already exists. Try signing in.');
      else setServerError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }, [completeSignIn, form]);

  return (
    <Screen>
      <Header title="" left={<View />} right={<Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))} style={{ padding: space[2] }}><Ionicons name="close" size={26} color={colors.text} /></Pressable>} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[12] }} keyboardShouldPersistTaps="handled">
          <Text variant="displayLg" accessibilityRole="header">
            Create your account
          </Text>
          <View style={{ flexDirection: 'row', gap: space[3] }}>
            <Field containerStyle={{ flex: 1 }} label="First name" value={form.firstName} onChangeText={set('firstName')} error={errors.firstName} autoComplete="given-name" textContentType="givenName" required />
            <Field containerStyle={{ flex: 1 }} label="Last name" value={form.lastName} onChangeText={set('lastName')} error={errors.lastName} autoComplete="family-name" textContentType="familyName" required />
          </View>
          <Field label="Email" value={form.email} onChangeText={set('email')} error={errors.email} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" required />
          <Field label="Mobile (optional)" value={form.phone} onChangeText={set('phone')} error={errors.phone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="10-digit number" />
          <Field
            label="Password"
            value={form.password}
            onChangeText={set('password')}
            error={errors.password}
            secureTextEntry={!showPassword}
            autoComplete="new-password"
            textContentType="newPassword"
            hint="At least 8 characters"
            right={
              <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide password' : 'Show password'} onPress={() => setShowPassword((s) => !s)}>
                <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textMuted} />
              </Pressable>
            }
            required
          />
          {serverError ? (
            <Text variant="bodySm" color={colors.error} accessibilityRole="alert">
              {serverError}
            </Text>
          ) : null}
          <Button title="Create account" size="lg" fullWidth onPress={submit} loading={busy} />
          <Text variant="tiny" color={colors.textMuted} align="center">
            By continuing you agree to our Terms and Privacy Policy.
          </Text>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space[1] }}>
            <Text variant="bodySm" color={colors.textSecondary}>
              Already have an account?
            </Text>
            <Pressable accessibilityRole="link" accessibilityLabel="Sign in" onPress={() => router.replace('/auth/login')}>
              <Text variant="bodySm" weight="semibold" color={colors.brandDark}>
                Sign in
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
});
