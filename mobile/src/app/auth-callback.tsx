import { useEffect } from 'react';
import { useRouter } from 'expo-router';

/**
 * Where the browser lands after Google sign-in. The sign-in screen that opened the browser reads the one-time code from
 * the link itself, so this route shows nothing and just steps back off the screen (or to Home when there is none).
 */
export default function AuthCallbackRoute() {
  const router = useRouter();
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [router]);
  return null;
}
