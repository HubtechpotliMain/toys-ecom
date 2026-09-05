import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Button, Field, Pressable, Text, colors, space, toast } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { errorMessage, isApiClientError } from '@/core/api/errors';
import { authApi } from './api';
import { useAuthStore } from './store';
import { appleSignInAvailable, googleSignInAvailable, signInWithApple, signInWithGoogle, SocialSignInCancelled } from './social';
import { analytics } from '@/core/analytics/analytics';

type Mode = 'otp' | 'password';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function finishLogin() {
  const pending = useAuthStore.getState().pendingRedirect;
  useAuthStore.getState().setPendingRedirect(null);
  if (router.canGoBack()) router.back();
  if (pending) {
    try {
      const target = JSON.parse(pending) as { pathname: string; params?: Record<string, string> };
      setTimeout(() => router.push(target as never), 50);
    } catch {
      /* ignore malformed redirect */
    }
  }
}

/**
 * Sign in. Email OTP first (the web's primary path); password and native
 * Google/Apple as alternatives. Every success goes through completeSignIn,
 * which stores tokens in SecureStore and merges the guest cart.
 */
export const LoginScreen = memo(function LoginScreen() {
  const [mode, setMode] = useState<Mode>('otp');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState<null | 'otp' | 'verify' | 'password' | 'google' | 'apple'>(null);
  const [error, setError] = useState<string | null>(null);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef<TextInput>(null);
  const completeSignIn = useAuthStore((s) => s.completeSignIn);

  useEffect(() => {
    analytics.screen('login');
    void appleSignInAvailable().then(setAppleAvailable);
  }, []);
  useEffect(() => {
    if (!cooldown) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const validEmail = EMAIL_RE.test(email.trim());

  const sendOtp = useCallback(async () => {
    if (!validEmail) return setError('Enter a valid email address.');
    setError(null);
    setBusy('otp');
    try {
      await authApi.sendOtp(email.trim().toLowerCase());
      setOtpSent(true);
      setCooldown(30);
      setTimeout(() => codeRef.current?.focus(), 150);
    } catch (err) {
      setError(errorMessage(err, "We couldn't send the code. Please try again."));
    } finally {
      setBusy(null);
    }
  }, [email, validEmail]);

  const verifyOtp = useCallback(async () => {
    if (code.trim().length < 6) return setError('Enter the 6-digit code from your email.');
    setError(null);
    setBusy('verify');
    try {
      const session = await authApi.verifyLoginOtp(email.trim().toLowerCase(), code.trim());
      await completeSignIn(session, 'otp');
      finishLogin();
    } catch (err) {
      setError(isApiClientError(err) && err.status === 400 ? 'That code is wrong or has expired.' : errorMessage(err));
    } finally {
      setBusy(null);
    }
  }, [code, completeSignIn, email]);

  const loginWithPassword = useCallback(async () => {
    if (!validEmail || !password) return setError('Enter your email and password.');
    setError(null);
    setBusy('password');
    try {
      const session = await authApi.login({ email: email.trim().toLowerCase(), password });
      await completeSignIn(session, 'password');
      finishLogin();
    } catch (err) {
      if (isApiClientError(err) && err.status === 401) setError('Incorrect email or password.');
      else if (isApiClientError(err) && err.status === 403) setError('Too many attempts. Please try again in 15 minutes.');
      else setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }, [completeSignIn, email, password, validEmail]);

  const social = useCallback(
    async (provider: 'google' | 'apple') => {
      setError(null);
      setBusy(provider);
      try {
        const session = provider === 'google' ? await signInWithGoogle() : await signInWithApple();
        await completeSignIn(session, provider);
        finishLogin();
      } catch (err) {
        if (!(err instanceof SocialSignInCancelled)) setError(errorMessage(err, `${provider === 'google' ? 'Google' : 'Apple'} sign-in didn't work. Please try another method.`));
      } finally {
        setBusy(null);
      }
    },
    [completeSignIn],
  );

  return (
    <Screen>
      <Header title="" left={<View />} right={<Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))} style={{ padding: space[2] }}><Ionicons name="close" size={26} color={colors.text} /></Pressable>} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }} keyboardShouldPersistTaps="handled">
          <View style={{ gap: space[1] }}>
            <Text variant="displayLg" accessibilityRole="header">
              Welcome back
            </Text>
            <Text variant="bodyMd" color={colors.textSecondary}>
              Sign in to track orders, save toys and check out faster.
            </Text>
          </View>

          <Field label="Email" value={email} onChangeText={(t) => { setEmail(t); setOtpSent(false); }} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" placeholder="you@example.com" editable={busy === null} returnKeyType={mode === 'otp' ? 'send' : 'next'} onSubmitEditing={mode === 'otp' ? sendOtp : undefined} required />

          {mode === 'otp' ? (
            otpSent ? (
              <>
                <Field ref={codeRef} label="6-digit code" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} placeholder="••••••" hint={`Sent to ${email.trim()}`} returnKeyType="done" onSubmitEditing={verifyOtp} required />
                <Button title="Verify and sign in" size="lg" fullWidth onPress={verifyOtp} loading={busy === 'verify'} disabled={busy !== null} />
                <Button title={cooldown ? `Resend code in ${cooldown}s` : 'Resend code'} variant="ghost" onPress={sendOtp} disabled={busy !== null || cooldown > 0} />
              </>
            ) : (
              <Button title="Send sign-in code" size="lg" fullWidth onPress={sendOtp} loading={busy === 'otp'} disabled={busy !== null || !validEmail} accessibilityHint="We'll email you a one-time code" />
            )
          ) : (
            <>
              <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" placeholder="Your password" returnKeyType="go" onSubmitEditing={loginWithPassword} required />
              <Button title="Sign in" size="lg" fullWidth onPress={loginWithPassword} loading={busy === 'password'} disabled={busy !== null} />
              <Button title="Forgot password?" variant="ghost" onPress={() => router.push('/auth/forgot')} />
            </>
          )}

          {error ? (
            <Text variant="bodySm" color={colors.error} accessibilityRole="alert" accessibilityLiveRegion="assertive">
              {error}
            </Text>
          ) : null}

          <Button title={mode === 'otp' ? 'Use password instead' : 'Use a one-time code instead'} variant="ghost" onPress={() => { setMode((m) => (m === 'otp' ? 'password' : 'otp')); setError(null); }} />

          {googleSignInAvailable || appleAvailable ? (
            <View style={{ gap: space[3] }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
                <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
                <Text variant="tiny" color={colors.textMuted}>
                  OR
                </Text>
                <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
              </View>
              {googleSignInAvailable ? <Button title="Continue with Google" variant="outline" fullWidth size="lg" icon={<Ionicons name="logo-google" size={18} color={colors.text} />} onPress={() => void social('google')} loading={busy === 'google'} disabled={busy !== null} /> : null}
              {appleAvailable ? (
                <AppleAuthentication.AppleAuthenticationButton buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE} buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK} cornerRadius={8} style={{ width: '100%', height: 54 }} onPress={() => void social('apple')} />
              ) : null}
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space[1], marginTop: space[2] }}>
            <Text variant="bodySm" color={colors.textSecondary}>
              New here?
            </Text>
            <Pressable accessibilityRole="link" accessibilityLabel="Create an account" onPress={() => router.replace('/auth/register')}>
              <Text variant="bodySm" weight="semibold" color={colors.brandDark}>
                Create an account
              </Text>
            </Pressable>
          </View>
          <Text variant="tiny" color={colors.textMuted} align="center">
            {"A code sign-in creates your account automatically if you don't have one."}
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
});

export function useToastOnce(message: string) {
  useEffect(() => {
    toast.info(message);
  }, [message]);
}
