import { useCallback } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';

/**
 * Signed out or deleted: drop the pages underneath too, so Android Back cannot reach them.
 * Like <Redirect>, it acts only while its screen is focused, so a screen left below never takes over.
 */
export function SignedOutRedirect() {
  const router = useRouter();
  useFocusEffect(useCallback(() => {
    if (router.canDismiss()) router.dismissAll();
    router.replace('/welcome');
  }, [router]));
  return null;
}
