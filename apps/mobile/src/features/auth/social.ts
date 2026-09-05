import { Platform } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import { env } from '@/core/config/env';
import { logger } from '@/core/observability/logger';
import { authApi } from './api';

/**
 * Native sign-in helpers (docs §5 "OAuth (P1, native)"). The platform SDK
 * returns an ID token; the API verifies it against Google/Apple keys and the
 * configured audiences before issuing a bearer session.
 */
export const googleSignInAvailable = Boolean(env.google.webClientId || env.google.iosClientId || env.google.androidClientId);

export async function appleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

export class SocialSignInCancelled extends Error {
  constructor() {
    super('cancelled');
    this.name = 'SocialSignInCancelled';
  }
}

export async function signInWithGoogle() {
  if (!googleSignInAvailable) throw new Error('Google sign-in is not configured');
  // Loaded lazily: the native module throws at import time on builds without it.
  const { GoogleSignin, statusCodes } = await import('@react-native-google-signin/google-signin');
  GoogleSignin.configure({
    webClientId: env.google.webClientId || undefined,
    iosClientId: env.google.iosClientId || undefined,
    scopes: ['email', 'profile'],
  });
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const res = await GoogleSignin.signIn();
    if (res.type === 'cancelled') throw new SocialSignInCancelled();
    const idToken = res.data.idToken;
    if (!idToken) throw new Error('Google did not return an identity token');
    return authApi.nativeOAuth('google', idToken);
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (err instanceof SocialSignInCancelled || code === statusCodes.SIGN_IN_CANCELLED) throw new SocialSignInCancelled();
    logger.warn('auth.google.failed', { code });
    throw err;
  }
}

export async function signInWithApple() {
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
    });
    if (!credential.identityToken) throw new Error('Apple did not return an identity token');
    const fullName = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ') || undefined;
    return authApi.nativeOAuth('apple', credential.identityToken, fullName);
  } catch (err) {
    if ((err as { code?: string })?.code === 'ERR_REQUEST_CANCELED') throw new SocialSignInCancelled();
    logger.warn('auth.apple.failed', { code: (err as { code?: string })?.code });
    throw err;
  }
}
