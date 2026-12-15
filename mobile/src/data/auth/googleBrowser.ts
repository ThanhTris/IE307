import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { AuthFailure } from './types';
import { GOOGLE_REDIRECT, parseGoogleCallback } from './googleCallback';

/** What the browser step hands to the account service: the one-time code and the secret that proves it is ours. */
export interface GoogleGrant {
  code: string;
  verifier: string;
}

/** Opens the system browser on `authorizeUrlFor(challenge)`; null when the person closes it or says no. */
export type GoogleBrowser = (authorizeUrlFor: (challenge: string) => string) => Promise<GoogleGrant | null>;

function base64Url(base64: string): string {
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const openGoogleBrowser: GoogleBrowser = async authorizeUrlFor => {
  const bytes = Crypto.getRandomBytes(48);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const verifier = base64Url(btoa(binary));
  const challenge = base64Url(await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 }));
  const result = await WebBrowser.openAuthSessionAsync(authorizeUrlFor(challenge), GOOGLE_REDIRECT);
  if (result.type !== 'success') return null;
  const callback = parseGoogleCallback(result.url);
  if (callback.kind === 'cancelled') return null;
  if (callback.kind === 'failed') throw new AuthFailure({ messageKey: 'INVALID_INPUT', details: { reason: 'google_failed' } });
  return { code: callback.code, verifier };
};
